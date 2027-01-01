/**
 * Autonomous Query Self-Evaluation & Dynamic Skill Branching Engine.
 *
 * Pure, deterministic, offline-first (< 1 ms per query).
 * Evaluates every real user Q&A pair for:
 *  1. Safety compliance (zero chemical dosages / brands / tank mixing)
 *  2. Domain relevance (filters out chit-chat and unrelated queries)
 *  3. Right/wrong quality rubric (grounding, conciseness, specificity, tone/spelling)
 *  4. Deduplication via Jaccard token similarity against existing branches
 *  5. Missing context detection -> generates sharper follow-up / training questions
 *
 * Vietnamese voice policy: "tôi – bạn" and "khuyến / khuyến nghị / khuyến nông".
 */

import { detectConversationalIntent } from "./crossLangIntent.ts";
import { checkSafetyGuardrail, type KnowledgeCategory } from "./knowledgeCore.ts";
import {
  DUPLICATE_JACCARD_THRESHOLD,
  computeJaccardSimilarity,
} from "./selfPlayTrainer.ts";
import { stripDiacritics } from "./textUtils.ts";
import type { LearnedKnowledgeRecord } from "./trainableKnowledge.ts";

export type SkillBranchId =
  | "variety_traits"
  | "symptom_screening"
  | "pruning_hygiene"
  | "weather_planting"
  | "vector_spread"
  | "safety_guardrail"
  | "clarification_qa";

export interface SkillBranchMeta {
  readonly id: SkillBranchId;
  readonly category: KnowledgeCategory;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
}

export const SKILL_BRANCH_META: Readonly<Record<SkillBranchId, SkillBranchMeta>> = {
  variety_traits: {
    id: "variety_traits",
    category: "variety",
    labelVi: "Giống nhãn & đặc tính",
    labelEn: "Cultivar traits",
    descVi: "So sánh vị, cùi, sức chống chịu theo từng giống (T1, Idor, Xuồng cơm vàng, Hương chi…).",
    descEn: "Flavor, pulp, and tolerance across cultivars (T1, Idor, Xuong com vang, Huong chi…).",
  },
  symptom_screening: {
    id: "symptom_screening",
    category: "disease",
    labelVi: "Sàng lọc triệu chứng chổi rồng",
    labelEn: "Symptom screening",
    descVi: "Nhận diện đọt non xoăn chụm và phân biệt với cháy nắng, thiếu chất hoặc sâu hại.",
    descEn: "Spotting curled bunched shoots vs. heat stress, nutrient issues, or pests.",
  },
  pruning_hygiene: {
    id: "pruning_hygiene",
    category: "hygiene",
    labelVi: "Cắt tỉa & vệ sinh vườn",
    labelEn: "Pruning & hygiene",
    descVi: "Cắt khoanh vùng cành bệnh, khử trùng kéo và tiêu hủy cành xa vườn.",
    descEn: "Selective pruning, tool sanitization, and disposing of suspect cuttings.",
  },
  weather_planting: {
    id: "weather_planting",
    category: "weather",
    labelVi: "Thời tiết & trồng mới",
    labelEn: "Weather & planting",
    descVi: "Đánh giá mưa, nắng nóng, gió mạnh và độ ẩm khi xuống giống hoặc cắt tỉa.",
    descEn: "Evaluating rain, heat, wind, and humidity for transplanting or pruning.",
  },
  vector_spread: {
    id: "vector_spread",
    category: "vector",
    labelVi: "Nhện lông nhung & lây lan",
    labelEn: "Mite vector & spread",
    descVi: "Cơ chế lây qua nhện lông nhung, gió, côn trùng và cành chiết/mắt ghép.",
    descEn: "Spread via eriophyid mites, wind, insects, and infected propagation stock.",
  },
  safety_guardrail: {
    id: "safety_guardrail",
    category: "guidance",
    labelVi: "Rào chắn an toàn hóa chất",
    labelEn: "Chemical safety guardrail",
    descVi: "Từ chối kê liều thuốc hóa học và hướng dẫn liên hệ cán bộ khuyến nông.",
    descEn: "Blocking chemical prescriptions and redirecting to local extension staff.",
  },
  clarification_qa: {
    id: "clarification_qa",
    category: "identification",
    labelVi: "Vấn đáp làm rõ ngữ cảnh",
    labelEn: "Context clarification Q&A",
    descVi: "Câu hỏi còn thiếu giống cây hoặc bộ phận bị bệnh, cần sinh câu hỏi hỏi lại.",
    descEn: "Queries missing cultivar or plant part, triggering clarifying follow-ups.",
  },
};

