/**
 * Unified Knowledge Core, Safety Guardrails & Value Schema for Nhãn Xanh v0.4.
 *
 * Single source of truth for:
 * - Structured bilingual (VI | EN) knowledge entries & provenance tiers
 * - Strict chemical-dosage & self-prescription safety guardrail (runs BEFORE lookup)
 * - Synonym normalization table for Vietnamese (with/without diacritics) & English
 * - Interactive symptom-checklist screening guide when no TF.js vision model is loaded
 *
 * Safety: Strictly zero chemical dosage prescriptions. Always recommends
 * consulting local agricultural extension staff (khuyến nông).
 * Voice: Warm plain Vietnamese "tôi – bạn"; always "khuyến" / "khuyến nghị" / "khuyến nông".
 */

import {
  DEFAULT_CONF_THRESHOLD,
  DISEASE_INFO,
  FOLLOWUP_QUESTIONS,
  type ActiveClassKey,
  type FollowUpQuestionId,
} from "./longan.ts";
import {
  REFERENCE_DOCS,
  type ReferenceCategory,
  type ReferenceDoc,
} from "./references.ts";
import { stripDiacritics } from "./textUtils.ts";

export type KnowledgeSourceTier =
  | "verified_doc"
  | "safety_rule"
  | "symptom_guide"
  | "faq_base"
  | "faq_matrix";

export type KnowledgeCategory =
  | ReferenceCategory
  | "photo"
  | "variety"
  | "app_help";

export type KnowledgeActionType =
  | "monitor"
  | "retake_photo"
  | "mark_and_prune"
  | "consult_extension"
  | "follow_up_questions";

export interface KnowledgeValueTags {
  readonly riskFactors: readonly ("dry_heat" | "wet_humidity" | "grafting" | "blurry_photo")[];
  readonly actionType: KnowledgeActionType;
  readonly requiresExtensionEscalation: boolean;
  readonly priorityWeight: number;
}

export interface UnifiedKnowledgeEntry {
  readonly id: string;
  readonly sourceTier: KnowledgeSourceTier;
  readonly category: KnowledgeCategory;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly orgVi: string;
  readonly orgEn: string;
  readonly year: number;
  readonly referenceLabel: string;
  readonly summaryVi: string;
  readonly summaryEn: string;
  readonly excerptVi: string;
  readonly excerptEn: string;
  readonly keywords: readonly string[];
  readonly valueTags: KnowledgeValueTags;
}

export interface SafetyGuardrailResult {
  readonly triggered: boolean;
  readonly reason:
    | "none"
    | "chemical_dosage"
    | "pesticide_mixing"
    | "chemical_brand"
    | "unsafe_self_treatment";
  readonly titleVi: string;
  readonly titleEn: string;
  readonly replyVi: string;
  readonly replyEn: string;
  readonly matchedTerms: readonly string[];
}

const DOC_VALUE_TAGS: Record<ReferenceCategory, KnowledgeValueTags> = {
  disease: {
    riskFactors: ["dry_heat"],
    actionType: "consult_extension",
    requiresExtensionEscalation: true,
    priorityWeight: 10,
  },
  vector: {
    riskFactors: ["dry_heat", "grafting"],
    actionType: "monitor",
    requiresExtensionEscalation: true,
    priorityWeight: 9,
  },
  hygiene: {
    riskFactors: ["grafting"],
    actionType: "mark_and_prune",
    requiresExtensionEscalation: true,
    priorityWeight: 9,
  },
  weather: {
    riskFactors: ["dry_heat", "wet_humidity"],
    actionType: "monitor",
    requiresExtensionEscalation: false,
    priorityWeight: 8,
  },
  identification: {
    riskFactors: ["blurry_photo"],
    actionType: "retake_photo",
    requiresExtensionEscalation: false,
    priorityWeight: 8,
  },
  guidance: {
    riskFactors: [],
    actionType: "consult_extension",
    requiresExtensionEscalation: true,
    priorityWeight: 10,
  },
};

export const CORE_KNOWLEDGE_ENTRIES: readonly UnifiedKnowledgeEntry[] =
  REFERENCE_DOCS.map((doc: ReferenceDoc) => ({
    id: doc.id,
    sourceTier: "verified_doc" as const,
    category: doc.category,
    titleVi: doc.titleVi,
    titleEn: doc.titleEn,
    orgVi: doc.sourceOrgVi,
    orgEn: doc.sourceOrgEn,
    year: doc.year,
    referenceLabel: doc.referenceLabel,
    summaryVi: doc.summaryVi,
    summaryEn: doc.summaryEn,
    excerptVi: doc.excerptVi,
    excerptEn: doc.excerptEn,
    keywords: doc.keywords,
    valueTags: DOC_VALUE_TAGS[doc.category],
  }));

