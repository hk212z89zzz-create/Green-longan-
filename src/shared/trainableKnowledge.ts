/**
 * Trainable Local Knowledge Schema, Validation & Bridge Safety Guardrails (v0.5).
 *
 * Shared across:
 * - Browser IndexedDB learned knowledge store
 * - Unified Local AI inverted index
 * - Server-authenticated Gemini sync bridge (/api/bridge/*)
 *
 * Safety: Every learned or external-Gemini candidate MUST pass agricultural
 * safety checks (zero chemical dosages, zero active-ingredient/mixing advice,
 * synchronized VI | EN, and "khuyến / khuyến nghị / khuyến nông" spelling).
 */

import {
  checkSafetyGuardrail,
  type KnowledgeCategory,
} from "./knowledgeCore.ts";
import { stripDiacritics } from "./textUtils.ts";

export type LearnedKnowledgeSource = "user_taught" | "gemini_bridge";
export type LearnedKnowledgeStatus = "approved" | "pending" | "blocked";

export interface LearnedKnowledgeRecord {
  readonly id: string;
  readonly category: KnowledgeCategory;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly qVi: string;
  readonly qEn: string;
  readonly aVi: string;
  readonly aEn: string;
  readonly synonyms: readonly string[];
  readonly keywords: readonly string[];
  readonly priorityBoost: number;
  readonly helpfulVotes: number;
  readonly source: LearnedKnowledgeSource;
  readonly status: LearnedKnowledgeStatus;
  readonly safetyNote?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly seedOrigin?: "gap" | "matrix_8d" | "manual";
  readonly questionStyle?: string;
  readonly rubricScore?: {
    readonly total: number;
    readonly naturalness: number;
    readonly novelty: number;
    readonly grounding: number;
    readonly maxSimilarity: number;
    readonly styleNotes: readonly string[];
  };
}

export interface BridgeGapQuestion {
  readonly id: string;
  readonly query: string;
  readonly language: "vi" | "en";
  readonly reason: string;
  readonly createdAt: string;
}

export interface BridgeSyncDraft extends LearnedKnowledgeRecord {
  readonly generatedBy: string;
  readonly reviewedAt?: string;
}

export interface CandidateValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly record: LearnedKnowledgeRecord;
}

const VALID_CATEGORIES = new Set<KnowledgeCategory>([
  "disease",
  "vector",
  "hygiene",
  "weather",
  "identification",
  "guidance",
  "photo",
  "variety",
  "app_help",
]);

const DOSE_REGEX =
  /\b(\d+(?:[.,]\d+)?\s*(?:ml|cc|g|gr|gram|kg|l|lit|lít|nap|nắp|muong|muỗng|goi|gói)\s*(?:\/|per|moi|mỗi|tren|trên)?\s*(?:lit|lít|binh|bình|ha|cay|cây|water|liter|litre)?|pha\s+\d+)/i;

const TYPO_OR_UNSAFE_WORDING_REGEX =
  /\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i;