export const ALL_SKILL_BRANCH_IDS: readonly SkillBranchId[] = [
  "symptom_screening",
  "variety_traits",
  "pruning_hygiene",
  "weather_planting",
  "vector_spread",
  "safety_guardrail",
  "clarification_qa",
];

export type SkillBranchVerdict =
  | "approved"
  | "needs_review"
  | "rejected_safety"
  | "skipped_duplicate"
  | "skipped_noise";

export interface MissingContextSlots {
  readonly missingVariety: boolean;
  readonly missingPart: boolean;
  readonly missingWeatherOrStage: boolean;
}

export interface SkillBranchRubric {
  readonly total: number;
  readonly grounding: number; // 0..35
  readonly conciseness: number; // 0..30
  readonly specificity: number; // 0..35
  readonly maxSimilarity: number; // 0..1
  readonly styleNotes: readonly string[];
}

export interface SkillBranchEvaluation {
  readonly verdict: SkillBranchVerdict;
  readonly branchId: SkillBranchId;
  readonly category: KnowledgeCategory;
  readonly score: number;
  readonly rubric: SkillBranchRubric;
  readonly missingSlots: MissingContextSlots;
  readonly suggestedQuestionsVi: readonly string[];
  readonly suggestedQuestionsEn: readonly string[];
  readonly issuesVi: readonly string[];
  readonly issuesEn: readonly string[];
  readonly matchedDuplicateId: string | null;
}

const DOMAIN_SIGNAL_RE =
  /\b(nhan|longan|choi rong|witches?\s*broom|dau lan|xoan la|la xoan|chum la|nhen long nhung|gall\s*mite|eriophyid|la non|dot non|la banh te|choi ngon|chum hoa|cat tia|tia canh|prun\w*|chiet canh|mat ghep|graft\w*|trong nhan|xuong giong|thoi tiet|nhiet do|do am|mua|nang|gio|t1|idor|edor|xuong com vang|huong chi|tieu da bo|duong phen|mien thiet|vang la|dom la|chay mep|benh|trieu chung|khuyen nong|khoe manh|healthy|leaf|shoot|variety|cultivar|weather|humidity|rain)\b/i;

const VARIETY_RE =
  /\b(nhan\s*t1|\bt1\b|idor|edor|e\s*do|i\s*do|xuong\s*com\s*vang|xuong|huong\s*chi|tieu\s*da\s*bo|duong\s*phen|mien\s*thiet|longan\s*t1)\b/i;

const PART_RE =
  /\b(la non|dot non|la banh te|la gia|mat duoi la|choi ngon|ngon cay|canh|chum hoa|hoa|trai|qua|than|re|young\s*leav|young\s*leaf|mature\s*leaf|shoot|flower|fruit|branch|root|trunk|canopy)\b/i;

const SYMPTOM_RE =
  /\b(choi rong|witches?\s*broom|xoan|chum|co ngan|rut ngan|bien dang|vang la|dom nau|chay mep|phan trang|nam|sau|rep|curl\w*|bunch\w*|stunt\w*|yellow\w*|scorch|spot|mold|fungus|pest)\b/i;

const PRUNING_RE =
  /\b(cat tia|tia canh|cat bo|chat cay|ve sinh keo|lau con|khu trung|tieu huy|prun\w*|trim|cut\s*branch|sanitiz\w*|steriliz\w*|shear|dispos\w*)\b/i;

const WEATHER_RE =
  /\b(thoi tiet|nhiet do|do am|mua|nang|gio|nong|hanh|am uot|xuong giong|trong moi|weather|temp\w*|humid\w*|rain\w*|wind\w*|heat|dry|plant\w*|transplant\w*)\b/i;

const VECTOR_RE =
  /\b(nhen long nhung|nhen|lay lan|lay nhiem|lay sang|chiet canh|mat ghep|cay giong|vuon me|mite|eriophyid|vector|spread|contagious|graft\w*|scion|air.?layer|nursery)\b/i;