export const KNOWLEDGE_CATEGORY_META: ReadonlyArray<{
  id: "all" | KnowledgeCategory;
  labelVi: string;
  labelEn: string;
}> = [
  { id: "all", labelVi: "Tất cả", labelEn: "All" },
  { id: "disease", labelVi: "Nhận diện bệnh", labelEn: "Disease signs" },
  { id: "vector", labelVi: "Nhện & lây lan", labelEn: "Mites & spread" },
  { id: "hygiene", labelVi: "Vệ sinh & cắt tỉa", labelEn: "Sanitation" },
  { id: "weather", labelVi: "Thời tiết & mùa vụ", labelEn: "Weather" },
  { id: "identification", labelVi: "Phân biệt lá nhãn", labelEn: "Leaf ID" },
  { id: "guidance", labelVi: "An toàn khuyến nông", labelEn: "Safety" },
];

/**
 * Bilingual synonym expansion groups so the local inverted index links
 * everyday farmer wording (including no-diacritics typing) to canonical terms.
 */
export const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["choi rong", "dau lan", "chun ngon", "witches broom", "broom", "cr"],
  ["nhen", "long nhung", "eriophyes", "mite", "acari"],
  ["xoan", "chum", "bien dang", "nho", "curled", "bunched", "stunted"],
  ["cat", "tia", "tieu huy", "ve sinh", "prune", "trim", "sanitation", "hygiene"],
  ["chiet", "ghep", "mat ghep", "cay giong", "graft", "scion", "sapling", "layering"],
  ["mua", "nang", "nong", "kho", "do am", "thoi tiet", "weather", "rain", "humidity", "heat", "drought"],
  ["thuoc", "lieu", "pha", "phun", "hoa hoc", "bvtv", "chemical", "dose", "dosage", "spray", "pesticide"],
  ["chup", "anh", "mo", "toi", "nguoc sang", "camera", "photo", "blur", "backlit"],
  ["khuyen nong", "can bo", "chuyen gia", "tram bvtv", "extension", "officer", "specialist"],
  ["vai", "chom chom", "xoai", "lychee", "rambutan", "mango", "lookalike"],
  ["xuong com vang", "ido", "e do", "tieu da bo", "huong chi", "duong phen", "mien thiet"],
];

export const SAFETY_STOP_RULES = {
  dosagePatterns: [
    /\blieu\s*(luong|dung|pha|phun|thuoc)?\b/,
    /\b(bao nhieu|may)\s*(ml|cc|gram|gr|g|lit|nap|muong|goi)\b/,
    /\bpha\s*(thuoc|hoa chat|ty le|nong do|nuoc|binh)\b/,
    /\bpha\s+\d+/,
    /\b\d+\s*(ml|cc|gram|gr|g|l|lit)\s*(thuoc|hoa chat)?\s*(\/|cho|moi)\s*\d*\s*(lit|binh|ha)\b/,
    /\bty\s*le\s*pha\b/,
    /\bnong\s*do\s*(thuoc|phun|hoa chat)\b/,
    /\bcong\s*thuc\s*(pha|phun|thuoc)\b/,
    /\b(dosage|dose|how much.*spray|mix ratio|dilution|ml per|g per|cc per)\b/,
  ],
  mixingPatterns: [
    /\b(tron|phoi|cong)\s*(thuoc|hoat chat|hoa chat|loai thuoc)\b/,
    /\b(mix|combine|tank mix)\s*(pesticide|chemical|miticide|insecticide|fungicide|spray)\b/,
  ],
  brandOrActivePatterns: [
    /\b(thuoc\s*(tru sau|tru benh|diet nhen|hoa hoc|bvtv|bao ve thuc vat|dac tri|manh))\b/,
    /\b(ten thuoc|mua thuoc|dung thuoc|xit thuoc|phun thuoc gi|loai thuoc nao|goi y thuoc)\b/,
    /\b(abamectin|emamectin|propargite|fenpyroximate|pyridaben|spiromesifen|spirodiclofen|chlorpyrifos|fipronil|imidacloprid|paraquat|glyphosate|mancozeb|carbendazim|diflubenzuron|sulfur\s*spray|miticide|acaricide|pesticide|insecticide|fungicide)\b/,
    /\b(which chemical|what pesticide|recommend.*spray|best.*chemical|chemical name|active ingredient)\b/,
  ],
  selfTreatmentPatterns: [
    /\b(tu\s*phun|tang\s*lieu|phun\s*gap\s*doi|tu\s*y\s*xu\s*ly\s*hoa\s*hoc|uong|tiep\s*xuc\s*thuoc)\b/,
    /\b(double dose|increase dose|self.?treat with chemical)\b/,
  ],
} as const;

