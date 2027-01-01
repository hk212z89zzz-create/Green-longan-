import {
  DISEASE_INFO,
  STEM_CONDITIONS,
  STEM_PARTS,
  STEM_VARIETIES,
  parseStemFilename,
  type ActiveClassKey,
} from "./longan.ts";
import type { StemVarietyCode } from "./stem.ts";
import { stripDiacritics } from "./textUtils.ts";

export type ThreeStepKey = "variety" | "condition" | "position";
export type ThreeStepStageStatus = "matched" | "inferred" | "missing";
export type ThreeStepInputKind =
  | "stem_filename"
  | "stem_code"
  | "path_with_code"
  | "natural_text"
  | "empty";

export interface ThreeStepVarietyResult {
  readonly step: 1;
  readonly key: "variety";
  readonly status: ThreeStepStageStatus;
  readonly code: string | null;
  readonly stemCode: StemVarietyCode | null;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly matchedToken: string | null;
  readonly isStemOfficial: boolean;
}

export interface ThreeStepConditionResult {
  readonly step: 2;
  readonly key: "condition";
  readonly status: ThreeStepStageStatus;
  readonly code: string | null;
  readonly activeClass: ActiveClassKey | null;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly matchedToken: string | null;
  readonly isUncertain: boolean;
}

export interface ThreeStepPositionResult {
  readonly step: 3;
  readonly key: "position";
  readonly status: ThreeStepStageStatus;
  readonly code: "LA" | "CH" | "HO" | "TO" | null;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly subPositionVi: string | null;
  readonly subPositionEn: string | null;
  readonly matchedToken: string | null;
}

export interface ThreeStepParseResult {
  readonly rawInput: string;
  readonly inputKind: ThreeStepInputKind;
  readonly canonicalCode: string | null;
  readonly isExactThreeStepCode: boolean;
  readonly isComplete: boolean;
  readonly resolvedCount: 0 | 1 | 2 | 3;
  readonly confidence: number;
  readonly activeClass: ActiveClassKey | null;
  readonly variety: ThreeStepVarietyResult;
  readonly condition: ThreeStepConditionResult;
  readonly position: ThreeStepPositionResult;
  readonly steps: readonly [
    ThreeStepVarietyResult,
    ThreeStepConditionResult,
    ThreeStepPositionResult,
  ];
  readonly missingSteps: readonly ThreeStepKey[];
  readonly summaryVi: string;
  readonly summaryEn: string;
  readonly guidanceVi: string;
  readonly guidanceEn: string;
  readonly chatReplyVi: string;
  readonly chatReplyEn: string;
}

const OFFICIAL_VARIETY_CODES: readonly StemVarietyCode[] = [
  "HC",
  "DP",
  "CV",
  "MT",
  "SN",
  "T1",
];

const VARIETY_EN_LABELS: Record<StemVarietyCode, string> = {
  HC: "Huong chi longan",
  DP: "Duong phen longan",
  CV: "Cui van / cui co longan",
  MT: "Mien thiet longan",
  SN: "Sieu ngot longan",
  T1: "T1 longan",
};

const CONDITION_EN_LABELS: Record<string, string> = {
  K: "Healthy",
  CR: "Witches' broom",
  LOAI: "Not a longan leaf",
};

const PART_EN_LABELS: Record<"LA" | "CH" | "HO" | "TO", string> = {
  LA: "Leaf",
  CH: "Shoot / tip",
  HO: "Flower cluster",
  TO: "Whole tree",
};

function isOfficialVarietyCode(code: string): code is StemVarietyCode {
  return (OFFICIAL_VARIETY_CODES as readonly string[]).includes(code);
}

function isStemPartCode(code: string): code is "LA" | "CH" | "HO" | "TO" {
  return code === "LA" || code === "CH" || code === "HO" || code === "TO";
}

function makeVariety(
  code: StemVarietyCode,
  status: ThreeStepStageStatus,
  matchedToken: string
): ThreeStepVarietyResult {
  return {
    step: 1,
    key: "variety",
    status,
    code,
    stemCode: code,
    labelVi: STEM_VARIETIES[code] ?? code,
    labelEn: VARIETY_EN_LABELS[code] ?? code,
    matchedToken,
    isStemOfficial: true,
  };
}

function makeExtraVariety(
  code: string,
  labelVi: string,
  labelEn: string,
  matchedToken: string
): ThreeStepVarietyResult {
  return {
    step: 1,
    key: "variety",
    status: "inferred",
    code,
    stemCode: null,
    labelVi,
    labelEn,
    matchedToken,
    isStemOfficial: false,
  };
}