export function sanitizePlainText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeTokenList(raw: unknown, maxItems = 12): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = sanitizePlainText(item, 48);
    if (clean.length < 2) continue;
    const norm = stripDiacritics(clean);
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function makeStableId(prefix: string, seedText: string): string {
  const norm = stripDiacritics(seedText)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${norm || "entry"}_${Date.now().toString(36)}_${suffix}`;
}

export function validateAndScreenLearnedCandidate(
  raw: unknown,
  opts?: {
    defaultSource?: LearnedKnowledgeSource;
    defaultStatus?: LearnedKnowledgeStatus;
  }
): CandidateValidationResult {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const now = new Date().toISOString();
  const rawCategory =
    typeof obj.category === "string" &&
    VALID_CATEGORIES.has(obj.category as KnowledgeCategory)
      ? (obj.category as KnowledgeCategory)
      : "disease";

  const qVi = sanitizePlainText(obj.qVi, 240);
  const qEn = sanitizePlainText(obj.qEn, 240) || qVi;
  const aVi = sanitizePlainText(obj.aVi, 1400);
  const aEn = sanitizePlainText(obj.aEn, 1400) || aVi;
  const titleVi = sanitizePlainText(obj.titleVi, 120) || qVi.slice(0, 90);
  const titleEn = sanitizePlainText(obj.titleEn, 120) || qEn.slice(0, 90);
  const synonyms = sanitizeTokenList(obj.synonyms, 12);
  const keywords = sanitizeTokenList(obj.keywords, 12);

  const rawId = sanitizePlainText(obj.id, 64).replace(/[^a-zA-Z0-9_-]/g, "");
  const id = rawId.length >= 4 ? rawId : makeStableId("learn", titleVi || qVi);

  const source: LearnedKnowledgeSource =
    obj.source === "gemini_bridge" || obj.source === "user_taught"
      ? obj.source
      : (opts?.defaultSource ?? "user_taught");

  const requestedStatus: LearnedKnowledgeStatus =
    obj.status === "approved" ||
    obj.status === "pending" ||
    obj.status === "blocked"
      ? obj.status
      : (opts?.defaultStatus ?? "pending");

  const priorityRaw = Number(obj.priorityBoost);
  const priorityBoost =
    Number.isFinite(priorityRaw) && priorityRaw >= 0.5 && priorityRaw <= 3.0
      ? Number(priorityRaw.toFixed(2))
      : 1.3;

  const votesRaw = Number(obj.helpfulVotes);
  const helpfulVotes =
    Number.isFinite(votesRaw) && votesRaw >= 0 && votesRaw <= 10000
      ? Math.floor(votesRaw)
      : 0;

  const createdAt =
    typeof obj.createdAt === "string" && obj.createdAt.length >= 10
      ? obj.createdAt.slice(0, 40)
      : now;

  const baseRecord: LearnedKnowledgeRecord = {
    id,
    category: rawCategory,
    titleVi,
    titleEn,
    qVi,
    qEn,
    aVi,
    aEn,
    synonyms,
    keywords,
    priorityBoost,
    helpfulVotes,
    source,
    status: requestedStatus,
    createdAt,
    updatedAt: now,
  };

  if (qVi.length < 4 || aVi.length < 12) {
    return {
      ok: false,
      reason: "missing_bilingual_content",
      record: {
        ...baseRecord,
        status: "blocked",
        safetyNote: "Nội dung câu hỏi hoặc câu trả lời quá ngắn.",
      },
    };
  }

  const combined = `${titleVi} ${titleEn} ${qVi} ${qEn} ${aVi} ${aEn} ${synonyms.join(" ")} ${keywords.join(" ")}`;

  // 1. Check hard chemical-dosage / active-ingredient guardrail
  const guardrailVi = checkSafetyGuardrail(combined, "vi");
  if (guardrailVi.triggered || DOSE_REGEX.test(combined)) {
    return {
      ok: false,
      reason: guardrailVi.triggered ? guardrailVi.reason : "chemical_dosage",
      record: {
        ...baseRecord,
        status: "blocked",
        safetyNote:
          "Bị chặn bởi quy tắc an toàn nông nghiệp: có dấu hiệu nhắc liều lượng, pha trộn hoặc tên thuốc hóa học.",
      },
    };
  }

  // 2. Enforce clean "khuyến nghị / khuyến nông" and "tôi – bạn" wording
  if (TYPO_OR_UNSAFE_WORDING_REGEX.test(`${titleVi} ${qVi} ${aVi}`)) {
    return {
      ok: false,
      reason: "wording_policy",
      record: {
        ...baseRecord,
        status: "blocked",
        safetyNote:
          "Cần dùng 'khuyến / khuyến nghị / khuyến nông' và cách xưng hô 'tôi – bạn'.",
      },
    };
  }

  return {
    ok: true,
    record: baseRecord,
  };
}

export function validateBridgeImportPayload(body: unknown): {
  ok: boolean;
  error?: string;
  generatedBy: string;
  accepted: BridgeSyncDraft[];
  rejected: Array<{ title: string; reason: string }>;
} {
  const obj =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;

  if (!obj || !Array.isArray(obj.entries)) {
    return {
      ok: false,
      error: "Gói đồng bộ cần chứa mảng entries hợp lệ.",
      generatedBy: "unknown",
      accepted: [],
      rejected: [],
    };
  }

  if (obj.entries.length === 0 || obj.entries.length > 50) {
    return {
      ok: false,
      error: "Mỗi lần đồng bộ chỉ nhận từ 1 đến 50 mục tri thức.",
      generatedBy: "unknown",
      accepted: [],
      rejected: [],
    };
  }

  const generatedBy =
    sanitizePlainText(obj.generatedBy, 64) || "gemini-external-bridge";

  const accepted: BridgeSyncDraft[] = [];
  const rejected: Array<{ title: string; reason: string }> = [];

  for (const rawItem of obj.entries) {
    const check = validateAndScreenLearnedCandidate(rawItem, {
      defaultSource: "gemini_bridge",
      defaultStatus: "pending",
    });
    if (!check.ok) {
      rejected.push({
        title: check.record.titleVi || check.record.qVi || "Mục không tên",
        reason: check.record.safetyNote || check.reason || "rejected",
      });
      continue;
    }
    accepted.push({
      ...check.record,
      source: "gemini_bridge",
      // External drafts ALWAYS land as pending until reviewed in Dev Mode.
      status: "pending",
      generatedBy,
    });
  }

  return {
    ok: true,
    generatedBy,
    accepted,
    rejected,
  };
}