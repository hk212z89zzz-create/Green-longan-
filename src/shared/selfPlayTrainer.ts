/**
 * Closed-Loop Self-Play Q&A Training Algorithm, Deterministic 4-Axis Rubric
 * Critic, Jaccard Novelty Deduplicator, and Wi-Fi Auto-Bridge Evaluator.
 *
 * Shared across:
 * - Browser Self-Play Training Studio & gentle Wi-Fi background scheduler
 * - Express server training batch endpoint (/api/bridge/train-batch)
 * - Automated unit tests (scripts/test-core.ts & scripts/test-references.ts)
 *
 * Zero fake metrics: every rubric score is computed deterministically from
 * real safety, style, novelty (Jaccard token overlap), and bilingual checks.
 */

import {
  MILLION_ANGLES,
  MILLION_CONTEXTS,
  MILLION_PARTS,
  MILLION_SEASONS,
  MILLION_STAGES,
  MILLION_SYMPTOMS,
  MILLION_TOTAL,
  MILLION_TOPICS,
  MILLION_VARIETIES,
  decodeMillionIndex,
  formatMillionId,
} from "./millionQa.ts";
import type { KnowledgeCategory } from "./knowledgeCore.ts";
import {
  validateAndScreenLearnedCandidate,
  type BridgeGapQuestion,
  type LearnedKnowledgeRecord,
} from "./trainableKnowledge.ts";
import { stripDiacritics } from "./textUtils.ts";

export type TrainingQuestionStyle =
  | "short_phone"
  | "yes_no"
  | "what_if"
  | "comparison"
  | "story_context";

export interface TrainingSeed {
  readonly id: string;
  readonly origin: "gap" | "matrix_8d";
  readonly category: KnowledgeCategory;
  readonly questionStyle: TrainingQuestionStyle;
  readonly promptVi: string;
  readonly promptEn: string;
  readonly matrixId?: string;
}

export interface TrainingRubricScore {
  readonly total: number; // 0-100
  readonly naturalness: number; // 0-35
  readonly novelty: number; // 0-35
  readonly grounding: number; // 0-30
  readonly maxSimilarity: number; // 0-1 Jaccard token overlap
  readonly safetyPassed: boolean;
  readonly isDuplicate: boolean;
  readonly styleNotes: readonly string[];
}

export interface TrainingRunSummary {
  readonly id: string;
  readonly ranAt: string;
  readonly trigger: "auto_wifi" | "manual";
  readonly topicFilter: KnowledgeCategory | "all";
  readonly requested: number;
  readonly accepted: number;
  readonly rejectedSafety: number;
  readonly rejectedDuplicate: number;
  readonly avgScore: number;
  readonly model: string;
}

export type NetworkConnectionKind =
  | "wifi"
  | "ethernet"
  | "cellular"
  | "other"
  | "unknown"
  | "offline";

export interface AutoBridgeNetworkInput {
  readonly isOnline: boolean;
  readonly connectionType?: string | null;
  readonly effectiveType?: string | null;
  readonly saveData?: boolean;
  readonly autoEnabled: boolean;
}

export interface AutoBridgeNetworkState {
  readonly eligible: boolean;
  readonly reasonCode:
    | "paused_by_user"
    | "offline"
    | "save_data"
    | "cellular"
    | "slow_network"
    | "wifi_ready"
    | "online_fallback";
  readonly connectionKind: NetworkConnectionKind;
  readonly labelVi: string;
  readonly labelEn: string;
}

export const DUPLICATE_JACCARD_THRESHOLD = 0.65;
export const AUTO_APPROVE_SCORE_THRESHOLD = 80;
export const AUTO_TRAIN_COOLDOWN_MS = 20 * 60 * 1000; // 20 min gentle cadence
export const AUTO_BRIDGE_DEFAULT_ENABLED = true;
export const AUTO_BRIDGE_RETRY_DELAY_MS = 45 * 1000;
export const AUTO_BRIDGE_MAX_RETRIES = 2;
export const BASIC_TRAIN_MAX_BATCH = 5;
export const DEV_TRAIN_MAX_BATCH = 8;