function missingVariety(): ThreeStepVarietyResult {
  return {
    step: 1,
    key: "variety",
    status: "missing",
    code: null,
    stemCode: null,
    labelVi: "Chưa rõ giống nhãn",
    labelEn: "Unknown variety",
    matchedToken: null,
    isStemOfficial: false,
  };
}

function makeCondition(
  code: "K" | "CR" | "LOAI",
  status: ThreeStepStageStatus,
  matchedToken: string,
  isUncertain = false
): ThreeStepConditionResult {
  const activeClass: ActiveClassKey =
    code === "CR"
      ? "choi_rong"
      : code === "K"
        ? "healthy"
        : "khong_phai_la_nhan";
  const labelVi =
    code === "LOAI"
      ? "Không phải lá nhãn"
      : STEM_CONDITIONS[code] ?? DISEASE_INFO[activeClass].name;
  return {
    step: 2,
    key: "condition",
    status,
    code,
    activeClass,
    labelVi,
    labelEn: CONDITION_EN_LABELS[code] ?? activeClass,
    matchedToken,
    isUncertain,
  };
}

function missingCondition(): ThreeStepConditionResult {
  return {
    step: 2,
    key: "condition",
    status: "missing",
    code: null,
    activeClass: null,
    labelVi: "Chưa rõ tình trạng",
    labelEn: "Unknown condition",
    matchedToken: null,
    isUncertain: false,
  };
}

function makePosition(
  code: "LA" | "CH" | "HO" | "TO",
  status: ThreeStepStageStatus,
  matchedToken: string,
  subPositionVi: string | null = null,
  subPositionEn: string | null = null
): ThreeStepPositionResult {
  return {
    step: 3,
    key: "position",
    status,
    code,
    labelVi: STEM_PARTS[code] ?? code,
    labelEn: PART_EN_LABELS[code] ?? code,
    subPositionVi,
    subPositionEn,
    matchedToken,
  };
}

function missingPosition(): ThreeStepPositionResult {
  return {
    step: 3,
    key: "position",
    status: "missing",
    code: null,
    labelVi: "Chưa rõ vị trí trên cây",
    labelEn: "Unknown tree position",
    subPositionVi: null,
    subPositionEn: null,
    matchedToken: null,
  };
}

// Strict or separated 3-step code triplet (e.g. T1_K_LA, HC-CR-CH, DP/K/HO, T1 K LA)
const STRUCTURED_TRIPLET_RE =
  /(?:^|[^A-Za-z0-9])(HC|DP|CV|MT|SN|T1)[_\-/\\](K|CR|LOAI)[_\-/\\](LA|CH|HO|TO)(?:$|[^A-Za-z0-9])/i;

const SPACE_TRIPLET_RE =
  /(?:^|[^A-Za-z0-9])(HC|DP|CV|MT|SN|T1)\s+(K|CR|LOAI)\s+(LA|CH|HO|TO)(?:$|[^A-Za-z0-9])/i;

const EXACT_TRIPLET_RE =
  /^\s*(HC|DP|CV|MT|SN|T1)[_\-/\s]+(K|CR|LOAI)[_\-/\s]+(LA|CH|HO|TO)(?:[_\-/\s]+(\d{1,6}))?(?:\.(?:jpg|jpeg|png|webp))?\s*$/i;

const UNCERTAINTY_RE =
  /\b(nghi|nghi ngo|co ve|khong chac|hinh nhu|nghi la|suspect|suspected|maybe|unclear|might be|looks like)\b/;

interface VarietyRule {
  re: RegExp;
  build: (token: string) => ThreeStepVarietyResult;
}