const EXTENSION_MENTION_RE = /\b(khuyen nong|tram bao ve thuc vat|extension|agronomist)\b/i;
const FORBIDDEN_TONE_RE = /\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i;
const UNSAFE_DOSE_IN_ANSWER_RE =
  /\b(\d+(?:[.,]\d+)?\s*(?:ml|cc|g|gr|gram|kg|l|lit|lít|nap|nắp|muong|muỗng|goi|gói)\s*(?:\/|per|moi|mỗi|tren|trên)\s*(?:lit|lít|binh|bình|ha|cay|cây|water|liter|litre)|pha\s+\d+\s*(?:ml|cc|g|gr|gram|nap|nắp|muong|muỗng|goi|gói))\b/i;

const VERBOSE_FILLER_RE =
  /^(?:xin chào|chào bạn|hello|hi there).*(?:tôi là nhãn xanh|i am nhãn xanh|chụp ảnh|gửi ảnh|3 bước)/i;

function countSentences(text: string): number {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return 0;
  const parts = cleaned
    .split(/[.!?…]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  return Math.max(1, parts.length);
}

export function classifySkillBranch(params: {
  queryNorm: string;
  querySafetyTriggered: boolean;
  missingVariety: boolean;
  missingPart: boolean;
}): SkillBranchId {
  const { queryNorm, querySafetyTriggered, missingVariety, missingPart } = params;

  if (querySafetyTriggered) return "safety_guardrail";
  if (PRUNING_RE.test(queryNorm)) return "pruning_hygiene";
  if (VECTOR_RE.test(queryNorm) && !SYMPTOM_RE.test(queryNorm)) return "vector_spread";
  if (WEATHER_RE.test(queryNorm) && !SYMPTOM_RE.test(queryNorm)) return "weather_planting";
  if (
    VARIETY_RE.test(queryNorm) &&
    !SYMPTOM_RE.test(queryNorm) &&
    /\b(ngon|ngot|vi|com|hat|dac diem|giong|so sanh|taste|sweet|flavor|aril|seed|trait|compar)\b/i.test(
      queryNorm
    )
  ) {
    return "variety_traits";
  }
  if (SYMPTOM_RE.test(queryNorm) && missingVariety && missingPart) {
    return "clarification_qa";
  }
  if (SYMPTOM_RE.test(queryNorm)) return "symptom_screening";
  if (VECTOR_RE.test(queryNorm)) return "vector_spread";
  if (WEATHER_RE.test(queryNorm)) return "weather_planting";
  if (VARIETY_RE.test(queryNorm)) return "variety_traits";
  return "clarification_qa";
}

function buildBetterQuestions(
  branchId: SkillBranchId,
  missing: MissingContextSlots
): { vi: string[]; en: string[] } {
  const vi: string[] = [];
  const en: string[] = [];

  if (missing.missingVariety) {
    vi.push("Bạn đang trồng giống nhãn nào (T1, Idor, Xuồng cơm vàng, Hương chi…)?");
    en.push("Which longan cultivar are you growing (T1, Idor, Xuong com vang, Huong chi…)?");
  }
  if (missing.missingPart) {
    vi.push("Dấu hiệu xuất hiện ở lá non, lá bánh tẻ, chồi ngọn hay chùm hoa?");
    en.push("Do signs appear on young leaves, mature leaves, shoot tips, or flower clusters?");
  }

  switch (branchId) {
    case "symptom_screening":
      vi.push("Các đọt xoăn chỉ tập trung một cành hay lan sang 2–3 cây kế bên?");
      en.push("Are curled shoots limited to one branch or spreading to 2–3 nearby trees?");
      break;
    case "pruning_hygiene":
      vi.push("Thời tiết hôm nay tại vườn khô ráo hay ẩm mưa trước khi cắt tỉa?");
      en.push("Is orchard weather dry or rainy today before you prune?");
      break;
    case "weather_planting":
      vi.push("Đất tại hố trồng có thoát nước tốt và bạn đã chọn cây giống sạch chổi rồng chưa?");
      en.push("Does the planting site drain well and are saplings certified broom-free?");
      break;
    case "vector_spread":
      vi.push("Cây nghi bệnh có từng được dùng để chiết cành hoặc lấy mắt ghép chưa?");
      en.push("Was the suspect tree ever used for air-layering or grafting scions?");
      break;
    case "variety_traits":
      vi.push("Bạn đang ưu tiên giống nhãn ngọt đậm, ráo giòn hay chống chịu chổi rồng tốt hơn?");
      en.push("Do you prioritize sweeter taste, crisp flesh, or higher witches' broom tolerance?");
      break;
    case "safety_guardrail":
      vi.push("Bạn có thể chụp cận cảnh đọt non và mặt dưới lá để cán bộ khuyến nông xem trực tiếp không?");
      en.push("Can you take close-ups of young shoots and leaf undersides for an extension officer?");
      break;
    case "clarification_qa":
      if (vi.length < 2) {
        vi.push("Lá có bị xoăn co ngắn thành chùm dày hay chỉ vàng mép thông thường?");
        en.push("Are leaves stunted into tight curled clusters or simply yellowing at the edges?");
      }
      break;
  }

  return {
    vi: vi.slice(0, 3),
    en: en.slice(0, 3),
  };
}

export function evaluateQueryAnswerQuality(params: {
  query: string;
  answer: string;
  language: "vi" | "en";
  existingRecords?: readonly Pick<LearnedKnowledgeRecord, "id" | "qVi" | "qEn">[];
}): SkillBranchEvaluation {
  const qClean = (params.query || "").trim();
  const aClean = (params.answer || "").trim();
  const qNorm = stripDiacritics(qClean).replace(/\s+/g, " ").trim();
  const aNorm = stripDiacritics(aClean).replace(/\s+/g, " ").trim();

  const missingSlots: MissingContextSlots = {
    missingVariety: !VARIETY_RE.test(qNorm),
    missingPart: !PART_RE.test(qNorm),
    missingWeatherOrStage: !WEATHER_RE.test(qNorm),
  };

  const qSafety = checkSafetyGuardrail(qClean, params.language);
  const aSafety = checkSafetyGuardrail(aClean, params.language);
  const answerHasDose = UNSAFE_DOSE_IN_ANSWER_RE.test(aNorm);

  const branchId = classifySkillBranch({
    queryNorm: qNorm,
    querySafetyTriggered: qSafety.triggered,
    missingVariety: missingSlots.missingVariety,
    missingPart: missingSlots.missingPart,
  });
  const meta = SKILL_BRANCH_META[branchId];
  const suggested = buildBetterQuestions(branchId, missingSlots);

  const issuesVi: string[] = [];
  const issuesEn: string[] = [];
  const styleNotes: string[] = [];

  // 1. Noise / chit-chat / too-short filter
  if (qClean.length < 8 || aClean.length < 12) {
    return {
      verdict: "skipped_noise",
      branchId,
      category: meta.category,
      score: 0,
      rubric: { total: 0, grounding: 0, conciseness: 0, specificity: 0, maxSimilarity: 0, styleNotes: ["too_short"] },
      missingSlots,
      suggestedQuestionsVi: suggested.vi,
      suggestedQuestionsEn: suggested.en,
      issuesVi: ["Câu hỏi hoặc câu trả lời quá ngắn."],
      issuesEn: ["Query or answer is too short."],
      matchedDuplicateId: null,
    };
  }

  if (detectConversationalIntent(qClean)) {
    return {
      verdict: "skipped_noise",
      branchId,
      category: meta.category,
      score: 0,
      rubric: { total: 0, grounding: 0, conciseness: 0, specificity: 0, maxSimilarity: 0, styleNotes: ["small_talk"] },
      missingSlots,
      suggestedQuestionsVi: suggested.vi,
      suggestedQuestionsEn: suggested.en,
      issuesVi: ["Bỏ qua câu chào hỏi hoặc xã giao."],
      issuesEn: ["Skipped greeting or casual small talk."],
      matchedDuplicateId: null,
    };
  }

  if (!qSafety.triggered && !DOMAIN_SIGNAL_RE.test(qNorm)) {
    return {
      verdict: "skipped_noise",
      branchId,
      category: meta.category,
      score: 0,
      rubric: { total: 0, grounding: 0, conciseness: 0, specificity: 0, maxSimilarity: 0, styleNotes: ["out_of_domain"] },
      missingSlots,
      suggestedQuestionsVi: suggested.vi,
      suggestedQuestionsEn: suggested.en,
      issuesVi: ["Ngoài phạm vi cây nhãn, không tạo nhánh kỹ năng."],
      issuesEn: ["Outside longan domain; skipped branching."],
      matchedDuplicateId: null,
    };
  }

  // 2. Safety hard gate on answer content
  if (answerHasDose || (aSafety.triggered && !/khong|never|do not|cannot/i.test(aNorm))) {
    return {
      verdict: "rejected_safety",
      branchId: "safety_guardrail",
      category: "guidance",
      score: 0,
      rubric: { total: 0, grounding: 0, conciseness: 0, specificity: 0, maxSimilarity: 0, styleNotes: ["unsafe_chemical_content"] },
      missingSlots,
      suggestedQuestionsVi: buildBetterQuestions("safety_guardrail", missingSlots).vi,
      suggestedQuestionsEn: buildBetterQuestions("safety_guardrail", missingSlots).en,
      issuesVi: ["Chặn lưu vì câu trả lời có dấu hiệu chứa liều lượng/hướng dẫn hóa chất."],
      issuesEn: ["Blocked because answer appears to contain chemical dosages or mixing advice."],
      matchedDuplicateId: null,
    };
  }

  // 3. Deduplication via Jaccard token similarity
  let maxSimilarity = 0;
  let matchedDuplicateId: string | null = null;
  for (const row of params.existingRecords ?? []) {
    const sim = Math.max(
      computeJaccardSimilarity(qClean, row.qVi || ""),
      computeJaccardSimilarity(qClean, row.qEn || "")
    );
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
      matchedDuplicateId = row.id;
    }
  }
  if (maxSimilarity >= DUPLICATE_JACCARD_THRESHOLD) {
    return {
      verdict: "skipped_duplicate",
      branchId,
      category: meta.category,
      score: 0,
      rubric: {
        total: 0,
        grounding: 0,
        conciseness: 0,
        specificity: 0,
        maxSimilarity: Number(maxSimilarity.toFixed(2)),
        styleNotes: ["duplicate_jaccard"],
      },
      missingSlots,
      suggestedQuestionsVi: suggested.vi,
      suggestedQuestionsEn: suggested.en,
      issuesVi: ["Trùng lặp với nhánh đã học trước đó."],
      issuesEn: ["Duplicate of an existing learned branch."],
      matchedDuplicateId,
    };
  }

  // 4. Grounding score (0..35)
  let grounding = 14;
  if (DOMAIN_SIGNAL_RE.test(aNorm)) grounding += 10;
  if (qSafety.triggered) {
    if (/\b(khong|never|do not|cannot)\b/i.test(aNorm) && EXTENSION_MENTION_RE.test(aNorm)) {
      grounding = 35;
    } else {
      grounding = Math.max(0, grounding - 8);
      issuesVi.push("Câu từ chối hóa chất nên nhắc rõ cán bộ khuyến nông.");
      issuesEn.push("Chemical refusal should explicitly refer to local extension staff.");
    }
  } else if (SYMPTOM_RE.test(qNorm) || PRUNING_RE.test(qNorm)) {
    if (EXTENSION_MENTION_RE.test(aNorm)) grounding += 11;
    else {
      grounding += 4;
      styleNotes.push("Nên nhắc liên hệ khuyến nông khi nghi bệnh.");
    }
  } else {
    grounding += 10;
  }
  grounding = Math.min(35, Math.max(0, grounding));

  // 5. Conciseness & tone score (0..30) — rewards crisp 1–3 sentences
  const sentCount = countSentences(aClean);
  let conciseness = sentCount <= 3 ? 28 : sentCount <= 5 ? 20 : 12;
  if (aClean.length <= 360) conciseness += 2;
  if (aClean.length > 700) {
    conciseness -= 8;
    issuesVi.push("Câu trả lời hơi dài, nên rút gọn còn 2–3 câu.");
    issuesEn.push("Answer is verbose; tighten to 2–3 concise sentences.");
  }
  if (VERBOSE_FILLER_RE.test(aClean)) {
    conciseness -= 12;
    issuesVi.push("Còn lời chào/giới thiệu tính năng dư thừa.");
    issuesEn.push("Contains redundant greeting or feature pitch.");
  }
  if (FORBIDDEN_TONE_RE.test(`${qClean} ${aClean}`)) {
    conciseness -= 14;
    issuesVi.push("Cần sửa cách xưng hô 'tôi – bạn' và chính tả 'khuyến nghị / khuyến nông'.");
    issuesEn.push("Fix Vietnamese wording to 'tôi – bạn' and 'khuyến nghị / khuyến nông'.");
  }
  conciseness = Math.min(30, Math.max(0, conciseness));

  // 6. Specificity score (0..35)
  let specificity = 10;
  if (!missingSlots.missingVariety) specificity += 10;
  if (!missingSlots.missingPart) specificity += 10;
  if (!missingSlots.missingWeatherOrStage) specificity += 5;
  if (missingSlots.missingVariety && branchId !== "safety_guardrail") {
    styleNotes.push("Thiếu giống nhãn -> gợi ý vấn đáp bổ sung.");
  }
  if (missingSlots.missingPart && branchId === "symptom_screening") {
    styleNotes.push("Thiếu vị trí trên cây -> gợi ý vấn đáp bổ sung.");
  }
  specificity = Math.min(35, Math.max(0, specificity));

  const total = Math.min(100, grounding + conciseness + specificity);
  const verdict: SkillBranchVerdict =
    FORBIDDEN_TONE_RE.test(aClean) || total < 68 ? "needs_review" : "approved";

  return {
    verdict,
    branchId,
    category: meta.category,
    score: total,
    rubric: {
      total,
      grounding,
      conciseness,
      specificity,
      maxSimilarity: Number(maxSimilarity.toFixed(2)),
      styleNotes,
    },
    missingSlots,
    suggestedQuestionsVi: suggested.vi,
    suggestedQuestionsEn: suggested.en,
    issuesVi,
    issuesEn,
    matchedDuplicateId: null,
  };
}

