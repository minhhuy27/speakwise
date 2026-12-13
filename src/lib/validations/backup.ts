import { z } from "zod";
import { ERROR_CATEGORIES } from "@/lib/validations/mistake";
import { userProfileFormSchema } from "@/lib/validations/profile";
import { partScoreSchema } from "@/lib/validations/test";
import type { VocabStatus } from "@/types/domain";

export const SPEAKWISE_BACKUP_VERSION = 1 as const;

export const FIRESTORE_DOC_ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;

export const firestoreDocIdSchema = z
  .string()
  .trim()
  .regex(
    FIRESTORE_DOC_ID_REGEX,
    "Document ID must contain only letters, numbers, hyphens, or underscores (1–128 chars)"
  );

const httpsBackupAudioUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .url("Audio URL must be a valid URL")
  .refine((url) => {
    try {
      return new URL(url).protocol === "https:";
    } catch {
      return false;
    }
  }, "Audio URL must use HTTPS");

export const VOCAB_STATUSES = [
  "new",
  "learning",
  "review",
  "mastered",
] as const satisfies readonly VocabStatus[];

export const vocabCardBackupSchema = z.object({
  id: firestoreDocIdSchema,
  word: z.string().trim().min(1, "Normalized word is required").max(200),
  displayWord: z.string().trim().min(1, "Display word is required").max(200),
  ipa: z.string().max(200).default(""),
  partOfSpeech: z.string().trim().min(1, "Part of speech is required").max(200),
  meaningEn: z.string().trim().min(1, "English meaning is required").max(2000),
  meaningVi: z.string().trim().min(1, "Vietnamese meaning is required").max(2000),
  exampleEn: z.string().max(2000).default(""),
  exampleVi: z.string().max(2000).default(""),
  audioUrl: httpsBackupAudioUrlSchema.optional(),
  wordFamily: z.array(z.string().max(200)).max(30).default([]),
  collocations: z.array(z.string().max(200)).max(30).default([]),
  tags: z.array(z.string().max(200)).max(30).default([]),
  personalNote: z.string().max(2000).optional(),
  sourceTestId: firestoreDocIdSchema.optional(),
  sourceMistakeId: firestoreDocIdSchema.optional(),
  status: z.enum(VOCAB_STATUSES),
  easeFactor: z.number().finite().min(1.3),
  intervalDays: z.number().int().min(0),
  repetitions: z.number().int().min(0),
  lapses: z.number().int().min(0),
  nextReviewAt: z.string().trim().min(1, "nextReviewAt is required").max(200),
  lastReviewedAt: z.string().trim().min(1).max(200).optional(),
  createdAt: z.string().trim().min(1, "createdAt is required").max(200),
  updatedAt: z.string().trim().min(1, "updatedAt is required").max(200),
});

export const testAttemptBackupSchema = z.object({
  id: firestoreDocIdSchema,
  mode: z.enum(["full_test", "mini_or_part"]),
  title: z.string().trim().min(1, "Test title is required").max(200),
  source: z.string().trim().min(1, "Test source is required").max(200),
  takenAt: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "takenAt must use YYYY-MM-DD format"),
  durationMinutes: z.number().int().min(1).max(300),
  parts: z
    .object({
      part1: partScoreSchema.optional(),
      part2: partScoreSchema.optional(),
      part3: partScoreSchema.optional(),
      part4: partScoreSchema.optional(),
      part5: partScoreSchema.optional(),
      part6: partScoreSchema.optional(),
      part7: partScoreSchema.optional(),
    })
    .default({}),
  listeningCorrect: z.number().int().min(0).max(100),
  readingCorrect: z.number().int().min(0).max(100),
  listeningScore: z.number().int().min(0).max(495),
  readingScore: z.number().int().min(0).max(495),
  totalScore: z.number().int().min(0).max(990),
  isManualScoreOverride: z.boolean(),
  reflectionNote: z.string().max(2000).optional(),
  mistakeCount: z.number().int().min(0),
  createdAt: z.string().trim().min(1, "createdAt is required").max(200),
  updatedAt: z.string().trim().min(1, "updatedAt is required").max(200),
});

export const mistakeRecordBackupSchema = z.object({
  id: firestoreDocIdSchema,
  testId: firestoreDocIdSchema,
  testTitle: z.string().trim().min(1, "testTitle is required").max(200),
  part: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
  ]),
  questionNumber: z.number().int().min(1).max(200).optional(),
  errorCategory: z.enum(ERROR_CATEGORIES),
  promptSnippet: z.string().trim().min(1, "promptSnippet is required").max(2000),
  userAnswer: z.string().max(200).optional(),
  correctAnswer: z.string().max(200).optional(),
  explanation: z.string().max(2000).optional(),
  extractedWord: z.string().max(200).optional(),
  linkedVocabId: firestoreDocIdSchema.optional(),
  createdAt: z.string().trim().min(1, "createdAt is required").max(200),
});

export const speakwiseBackupSchema = z.object({
  app: z.literal("speakwise"),
  version: z.literal(SPEAKWISE_BACKUP_VERSION),
  exportedAt: z
    .string()
    .trim()
    .min(1, "exportedAt timestamp is required")
    .max(200),
  profile: userProfileFormSchema.optional(),
  vocab: z.array(vocabCardBackupSchema).max(5000).default([]),
  tests: z.array(testAttemptBackupSchema).max(1000).default([]),
  mistakes: z.array(mistakeRecordBackupSchema).max(10000).default([]),
});

export type SpeakWiseBackupPayload = z.infer<typeof speakwiseBackupSchema>;
export type VocabCardBackup = z.infer<typeof vocabCardBackupSchema>;
export type TestAttemptBackup = z.infer<typeof testAttemptBackupSchema>;
export type MistakeRecordBackup = z.infer<typeof mistakeRecordBackupSchema>;