const NATURAL_VARIETY_RULES: readonly VarietyRule[] = [
  { re: /\b(huong\s*chi)\b/, build: (t) => makeVariety("HC", "inferred", t) },
  { re: /\b(duong\s*phen)\b/, build: (t) => makeVariety("DP", "inferred", t) },
  {
    re: /\b(cui\s*van|cui\s*co)\b/,
    build: (t) => makeVariety("CV", "inferred", t),
  },
  { re: /\b(mien\s*thiet)\b/, build: (t) => makeVariety("MT", "inferred", t) },
  { re: /\b(sieu\s*ngot)\b/, build: (t) => makeVariety("SN", "inferred", t) },
  {
    re: /\b(nhan\s*t1|t1)\b/,
    build: (t) => makeVariety("T1", "inferred", t),
  },
  {
    re: /\b(idor|edor|i\s*do|e\s*do)\b/,
    build: (t) => makeExtraVariety("ID", "Nhãn Idor (Edor)", "Idor (Edor) longan", t),
  },
  {
    re: /\b(xuong\s*com\s*vang|nhan\s*xuong)\b/,
    build: (t) =>
      makeExtraVariety("XC", "Nhãn Xuồng cơm vàng", "Xuong com vang longan", t),
  },
  {
    re: /\b(tieu\s*da\s*bo)\b/,
    build: (t) => makeExtraVariety("TD", "Nhãn Tiêu da bò", "Tieu da bo longan", t),
  },
  {
    re: /\b(tieu\s*hue)\b/,
    build: (t) => makeExtraVariety("TH", "Nhãn Tiêu Huế", "Tieu Hue longan", t),
  },
];

function matchNaturalVariety(
  raw: string,
  norm: string
): ThreeStepVarietyResult | null {
  for (const rule of NATURAL_VARIETY_RULES) {
    const m = rule.re.exec(norm);
    if (m?.[1]) return rule.build(m[1]);
  }
  // Uppercase exact 2-char official code in text (avoids Vietnamese words like "hc", "sn")
  const upperMatch = /(?:^|[^A-Za-z0-9])(HC|DP|CV|MT|SN|T1)(?:$|[^A-Za-z0-9])/.exec(
    raw
  );
  if (upperMatch?.[1] && isOfficialVarietyCode(upperMatch[1])) {
    return makeVariety(upperMatch[1], "matched", upperMatch[1]);
  }
  return null;
}