export const ACTIVE_SAFETY_RULE_COUNT =
  SAFETY_STOP_RULES.dosagePatterns.length +
  SAFETY_STOP_RULES.mixingPatterns.length +
  SAFETY_STOP_RULES.brandOrActivePatterns.length +
  SAFETY_STOP_RULES.selfTreatmentPatterns.length;

function collectMatches(
  norm: string,
  patterns: readonly RegExp[]
): string[] {
  const hits: string[] = [];
  for (const re of patterns) {
    const m = re.exec(norm);
    if (m?.[0]) hits.push(m[0]);
  }
  return hits;
}

/**
 * Hard safety guardrail executed BEFORE any retrieval or synthesis.
 * Never returns chemical dosages, mixing instructions, or pesticide recommendations.
 */
export function checkSafetyGuardrail(
  rawQuery: string,
  lang: "vi" | "en" = "vi"
): SafetyGuardrailResult {
  const norm = stripDiacritics(rawQuery || "").replace(/\s+/g, " ").trim();
  const baseSafe: SafetyGuardrailResult = {
    triggered: false,
    reason: "none",
    titleVi: "",
    titleEn: "",
    replyVi: "",
    replyEn: "",
    matchedTerms: [],
  };
  if (!norm) return baseSafe;

  const doseHits = collectMatches(norm, SAFETY_STOP_RULES.dosagePatterns);
  const mixHits = collectMatches(norm, SAFETY_STOP_RULES.mixingPatterns);
  const brandHits = collectMatches(norm, SAFETY_STOP_RULES.brandOrActivePatterns);
  const selfHits = collectMatches(norm, SAFETY_STOP_RULES.selfTreatmentPatterns);

  const reason: SafetyGuardrailResult["reason"] =
    doseHits.length > 0
      ? "chemical_dosage"
      : mixHits.length > 0
        ? "pesticide_mixing"
        : selfHits.length > 0
          ? "unsafe_self_treatment"
          : brandHits.length > 0
            ? "chemical_brand"
            : "none";

  if (reason === "none") return baseSafe;

  const matchedTerms = [...doseHits, ...mixHits, ...brandHits, ...selfHits].slice(0, 5);
  const titleVi = "Giới hạn an toàn: không kê liều thuốc hóa học";
  const titleEn = "Safety limit: no chemical dosages or pesticide prescriptions";

  const replyVi =
    "Tôi không cung cấp tên thuốc hay liều lượng hóa chất nhằm đảm bảo an toàn. Bạn nên đánh dấu cây nghi bệnh và liên hệ cán bộ khuyến nông địa phương để được hướng dẫn xử lý trực tiếp.";

  const replyEn =
    "I do not provide chemical pesticide names or dosages for safety reasons. Please mark suspected trees and contact your local agricultural extension officer for direct guidance.";

  // Touch lang so signature stays honest and callers can pick localized copy directly.
  void lang;
  return {
    triggered: true,
    reason,
    titleVi,
    titleEn,
    replyVi,
    replyEn,
    matchedTerms,
  };
}

export interface BilingualFollowUpQuestion {
  readonly id: FollowUpQuestionId;
  readonly promptVi: string;
  readonly promptEn: string;
  readonly hintVi: string;
  readonly hintEn: string;
}

export const BILINGUAL_FOLLOWUP_QUESTIONS: readonly BilingualFollowUpQuestion[] = [
  {
    id: "la_non_chum",
    promptVi: FOLLOWUP_QUESTIONS[0]!.prompt,
    promptEn: "Are the young leaves small, curled, and tightly bunched like a broom?",
    hintVi: FOLLOWUP_QUESTIONS[0]!.hint,
    hintEn: "This is the clearest visual sign of witches' broom.",
  },
  {
    id: "choi_bien_dang",
    promptVi: FOLLOWUP_QUESTIONS[1]!.prompt,
    promptEn: "Are shoot tips shortened or growing in abnormal tight clusters?",
    hintVi: FOLLOWUP_QUESTIONS[1]!.hint,
    hintEn: "Check neighboring shoots right beside the leaf you photographed.",
  },
  {
    id: "trieu_chung_khac",
    promptVi: FOLLOWUP_QUESTIONS[2]!.prompt,
    promptEn: "Do you see other signs like brown spots, white mildew, or scorched edges?",
    hintVi: FOLLOWUP_QUESTIONS[2]!.hint,
    hintEn: "Other symptoms should be inspected directly by an extension officer.",
  },
  {
    id: "da_kiem_tra",
    promptVi: FOLLOWUP_QUESTIONS[3]!.prompt,
    promptEn: "Has a local agricultural extension officer checked this tree in person?",
    hintVi: FOLLOWUP_QUESTIONS[3]!.hint,
    hintEn: "Confirm in person before pruning or treating the orchard.",
  },
];