export type TrainBatchTier = "basic" | "dev";

export function resolveTrainBatchTierLimit(
  isDev: boolean,
  requestedCount: number
): { tier: TrainBatchTier; maxBatch: number; effectiveCount: number } {
  const tier: TrainBatchTier = isDev ? "dev" : "basic";
  const maxBatch = isDev ? DEV_TRAIN_MAX_BATCH : BASIC_TRAIN_MAX_BATCH;
  const safeRequested = Number.isFinite(requestedCount)
    ? Math.floor(requestedCount)
    : 3;
  return {
    tier,
    maxBatch,
    effectiveCount: Math.max(1, Math.min(maxBatch, safeRequested)),
  };
}

const QUESTION_STYLES: readonly TrainingQuestionStyle[] = [
  "short_phone",
  "yes_no",
  "what_if",
  "comparison",
  "story_context",
];

const TOPIC_INDEX_TO_CATEGORY: Record<number, KnowledgeCategory> = {
  0: "disease",
  1: "disease",
  2: "vector",
  3: "hygiene",
  4: "weather",
  5: "identification",
  6: "photo",
  7: "variety",
  8: "guidance",
  9: "disease",
};

const CATEGORY_TO_TOPIC_INDICES: Record<KnowledgeCategory, readonly number[]> = {
  disease: [0, 1, 9],
  vector: [2],
  hygiene: [3],
  weather: [4],
  identification: [5],
  photo: [6],
  variety: [7],
  guidance: [8],
  app_help: [6, 8],
};

const STOPWORDS = new Set([
  "la", "va", "co", "khong", "the", "nao", "gi", "cua", "cho", "toi", "ban",
  "nha", "o", "tren", "cay", "nhan", "bi", "nhu", "hay", "hoac", "duoc",
  "ma", "thi", "nen", "voi", "khi", "ra", "bi", "day", "nay", "kia", "lam",
  "sao", "can", "mot", "cac", "nhung", "trong", "ngoai", "toi", "minh",
  "the", "is", "are", "on", "in", "my", "to", "for", "of", "and", "or",
  "with", "when", "can", "should", "do", "does", "what", "how", "it", "a", "an",
]);