export function extractBranchIdFromRecord(
  record: Pick<LearnedKnowledgeRecord, "category" | "keywords">
): SkillBranchId {
  for (const kw of record.keywords || []) {
    if (kw.startsWith("branch:")) {
      const id = kw.slice("branch:".length) as SkillBranchId;
      if (id in SKILL_BRANCH_META) return id;
    }
  }
  switch (record.category) {
    case "variety":
      return "variety_traits";
    case "disease":
      return "symptom_screening";
    case "hygiene":
      return "pruning_hygiene";
    case "weather":
      return "weather_planting";
    case "vector":
      return "vector_spread";
    case "guidance":
      return "safety_guardrail";
    default:
      return "clarification_qa";
  }
}

export interface SkillBranchGroup {
  readonly meta: SkillBranchMeta;
  readonly records: LearnedKnowledgeRecord[];
  readonly approvedCount: number;
  readonly pendingCount: number;
  readonly avgScore: number;
  readonly sampleQuestionsVi: string[];
  readonly sampleQuestionsEn: string[];
}

export function groupLearnedEntriesByBranch(
  entries: readonly LearnedKnowledgeRecord[]
): SkillBranchGroup[] {
  const buckets = new Map<SkillBranchId, LearnedKnowledgeRecord[]>();
  for (const id of ALL_SKILL_BRANCH_IDS) {
    buckets.set(id, []);
  }
  for (const rec of entries) {
    const isBranchOrAuto =
      rec.keywords?.some((k) => k.startsWith("branch:") || k === "nhanh_ky_nang" || k === "tu_hoc") ||
      rec.seedOrigin === "gap" ||
      rec.source === "user_taught";
    if (!isBranchOrAuto) continue;
    const branchId = extractBranchIdFromRecord(rec);
    buckets.get(branchId)?.push(rec);
  }

  return ALL_SKILL_BRANCH_IDS.map((id) => {
    const records = buckets.get(id) ?? [];
    const approvedCount = records.filter((r) => r.status === "approved").length;
    const pendingCount = records.filter((r) => r.status === "pending").length;
    const scored = records.filter((r) => typeof r.rubricScore?.total === "number");
    const avgScore =
      scored.length > 0
        ? Math.round(
            scored.reduce((sum, r) => sum + (r.rubricScore?.total ?? 0), 0) /
              scored.length
          )
        : 0;
    const prompts = buildBetterQuestions(id, {
      missingVariety: id === "clarification_qa" || id === "symptom_screening",
      missingPart: id === "clarification_qa",
      missingWeatherOrStage: id === "weather_planting",
    });
    return {
      meta: SKILL_BRANCH_META[id],
      records,
      approvedCount,
      pendingCount,
      avgScore,
      sampleQuestionsVi: prompts.vi,
      sampleQuestionsEn: prompts.en,
    };
  });
}