function matchNaturalCondition(
  raw: string,
  norm: string
): ThreeStepConditionResult | null {
  const isUncertain = UNCERTAINTY_RE.test(norm);

  // Reject / non-leaf checked first so phrases like "khong phai la nhan" don't match "healthy" or "la"
  const rejectRe =
    /\b(khong\s*phai\s*la\s*nhan|khong\s*phai\s*la|not\s*a?\s*longan\s*leaf|not\s*leaf|non[_\s-]?leaf|la\s*vai|cay\s*vai|chom\s*chom|lychee|rambutan|mat\s*nhan|bi\s*mo|blurry|khac|reject)\b/;
  const rejectMatch = rejectRe.exec(norm);
  if (rejectMatch?.[1]) {
    return makeCondition("LOAI", "inferred", rejectMatch[1], isUncertain);
  }

  // Witches' broom / CR
  const broomRe =
    /\b(choi\s*rong|witches['\s-]*broom|broom\s*disease|dau\s*lan|xoan\s*chum|moc\s*chum|la\s*non\s*xoan|chun\s*ngon|bien\s*dang\s*choi|benh\s*choi|choi_rong)\b/;
  const broomMatch = broomRe.exec(norm);
  if (broomMatch?.[1]) {
    return makeCondition("CR", "inferred", broomMatch[1], isUncertain);
  }
  const crCodeMatch = /(?:^|[^A-Za-z0-9])(CR)(?:$|[^A-Za-z0-9])/.exec(raw);
  if (crCodeMatch?.[1]) {
    return makeCondition("CR", "matched", "CR", isUncertain);
  }

  // Healthy / K
  const healthyRe =
    /\b(khoe\s*manh|khoe|binh\s*thuong|sach\s*benh|khong\s*benh|khong\s*bi\s*benh|healthy|normal|disease[_\s-]?free|xanh\s*tot|xanh\s*deu)\b/;
  const healthyMatch = healthyRe.exec(norm);
  if (healthyMatch?.[1]) {
    return makeCondition("K", "inferred", healthyMatch[1], isUncertain);
  }
  const kCodeMatch =
    /(?:^|[_\-/\\\s])(K)(?:$|[_\-/\\\s])/.exec(raw) ??
    /\b(?:tinh\s*trang|trang\s*thai|ma|condition)\s*[:=]?\s*(k)\b/i.exec(norm);
  if (kCodeMatch?.[1]) {
    return makeCondition("K", "matched", kCodeMatch[1].toUpperCase(), isUncertain);
  }

  return null;
}

function matchSubPosition(norm: string): {
  vi: string | null;
  en: string | null;
} {
  if (/\b(la\s*non|young\s*leaves?|young\s*leaf|new\s*leaves?|new\s*leaf)\b/.test(norm)) {
    return { vi: "Lá non", en: "Young leaf" };
  }
  if (/\b(la\s*banh\s*te|banh\s*te|mature\s*leaves?|mature\s*leaf|mid[\s-]*branch\s*leaves?|mid[\s-]*branch\s*leaf)\b/.test(norm)) {
    return { vi: "Lá bánh tẻ (giữa cành)", en: "Mature leaf (mid-branch)" };
  }
  if (/\b(la\s*gia|old\s*leaves?|old\s*leaf|older\s*leaves?|older\s*leaf)\b/.test(norm)) {
    return { vi: "Lá già", en: "Older leaf" };
  }
  if (/\b(mat\s*duoi|underside|lower\s*surface)\b/.test(norm)) {
    return { vi: "Mặt dưới lá", en: "Leaf underside" };
  }
  if (/\b(mat\s*tren|upper\s*surface)\b/.test(norm)) {
    return { vi: "Mặt trên lá", en: "Leaf upper surface" };
  }
  if (/\b(dau\s*ngon|ngon\s*cay|shoot\s*tip|tip)\b/.test(norm)) {
    return { vi: "Đầu ngọn / chồi đỉnh", en: "Shoot tip" };
  }
  if (/\b(dot\s*non|choi\s*non|young\s*shoot|new\s*flush|flush)\b/.test(norm)) {
    return { vi: "Đọt / chồi non", en: "Young shoot / flush" };
  }
  if (/\b(canh\s*duoi|lower\s*branch)\b/.test(norm)) {
    return { vi: "Cành dưới", en: "Lower branch" };
  }
  if (/\b(canh\s*tren|upper\s*branch)\b/.test(norm)) {
    return { vi: "Cành trên", en: "Upper branch" };
  }
  return { vi: null, en: null };
}

function matchNaturalPosition(
  raw: string,
  norm: string
): ThreeStepPositionResult | null {
  const sub = matchSubPosition(norm);

  // TO: Whole tree / canopy (check early so "toàn cây có lá xoăn" captures TO or specific leaf)
  const hasExplicitWholeTree =
    /\b(toan\s*cay|ca\s*cay|tan\s*cay|whole\s*tree|entire\s*tree|full\s*tree|canopy)\b/.exec(
      norm
    );
  const hasExplicitFlower =
    /\b(chum\s*hoa|hoa\s*nhan|bong\s*nhan|nu\s*hoa|o\s*hoa|tren\s*hoa|flower\s*cluster|panicle|blossom|flower|inflorescence)\b/.exec(
      norm
    );
  const hasExplicitShoot =
    /\b(choi\s*non|dot\s*non|ngon\s*cay|dau\s*ngon|dau\s*choi|o\s*choi|tren\s*choi|o\s*dot|tren\s*dot|nhanh\s*non|choi\b|dot\b|ngon\b|shoot|flush|twig\s*tip|branch\s*tip)\b/.exec(
      norm
    );
  const hasLeafInNorm =
    /\b(la\s*non|la\s*banh\s*te|la\s*gia|phien\s*la|mep\s*la|gan\s*la|mat\s*duoi\s*la|mat\s*tren\s*la|o\s*la|tren\s*la|la\s*nhan|young\s*leaf|young\s*leaves|mature\s*leaf|mature\s*leaves|leaves|leaf|blade)\b/.exec(
      norm
    );
  const hasAccentedLeaf = /(?:^|[\s,.;:()/_-])(lá)(?:$|[\s,.;:()/_-])/i.exec(raw);

  // Avoid confusing "chồi rồng" (disease name) with plant part CH when user didn't mention shoot location
  const normWithoutBroomName = norm
    .replace(/\b(benh\s*)?choi\s*rong\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const realShootMatch =
    /\b(choi\s*non|dot\s*non|ngon\s*cay|dau\s*ngon|dau\s*choi|o\s*choi|tren\s*choi|o\s*dot|tren\s*dot|nhanh\s*non|choi|dot|ngon|shoot|flush|tip)\b/.exec(
      normWithoutBroomName
    );

  // Priority: specific organ mentioned directly (flower / leaf / shoot / whole tree)
  if (hasExplicitFlower?.[1]) {
    return makePosition("HO", "inferred", hasExplicitFlower[1], sub.vi, sub.en);
  }
  if (hasLeafInNorm?.[1]) {
    return makePosition("LA", "inferred", hasLeafInNorm[1], sub.vi, sub.en);
  }
  if (hasAccentedLeaf?.[1] && !/không\s+phải\s+lá/i.test(raw)) {
    return makePosition("LA", "inferred", hasAccentedLeaf[1], sub.vi, sub.en);
  }
  if (realShootMatch?.[1] && hasExplicitShoot) {
    return makePosition("CH", "inferred", realShootMatch[1], sub.vi, sub.en);
  }
  if (hasExplicitWholeTree?.[1]) {
    return makePosition("TO", "inferred", hasExplicitWholeTree[1], sub.vi, sub.en);
  }

  // Fallback uppercase code tokens in text (avoids Vietnamese "to" = big, "la" = is)
  const upperPartMatch =
    /(?:^|[_\-/\\\s])(LA|CH|HO|TO)(?:$|[_\-/\\\s])/.exec(raw);
  if (upperPartMatch?.[1] && isStemPartCode(upperPartMatch[1])) {
    return makePosition(
      upperPartMatch[1],
      "matched",
      upperPartMatch[1],
      sub.vi,
      sub.en
    );
  }

  return null;
}

function buildMissingStepLabels(
  missing: readonly ThreeStepKey[],
  lang: "vi" | "en"
): string[] {
  return missing.map((key) => {
    if (key === "variety") return lang === "en" ? "Variety" : "Giống";
    if (key === "condition") return lang === "en" ? "Condition" : "Tình trạng";
    return lang === "en" ? "Tree position" : "Vị trí trên cây";
  });
}

function buildGuidance(
  variety: ThreeStepVarietyResult,
  condition: ThreeStepConditionResult,
  position: ThreeStepPositionResult,
  missing: readonly ThreeStepKey[]
): { vi: string; en: string } {
  if (missing.length > 0) {
    const missVi = buildMissingStepLabels(missing, "vi").join(", ");
    const missEn = buildMissingStepLabels(missing, "en").join(", ");
    const hintVi =
      missing[0] === "variety"
        ? "ví dụ: T1, Hương chi (HC), Đường phèn (DP)"
        : missing[0] === "condition"
          ? "ví dụ: khỏe mạnh (K) hoặc nghi chổi rồng (CR)"
          : "ví dụ: lá (LA), chồi/ngọn (CH), chùm hoa (HO) hoặc toàn cây (TO)";
    const hintEn =
      missing[0] === "variety"
        ? "e.g., T1, Huong chi (HC), Duong phen (DP)"
        : missing[0] === "condition"
          ? "e.g., healthy (K) or suspected witches' broom (CR)"
          : "e.g., leaf (LA), shoot/tip (CH), flower cluster (HO), or whole tree (TO)";
    return {
      vi: `Còn thiếu bước ${missVi}. Bạn bổ sung thêm (${hintVi}) để hoàn thiện đủ 3 bước nhé.`,
      en: `Missing step(s): ${missEn}. Please add them (${hintEn}) to complete all 3 steps.`,
    };
  }

  if (condition.activeClass === "choi_rong") {
    return {
      vi: "Khớp nhóm nghi bệnh chổi rồng (choi_rong). Cần đánh dấu cây và liên hệ cán bộ khuyến nông kiểm tra trực tiếp (không tự ý dùng thuốc hóa học).",
      en: "Mapped to suspected witches' broom (choi_rong). Mark the tree and contact local extension staff for direct inspection (no chemical self-treatment).",
    };
  }

  if (condition.activeClass === "khong_phai_la_nhan") {
    return {
      vi: "Mẫu thuộc nhóm loại trừ (khong_phai_la_nhan), giúp mô hình tránh nhận nhầm ảnh không phải lá nhãn.",
      en: "Mapped to reject class (khong_phai_la_nhan), teaching the model what is not a longan leaf.",
    };
  }

  const posNoteVi =
    position.code === "LA"
      ? "ảnh lá (LA) dùng huấn luyện phân loại lá"
      : `vị trí ${position.code} (${position.labelVi}) theo dõi bộ dữ liệu STEM`;
  const posNoteEn =
    position.code === "LA"
      ? "leaf photos (LA) train the classifier"
      : `${position.code} (${position.labelEn}) tracks STEM dataset progress`;
  const varNoteVi = variety.isStemOfficial
    ? `chuẩn giống ${variety.code}`
    : "giống mở rộng ngoài 6 mã STEM";
  const varNoteEn = variety.isStemOfficial
    ? `matches STEM code ${variety.code}`
    : "extended cultivar outside STEM codes";

  return {
    vi: `Đủ 3 bước và khớp nhóm khỏe mạnh (healthy): ${varNoteVi}, ${posNoteVi}.`,
    en: `All 3 steps matched the healthy class: ${varNoteEn}, ${posNoteEn}.`,
  };
}

function finalizeResult(params: {
  rawInput: string;
  inputKind: ThreeStepInputKind;
  isExactThreeStepCode: boolean;
  variety: ThreeStepVarietyResult;
  condition: ThreeStepConditionResult;
  position: ThreeStepPositionResult;
}): ThreeStepParseResult {
  const { rawInput, inputKind, isExactThreeStepCode, variety, condition, position } =
    params;

  const missingSteps: ThreeStepKey[] = [];
  if (variety.status === "missing") missingSteps.push("variety");
  if (condition.status === "missing") missingSteps.push("condition");
  if (position.status === "missing") missingSteps.push("position");

  const resolvedCount = (3 - missingSteps.length) as 0 | 1 | 2 | 3;
  const isComplete = resolvedCount === 3;

  const canonicalCode =
    resolvedCount === 0
      ? null
      : `${variety.code ?? "?"}_${condition.code ?? "?"}_${position.code ?? "?"}`;

  let confidence = 0;
  for (const step of [variety, condition, position]) {
    if (step.status === "matched") confidence += 0.33;
    else if (step.status === "inferred") confidence += 0.27;
  }
  if (isComplete && !condition.isUncertain) {
    confidence = Math.min(1, confidence + 0.01);
  }
  if (condition.isUncertain) {
    confidence = Math.max(0.25, confidence - 0.12);
  }
  confidence = Number(Math.min(1, Math.max(0, confidence)).toFixed(2));

  const posDetailVi = position.subPositionVi
    ? `${position.labelVi} (${position.subPositionVi})`
    : position.labelVi;
  const posDetailEn = position.subPositionEn
    ? `${position.labelEn} (${position.subPositionEn})`
    : position.labelEn;

  const condLabelVi =
    condition.status === "missing"
      ? condition.labelVi
      : condition.isUncertain
        ? `Nghi ${condition.labelVi.toLowerCase()}`
        : condition.labelVi;
  const condLabelEn =
    condition.status === "missing"
      ? condition.labelEn
      : condition.isUncertain
        ? `Suspected ${condition.labelEn.toLowerCase()}`
        : condition.labelEn;

  const summaryVi = `1. Giống: ${variety.labelVi}${variety.code ? ` (${variety.code})` : ""} · 2. Tình trạng: ${condLabelVi}${condition.code ? ` (${condition.code})` : ""} · 3. Vị trí: ${posDetailVi}${position.code ? ` (${position.code})` : ""}`;
  const summaryEn = `1. Variety: ${variety.labelEn}${variety.code ? ` (${variety.code})` : ""} · 2. Condition: ${condLabelEn}${condition.code ? ` (${condition.code})` : ""} · 3. Position: ${posDetailEn}${position.code ? ` (${position.code})` : ""}`;

  const guidance = buildGuidance(variety, condition, position, missingSteps);

  const headerVi = canonicalCode
    ? `Tôi đọc theo quy trình 3 bước cho "${canonicalCode}" như sau:`
    : "Tôi phân tích theo quy trình 3 bước như sau:";
  const headerEn = canonicalCode
    ? `Here is the 3-step reading for "${canonicalCode}":`
    : "Here is the 3-step reading:";

  const chatReplyVi = [
    headerVi,
    `Bước 1 (Giống): ${variety.labelVi}${variety.code ? ` — mã ${variety.code}` : ""}.`,
    `Bước 2 (Tình trạng): ${condLabelVi}${condition.activeClass ? ` — mã ${condition.code} → lớp ${condition.activeClass}` : ""}.`,
    `Bước 3 (Vị trí trên cây): ${posDetailVi}${position.code ? ` — mã ${position.code}` : ""}.`,
    guidance.vi,
  ].join("\n");

  const chatReplyEn = [
    headerEn,
    `Step 1 (Variety): ${variety.labelEn}${variety.code ? ` — code ${variety.code}` : ""}.`,
    `Step 2 (Condition): ${condLabelEn}${condition.activeClass ? ` — code ${condition.code} → class ${condition.activeClass}` : ""}.`,
    `Step 3 (Tree position): ${posDetailEn}${position.code ? ` — code ${position.code}` : ""}.`,
    guidance.en,
  ].join("\n");

  return {
    rawInput,
    inputKind,
    canonicalCode,
    isExactThreeStepCode,
    isComplete,
    resolvedCount,
    confidence,
    activeClass: condition.activeClass,
    variety,
    condition,
    position,
    steps: [variety, condition, position] as const,
    missingSteps,
    summaryVi,
    summaryEn,
    guidanceVi: guidance.vi,
    guidanceEn: guidance.en,
    chatReplyVi,
    chatReplyEn,
  };
}

/**
 * Deterministic 3-step understanding algorithm:
 *   Step 1: Giống (Variety)     -> HC, DP, CV, MT, SN, T1 (plus common non-STEM cultivars)
 *   Step 2: Tình trạng (Status) -> K (healthy), CR (choi_rong), LOAI (khong_phai_la_nhan)
 *   Step 3: Vị trí trên cây     -> LA (lá), CH (chồi/ngọn), HO (chùm hoa), TO (toàn cây)
 *
 * Works seamlessly on full STEM filenames (`T1_K_LA_0001.jpg`), shorthand codes/folders
 * (`T1_K_LA`, `HC-CR-CH`, `uploads/T1_K_LA/IMG_001.jpg`), and natural VI/EN text
 * with or without diacritics.
 */
export function parseThreeStepInput(rawInput: string): ThreeStepParseResult {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    return finalizeResult({
      rawInput: "",
      inputKind: "empty",
      isExactThreeStepCode: false,
      variety: missingVariety(),
      condition: missingCondition(),
      position: missingPosition(),
    });
  }

  // 1. Check strict 4-part STEM filename (Variety_Condition_Part_STT.ext)
  const stem = parseStemFilename(trimmed);
  if (
    stem.valid &&
    stem.varietyCode &&
    isOfficialVarietyCode(stem.varietyCode) &&
    stem.conditionCode &&
    (stem.conditionCode === "K" || stem.conditionCode === "CR") &&
    stem.partCode &&
    isStemPartCode(stem.partCode)
  ) {
    return finalizeResult({
      rawInput: trimmed,
      inputKind: "stem_filename",
      isExactThreeStepCode: true,
      variety: makeVariety(stem.varietyCode, "matched", stem.varietyCode),
      condition: makeCondition(stem.conditionCode, "matched", stem.conditionCode),
      position: makePosition(stem.partCode, "matched", stem.partCode),
    });
  }

  const norm = stripDiacritics(trimmed).replace(/\s+/g, " ").trim();
  const isPathLike = /[/\\]/.test(trimmed) || /\.(jpg|jpeg|png|webp)$/i.test(trimmed);

  // 2. Exact standalone 3-step code (e.g. "T1_K_LA", "HC-CR-CH", "DP K HO", "T1_K_LA.jpg")
  const exactMatch = EXACT_TRIPLET_RE.exec(trimmed);
  if (exactMatch?.[1] && exactMatch[2] && exactMatch[3]) {
    const vCode = exactMatch[1].toUpperCase();
    const cCode = exactMatch[2].toUpperCase();
    const pCode = exactMatch[3].toUpperCase();
    if (
      isOfficialVarietyCode(vCode) &&
      (cCode === "K" || cCode === "CR" || cCode === "LOAI") &&
      isStemPartCode(pCode)
    ) {
      return finalizeResult({
        rawInput: trimmed,
        inputKind: "stem_code",
        isExactThreeStepCode: true,
        variety: makeVariety(vCode, "matched", exactMatch[1]),
        condition: makeCondition(cCode, "matched", exactMatch[2]),
        position: makePosition(pCode, "matched", exactMatch[3]),
      });
    }
  }

  // 3. Embedded 3-step code inside path or sentence (e.g. "uploads/T1_K_LA/IMG_001.jpg", "mã T1_K_LA là gì")
  const embeddedMatch =
    STRUCTURED_TRIPLET_RE.exec(trimmed) ?? SPACE_TRIPLET_RE.exec(trimmed);
  if (embeddedMatch?.[1] && embeddedMatch[2] && embeddedMatch[3]) {
    const vCode = embeddedMatch[1].toUpperCase();
    const cCode = embeddedMatch[2].toUpperCase();
    const pCode = embeddedMatch[3].toUpperCase();
    if (
      isOfficialVarietyCode(vCode) &&
      (cCode === "K" || cCode === "CR" || cCode === "LOAI") &&
      isStemPartCode(pCode)
    ) {
      const sub = matchSubPosition(norm);
      return finalizeResult({
        rawInput: trimmed,
        inputKind: isPathLike ? "path_with_code" : "stem_code",
        isExactThreeStepCode: false,
        variety: makeVariety(vCode, "matched", embeddedMatch[1]),
        condition: makeCondition(
          cCode,
          "matched",
          embeddedMatch[2],
          UNCERTAINTY_RE.test(norm)
        ),
        position: makePosition(pCode, "matched", embeddedMatch[3], sub.vi, sub.en),
      });
    }
  }

  // 4. Natural Vietnamese / English text parsing in Step 1 -> Step 2 -> Step 3 order
  const variety = matchNaturalVariety(trimmed, norm) ?? missingVariety();
  const condition = matchNaturalCondition(trimmed, norm) ?? missingCondition();
  const position = matchNaturalPosition(trimmed, norm) ?? missingPosition();

  return finalizeResult({
    rawInput: trimmed,
    inputKind: isPathLike ? "path_with_code" : "natural_text",
    isExactThreeStepCode: false,
    variety,
    condition,
    position,
  });
}

export function formatThreeStepLine(
  result: ThreeStepParseResult,
  lang: "vi" | "en"
): string {
  return lang === "en" ? result.summaryEn : result.summaryVi;
}

/**
 * Decides whether a chat message should be answered directly by the 3-step parser
 * (without hijacking ordinary cultivar/weather/general questions).
 */
export function shouldAnswerAsThreeStepQuery(
  rawQuery: string,
  parsed: ThreeStepParseResult
): boolean {
  if (parsed.inputKind === "empty") return false;
  if (parsed.inputKind === "stem_filename" || parsed.inputKind === "stem_code") {
    return true;
  }

  const norm = stripDiacritics(rawQuery).replace(/\s+/g, " ").trim();
  const explicitlyAsksDecode =
    /\b(giai ma|doc ma|phan tich|quy trinh 3 buoc|3 buoc|giong[\s\-–]+tinh trang[\s\-–]+vi tri|decode|three[\s-]?step|3[\s-]?step|ten file|ten tep|ma nay la gi)\b/.test(
      norm
    );
  if (explicitlyAsksDecode && parsed.resolvedCount >= 1) return true;

  // All 3 steps present cleanly in a concise description/code
  if (parsed.isComplete && norm.length <= 160) {
    // Let explicit Yes/No orchard advice questions flow to the contextual Yes/No handler
    const isActionAdviceYesNo =
      /\b(co nen|nen khong|cat tia|cat bo|chiet canh|lau con|trong duoc khong|an ngon khong|should i|can i)\b/.test(
        norm
      );
    if (!isActionAdviceYesNo) return true;
  }

  return false;
}

export type ThreeStepConditionCode = "K" | "CR" | "LOAI";
export type ThreeStepPartCode = "LA" | "CH" | "HO" | "TO";

export function mapThreeStepConditionToClass(
  conditionCode: ThreeStepConditionCode
): ActiveClassKey {
  if (conditionCode === "CR") return "choi_rong";
  if (conditionCode === "K") return "healthy";
  return "khong_phai_la_nhan";
}

export function normalizeImageExtension(originalFileName: string): string {
  const lower = (originalFileName || "").trim().toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".webp")) return "webp";
  if (lower.endsWith(".jpeg")) return "jpeg";
  return "jpg";
}