export function tokenizeForSimilarity(text: string): Set<string> {
  const norm = stripDiacritics(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");
  const out = new Set<string>();
  for (const part of norm.split(/\s+/)) {
    if (part.length < 2 || STOPWORDS.has(part)) continue;
    out.add(part);
  }
  return out;
}

export function computeJaccardSimilarity(a: string, b: string): number {
  const setA = tokenizeForSimilarity(a);
  const setB = tokenizeForSimilarity(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersect = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersect += 1;
  }
  const union = setA.size + setB.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

/**
 * Deterministic Wi-Fi / online eligibility evaluator.
 * - On Chromium / Android with Network Information API: auto-enables on Wi-Fi/Ethernet,
 *   stays offline on cellular/Data Saver to protect mobile data.
 * - On Safari / iOS / desktop browsers without `connection.type`: falls back to
 *   `navigator.onLine` (skipping Data Saver or explicit 2g/slow-2g links).
 */
export function evaluateAutoBridgeNetwork(
  input: AutoBridgeNetworkInput
): AutoBridgeNetworkState {
  if (!input.autoEnabled) {
    const kind: NetworkConnectionKind = !input.isOnline
      ? "offline"
      : input.connectionType === "wifi"
        ? "wifi"
        : input.connectionType === "ethernet"
          ? "ethernet"
          : input.connectionType === "cellular"
            ? "cellular"
            : "unknown";
    return {
      eligible: false,
      reasonCode: "paused_by_user",
      connectionKind: kind,
      labelVi: "Đã tạm dừng",
      labelEn: "Paused",
    };
  }

  if (!input.isOnline) {
    return {
      eligible: false,
      reasonCode: "offline",
      connectionKind: "offline",
      labelVi: "Ngoại tuyến",
      labelEn: "Offline",
    };
  }

  if (input.saveData) {
    return {
      eligible: false,
      reasonCode: "save_data",
      connectionKind:
        input.connectionType === "cellular" ? "cellular" : "unknown",
      labelVi: "Tiết kiệm dữ liệu",
      labelEn: "Data Saver",
    };
  }

  const rawType = (input.connectionType || "").toLowerCase().trim();
  const effType = (input.effectiveType || "").toLowerCase().trim();

  if (rawType === "wifi" || rawType === "ethernet") {
    return {
      eligible: true,
      reasonCode: "wifi_ready",
      connectionKind: rawType === "ethernet" ? "ethernet" : "wifi",
      labelVi: rawType === "ethernet" ? "Mạng dây" : "Wi-Fi",
      labelEn: rawType === "ethernet" ? "Ethernet" : "Wi-Fi",
    };
  }

  if (rawType === "cellular") {
    return {
      eligible: false,
      reasonCode: "cellular",
      connectionKind: "cellular",
      labelVi: "4G/5G · Đợi Wi-Fi",
      labelEn: "Cellular · Waiting Wi-Fi",
    };
  }

  if (effType === "slow-2g" || effType === "2g") {
    return {
      eligible: false,
      reasonCode: "slow_network",
      connectionKind: "other",
      labelVi: "Mạng yếu",
      labelEn: "Slow network",
    };
  }

  // Safari / iOS / desktop browsers omit `connection.type` — smart online fallback.
  return {
    eligible: true,
    reasonCode: "online_fallback",
    connectionKind: "unknown",
    labelVi: "Trực tuyến",
    labelEn: "Online",
  };
}

/**
 * Deterministic 4-Axis Quality Rubric Critic for Self-Play Q&A candidates.
 */
export function scoreTrainingCandidate(
  candidate: {
    readonly category: KnowledgeCategory;
    readonly qVi: string;
    readonly qEn: string;
    readonly aVi: string;
    readonly aEn: string;
    readonly synonyms?: readonly string[];
    readonly keywords?: readonly string[];
    readonly questionStyle?: TrainingQuestionStyle;
  },
  existingTexts: readonly string[]
): TrainingRubricScore {
  const checked = validateAndScreenLearnedCandidate(candidate, {
    defaultSource: "gemini_bridge",
    defaultStatus: "pending",
  });

  const styleNotes: string[] = [];

  // --- Axis 1: Naturalness (0-35) ---
  let naturalness = 35;
  const qVi = candidate.qVi.trim();
  const qEn = candidate.qEn.trim();
  const aVi = candidate.aVi.trim();
  const aEn = candidate.aEn.trim();

  if (/^\s*\[/.test(qVi) || /^\s*\[/.test(qEn)) {
    naturalness -= 14;
    styleNotes.push("Câu hỏi có ngoặc vuông đầu dòng");
  }
  if (/(^|\n)\s*[1234]\)\s+/.test(aVi) || /(^|\n)\s*[1234]\)\s+/.test(aEn)) {
    naturalness -= 14;
    styleNotes.push("Câu trả lời dạng mục số máy móc");
  }
  if (/^\s*[-•*]\s+/m.test(aVi)) {
    naturalness -= 6;
    styleNotes.push("Nên ưu tiên văn xuôi tự nhiên thay vì gạch đầu dòng");
  }
  if (aVi.length < 70) {
    naturalness -= 10;
    styleNotes.push("Câu trả lời hơi ngắn");
  } else if (aVi.length > 780) {
    naturalness -= 6;
    styleNotes.push("Câu trả lời hơi dài cho màn hình điện thoại");
  }
  if (/\b(tôi|mình)\b/i.test(aVi) && /\bbạn\b/i.test(aVi)) {
    naturalness = Math.min(35, naturalness + 2);
  } else {
    naturalness -= 5;
    styleNotes.push("Thiếu xưng hô gần gũi tôi–bạn");
  }
  if (!/[?？]\s*$/.test(qVi)) {
    naturalness -= 4;
  }
  if (
    candidate.questionStyle === "yes_no" &&
    /^(có|không|chưa|chưa hẳn|không hẳn|tùy|tùy tình huống)\b/i.test(aVi)
  ) {
    naturalness = Math.min(35, naturalness + 2);
  }
  naturalness = Math.max(0, Math.min(35, naturalness));

  // --- Axis 2: Novelty & Deduplication (0-35) ---
  let maxSimilarity = 0;
  for (const prev of existingTexts) {
    const sim = computeJaccardSimilarity(qVi, prev);
    if (sim > maxSimilarity) maxSimilarity = sim;
  }
  const isDuplicate = maxSimilarity >= DUPLICATE_JACCARD_THRESHOLD;
  const novelty = Math.max(0, Math.min(35, Math.round(35 * (1 - maxSimilarity))));
  if (isDuplicate) {
    styleNotes.push(`Trùng gần giống câu đã có (${Math.round(maxSimilarity * 100)}%)`);
  }

  // --- Axis 3: Grounding & Bilingual Completeness (0-30) ---
  let grounding = 0;
  if (qVi.length >= 10 && qEn.length >= 10 && qVi !== qEn) {
    grounding += 8;
  } else if (qVi.length >= 8) {
    grounding += 3;
  }
  if (aVi.length >= 60 && aEn.length >= 60 && aVi !== aEn) {
    grounding += 8;
  } else if (aVi.length >= 40) {
    grounding += 3;
  }
  const synCount = (candidate.synonyms ?? []).length;
  const kwCount = (candidate.keywords ?? []).length;
  if (synCount >= 2) grounding += 5;
  else if (synCount >= 1) grounding += 2;
  if (kwCount >= 2) grounding += 4;
  else if (kwCount >= 1) grounding += 2;

  const needsExtensionMention =
    candidate.category === "disease" ||
    candidate.category === "vector" ||
    candidate.category === "hygiene";
  if (!needsExtensionMention || /khuyến nông|trạm bảo vệ thực vật|extension/i.test(`${aVi} ${aEn}`)) {
    grounding += 5;
  } else {
    styleNotes.push("Nên nhắc liên hệ cán bộ khuyến nông khi nghi bệnh");
  }
  grounding = Math.max(0, Math.min(30, grounding));

  const total = Math.max(0, Math.min(100, naturalness + novelty + grounding));

  return {
    total,
    naturalness,
    novelty,
    grounding,
    maxSimilarity: Number(maxSimilarity.toFixed(3)),
    safetyPassed: checked.ok,
    isDuplicate,
    styleNotes,
  };
}

function deterministicHash(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Curriculum Scheduler: mixes unresolved real user gap questions (up to 50%)
 * with under-represented 8D orchard scenarios weighted away from saturated
 * categories and toward helpful-feedback gaps.
 */
export function buildTrainingSeeds(options: {
  count: number;
  topicFilter?: KnowledgeCategory | "all";
  gapQuestions: readonly BridgeGapQuestion[];
  existingEntries: readonly LearnedKnowledgeRecord[];
  seedOffset?: number;
}): TrainingSeed[] {
  const count = Math.max(1, Math.min(8, Math.floor(options.count)));
  const filter = options.topicFilter ?? "all";
  const seeds: TrainingSeed[] = [];
  const usedGapNorms = new Set<string>();

  // 1. Prioritize unresolved real user gap questions (up to half of batch)
  const maxGaps = Math.max(1, Math.ceil(count / 2));
  for (const gap of options.gapQuestions) {
    if (seeds.length >= maxGaps) break;
    const norm = stripDiacritics(gap.query);
    if (usedGapNorms.has(norm)) continue;
    const alreadyCovered = options.existingEntries.some(
      (e) => computeJaccardSimilarity(gap.query, e.qVi) >= DUPLICATE_JACCARD_THRESHOLD
    );
    if (alreadyCovered) continue;
    usedGapNorms.add(norm);
    const cat: KnowledgeCategory = filter === "all" ? "disease" : filter;
    seeds.push({
      id: `seed_gap_${seeds.length}`,
      origin: "gap",
      category: cat,
      questionStyle: QUESTION_STYLES[seeds.length % QUESTION_STYLES.length]!,
      promptVi: `Dựa trên câu hỏi thật chưa có đáp án rõ: "${gap.query}". Hãy viết lại thành câu hỏi tự nhiên và giải đáp thân thiện.`,
      promptEn: `Based on an unanswered grower question: "${gap.query}". Rewrite it naturally and give a warm, clear reply.`,
    });
  }

  // 2. Compute category density so curriculum prioritizes less-covered topics
  const catCounts = new Map<KnowledgeCategory, number>();
  for (const entry of options.existingEntries) {
    catCounts.set(entry.category, (catCounts.get(entry.category) ?? 0) + 1);
  }

  const baseSeed =
    options.seedOffset ??
    deterministicHash(`${Date.now()}:${options.existingEntries.length}`);
  let state = baseSeed || 1337;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };

  let guard = 0;
  while (seeds.length < count && guard < 40) {
    guard += 1;
    let idx = Math.floor(nextRand() * MILLION_TOTAL);
    const decoded = decodeMillionIndex(idx);

    const allowedTopics =
      filter !== "all" ? CATEGORY_TO_TOPIC_INDICES[filter] : undefined;
    const chosenTopic = allowedTopics
      ? allowedTopics[Math.floor(nextRand() * allowedTopics.length)]!
      : decoded.topic;

    const category =
      filter !== "all"
        ? filter
        : (TOPIC_INDEX_TO_CATEGORY[chosenTopic] ?? "disease");

    // Softly skip saturated categories if we still have budget
    const density = catCounts.get(category) ?? 0;
    if (filter === "all" && density >= 6 && guard < 20 && nextRand() < 0.7) {
      continue;
    }

    const finalIdx =
      chosenTopic === decoded.topic
        ? idx
        : Math.max(
            0,
            Math.min(
              MILLION_TOTAL - 1,
              idx + (chosenTopic - decoded.topic) * 10_000_000
            )
          );
    const c = decodeMillionIndex(finalIdx);
    const topic = MILLION_TOPICS[c.topic]!;
    const variety = MILLION_VARIETIES[c.variety]!;
    const part = MILLION_PARTS[c.part]!;
    const symptom = MILLION_SYMPTOMS[c.symptom]!;
    const season = MILLION_SEASONS[c.season]!;
    const stage = MILLION_STAGES[c.stage]!;
    const ctx = MILLION_CONTEXTS[c.context]!;
    const angle = MILLION_ANGLES[c.angle]!;
    const style = QUESTION_STYLES[seeds.length % QUESTION_STYLES.length]!;
    const matrixId = formatMillionId(finalIdx);

    seeds.push({
      id: `seed_m8_${seeds.length}`,
      origin: "matrix_8d",
      category,
      questionStyle: style,
      matrixId,
      promptVi: `Tình huống thực tế ${matrixId}: giống ${variety.labelVi}, mô hình ${ctx.labelVi}, giai đoạn ${stage.labelVi}, bộ phận ${part.labelVi}, dấu hiệu ${symptom.labelVi}, thời tiết ${season.labelVi}, góc hỏi ${angle.labelVi} (chủ đề ${topic.labelVi}).`,
      promptEn: `Orchard scenario ${matrixId}: ${variety.labelEn}, ${ctx.labelEn}, ${stage.labelEn}, ${part.labelEn}, ${symptom.labelEn}, ${season.labelEn}, angle ${angle.labelEn} (topic ${topic.labelEn}).`,
    });
    catCounts.set(category, density + 1);
  }

  return seeds;
}