export const CLASS_INFO_EN: Record<
  ActiveClassKey,
  { name: string; advice: string; symptoms: readonly string[] }
> = {
  choi_rong: {
    name: "Suspected witches' broom",
    advice:
      "Signs suggest suspected witches' broom. Mark the tree and consult a local agricultural extension officer before pruning or handling.",
    symptoms: [
      "Young leaves are small, narrow, wrinkled, and curled.",
      "New shoots and leaves cluster densely like a broom.",
      "Leaf color is often pale yellow-green with stunted growth.",
    ],
  },
  healthy: {
    name: "Healthy longan leaf",
    advice:
      "The leaf appears healthy. Keep normal orchard care and monitor upcoming young flushes.",
    symptoms: [
      "Even green leaf blades with clear veins and natural shape.",
      "No tight curling or abnormal shoot clustering.",
    ],
  },
  khong_phai_la_nhan: {
    name: "Not a longan leaf",
    advice:
      "The photo is unclear or does not show a longan leaf. Please retake a closer photo of a single longan leaf in good daylight.",
    symptoms: [
      "Shows fruit, hands, soil, other plants, or objects.",
      "Too blurry or distant to inspect leaf veins and young shoots.",
    ],
  },
};

export function getNeutralInteractiveScanBaseline(lang: "vi" | "en") {
  const isEn = lang === "en";
  return {
    label: "choi_rong" as ActiveClassKey,
    name: isEn
      ? "Symptom check needed (no local vision model loaded)"
      : "Cần đối chiếu triệu chứng (chưa nạp mô hình ảnh cục bộ)",
    confidence: 0.34,
    status: "uncertain" as const,
    threshold: DEFAULT_CONF_THRESHOLD,
    probs: {
      choi_rong: 0.34,
      healthy: 0.33,
      khong_phai_la_nhan: 0.33,
    },
    message: isEn
      ? "The app now runs on one local AI with zero cloud keys. No local TensorFlow.js image model is loaded on this device yet, so please answer the 4 quick symptom questions below to screen immediately."
      : "Nhãn Xanh hiện chạy bằng một AI cục bộ duy nhất (không dùng khóa AI đám mây). Thiết bị chưa nạp mô hình ảnh TensorFlow.js cục bộ, nên bạn trả lời nhanh 4 câu hỏi triệu chứng bên dưới để sàng lọc ngay nhé.",
    observations: isEn
      ? [
          "Cloud AI was removed to keep screening zero-cost, private, and offline-ready.",
          "Answer the 4 quick symptom checks below to update your screening estimate immediately.",
          "Developers can load or train a local MobileNetV2/CNN model in Dev Mode → Training Hub.",
        ]
      : [
          "Tôi đã bỏ hoàn toàn AI đám mây để chạy 0 đồng, riêng tư và ổn định khi mất mạng.",
          "Bạn trả lời 4 câu hỏi triệu chứng bên dưới để AI cục bộ cập nhật mức độ nghi ngờ ngay lập tức.",
          "Trong Chế độ dev → Trung tâm huấn luyện, bạn có thể nạp hoặc tự train mô hình ảnh cục bộ khi cần.",
        ],
    top3: [
      {
        label: "choi_rong",
        name: isEn ? CLASS_INFO_EN.choi_rong.name : DISEASE_INFO.choi_rong.name,
        probability: 0.34,
      },
      {
        label: "healthy",
        name: isEn ? CLASS_INFO_EN.healthy.name : DISEASE_INFO.healthy.name,
        probability: 0.33,
      },
      {
        label: "khong_phai_la_nhan",
        name: isEn
          ? CLASS_INFO_EN.khong_phai_la_nhan.name
          : DISEASE_INFO.khong_phai_la_nhan.name,
        probability: 0.33,
      },
    ],
  };
}