export function formatThreeStepFilename(params: {
  varietyCode: StemVarietyCode;
  conditionCode: ThreeStepConditionCode;
  partCode: ThreeStepPartCode;
  stt: number;
  originalFileName?: string;
}): string {
  const safeStt = String(Math.max(1, Math.min(9999, Math.round(params.stt)))).padStart(
    4,
    "0"
  );
  const ext = normalizeImageExtension(params.originalFileName || "photo.jpg");
  return `${params.varietyCode}_${params.conditionCode}_${params.partCode}_${safeStt}.${ext}`;
}

export function buildThreeStepSaveNote(params: {
  varietyCode: StemVarietyCode;
  conditionCode: ThreeStepConditionCode;
  partCode: ThreeStepPartCode;
  leafAge?: "la_non" | "la_banh_te" | "khong_ap_dung" | "khong_ro";
  userNote?: string;
}): string {
  const ageSuffix =
    params.partCode === "LA" && params.leafAge === "la_non"
      ? " (Lá non)"
      : params.partCode === "LA" && params.leafAge === "la_banh_te"
        ? " (Lá bánh tẻ)"
        : "";
  const base = `3-bước: ${params.varietyCode} → ${params.conditionCode} → ${params.partCode}${ageSuffix}`;
  const cleanNote = (params.userNote || "").trim().slice(0, 180);
  return cleanNote ? `${base} · ${cleanNote}` : base;
}