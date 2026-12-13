import { createRemoteJWKSet, jwtVerify } from "jose";

const FIREBASE_JWKS_URL = new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
);

const JWKS = createRemoteJWKSet(FIREBASE_JWKS_URL);

export class AuthVerifyError extends Error {
  readonly status: 401 | 403 | 500;

  constructor(message: string, status: 401 | 403 | 500) {
    super(message);
    this.name = "AuthVerifyError";
    this.status = status;
  }
}

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
}

const MAX_FUTURE_CLAIM_SKEW_SECONDS = 300;
const JWT_CLOCK_TOLERANCE_SECONDS = 30;

function parseAllowedUserEmails(rawValue: string | undefined): Set<string> | null {
  if (!rawValue) {
    return null;
  }

  const normalized = rawValue
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);

  return normalized.length > 0 ? new Set(normalized) : null;
}

/**
 * Verifies a Firebase Auth ID token supplied in the request's Authorization Bearer header
 * against Google's public securetoken JWKS endpoint.
 */
export async function verifyFirebaseRequest(
  request: Request
): Promise<VerifiedFirebaseUser> {
  const authHeader = request.headers.get("authorization");
  const trimmedHeader = authHeader?.trim() ?? "";
  const match = /^bearer\s+(\S+)$/i.exec(trimmedHeader);
  const token = match?.[1]?.trim();

  if (!token) {
    throw new AuthVerifyError(
      "Missing or invalid Authorization header.",
      401
    );
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new AuthVerifyError(
      "Firebase project ID is not configured on the server.",
      500
    );
  }

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
      clockTolerance: JWT_CLOCK_TOLERANCE_SECONDS,
    });

    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      throw new AuthVerifyError(
        "Invalid or expired Firebase ID token.",
        401
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof payload.iat !== "number" ||
      !Number.isFinite(payload.iat) ||
      payload.iat > nowSec + MAX_FUTURE_CLAIM_SKEW_SECONDS
    ) {
      throw new AuthVerifyError(
        "Invalid or expired Firebase ID token.",
        401
      );
    }

    if (
      typeof payload.auth_time !== "number" ||
      !Number.isFinite(payload.auth_time) ||
      payload.auth_time > nowSec + MAX_FUTURE_CLAIM_SKEW_SECONDS
    ) {
      throw new AuthVerifyError(
        "Invalid or expired Firebase ID token.",
        401
      );
    }

    if (payload.email_verified !== true) {
      throw new AuthVerifyError(
        "Verified email address is required.",
        403
      );
    }

    const allowedEmails = parseAllowedUserEmails(
      process.env.ALLOWED_USER_EMAILS
    );
    if (allowedEmails !== null) {
      const normalizedEmail =
        typeof payload.email === "string"
          ? payload.email.trim().toLowerCase()
          : "";
      if (!normalizedEmail || !allowedEmails.has(normalizedEmail)) {
        throw new AuthVerifyError(
          "Access is restricted to authorized accounts.",
          403
        );
      }
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
    };
  } catch (err) {
    if (err instanceof AuthVerifyError) {
      throw err;
    }
    throw new AuthVerifyError("Invalid or expired Firebase ID token.", 401);
  }
}
