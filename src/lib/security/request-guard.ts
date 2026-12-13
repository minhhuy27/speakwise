export const MAX_AI_REQUEST_BYTES = 32 * 1024;

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Reads and parses a JSON request body while enforcing a strict byte-size limit.
 */
export async function readBoundedJsonBody(
  request: Request,
  maxBytes: number = MAX_AI_REQUEST_BYTES
): Promise<BoundedJsonResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const trimmedLength = contentLengthHeader.trim();
    if (trimmedLength.length > 0) {
      const parsedLength = Number(trimmedLength);
      if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
        return {
          ok: false,
          status: 413,
          error: "Request payload exceeds the maximum allowed size.",
        };
      }
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Invalid JSON request body.",
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "Request payload exceeds the maximum allowed size.",
    };
  }

  try {
    const data: unknown = JSON.parse(rawText);
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Invalid JSON request body.",
    };
  }
}
