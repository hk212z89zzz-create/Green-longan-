/**
 * Shared Bilingual Conversation Context & Yes/No Evaluator (Nhãn Xanh v0.4.1).
 *
 * Provides ONE consistent context-understanding layer across BOTH:
 * - Auto mode (server-side Gemini + Google Search prompt grounding)
 * - Local mode & offline fallback (deterministic 1M matrix + local synthesis)
 *
 * Safety: Strictly zero chemical dosages or unverified pesticide advice.
 * Voice: Warm plain Vietnamese "tôi – bạn"; always "khuyến nghị / khuyến nông".
 */

import { formatPercent, type ScanResult } from "./longan.ts";
import {
  MILLION_PARTS,
  MILLION_SEASONS,
  MILLION_SYMPTOMS,
  MILLION_VARIETIES,
  extractContextFromHistory,
  type MillionHistoryContext,
} from "./millionQa.ts";
import type { RegionWeatherSnapshot } from "./references.ts";
import { stripDiacritics } from "./textUtils.ts";

export interface ContextTurnInput {
  readonly role: "user" | "assistant";
  readonly text: string;
}

export type YesNoKind =
  | "none"
  | "prune_whole_tree"
  | "graft_suspect"
  | "sanitize_tools"
  | "spread_risk"
  | "yellow_leaf_not_broom"
  | "planting_weather"
  | "prune_now"
  | "cultivar_taste"
  | "cultivar_broom_risk"
  | "scan_is_broom"
  | "general_yes_no";

export type YesNoVerdict = "yes" | "no" | "uncertain";

export interface ConversationContextSnapshot {
  readonly isYesNoQuestion: boolean;
  readonly yesNoKind: YesNoKind;
  readonly isFollowUp: boolean;
  readonly activeVarietyId: string | null;
  readonly activeVarietyLabelVi: string;
  readonly activeVarietyLabelEn: string;
  readonly activePartLabelVi: string;
  readonly activePartLabelEn: string;
  readonly activeSymptomLabelVi: string;
  readonly activeSymptomLabelEn: string;
  readonly activeSeasonLabelVi: string;
  readonly activeSeasonLabelEn: string;
  readonly historyCtx: MillionHistoryContext;
  readonly scanSummaryVi: string;
  readonly scanSummaryEn: string;
  readonly weatherSummaryVi: string;
  readonly weatherSummaryEn: string;
  readonly resolvedNoteVi: string;
  readonly resolvedNoteEn: string;
  readonly carriedFactors: number;
}

export interface YesNoDecision {
  readonly verdict: YesNoVerdict;
  readonly kind: YesNoKind;
  readonly answerVi: string;
  readonly answerEn: string;
  readonly docIds: string[];
}

interface ExtraCultivarInfo {
  readonly id: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly shortVi: string;
  readonly shortEn: string;
  readonly patterns: readonly RegExp[];
  readonly tasteVi: string;
  readonly tasteEn: string;
  readonly broomRisk: "lower" | "higher" | "moderate";
}

const CULTIVAR_PROFILES: readonly ExtraCultivarInfo[] = [
  {
    id: "T1",
    labelVi: "Nhãn T1",
    labelEn: "T1 longan",
    shortVi: "Nhãn T1",
    shortEn: "T1",
    patterns: [/\bnhan\s*t1\b/, /\bt1\b/],
    tasteVi:
      "Nhãn T1 (phổ biến ở Đồng Tháp và ĐBSCL) có cơm khá dày, ráo nước, giòn ngọt đậm và hạt nhỏ đến trung bình nên rất được thị trường ưa chuộng.",
    tasteEn:
      "T1 longan (widely grown in Dong Thap and the Mekong Delta) has firm, crisp, non-watery sweet flesh and relatively small-to-medium seeds.",
    broomRisk: "moderate",
  },
  {
    id: "ID",
    labelVi: "Nhãn Idor (Edor)",
    labelEn: "Idor (Edor) longan",
    shortVi: "Idor",
    shortEn: "Idor",
    patterns: [/\b(idor|e\s*do|ido|edo)\b/],
    tasteVi:
      "Nhãn Idor có cùi dày, ráo giòn, vị ngọt thanh, ít bị sượng nước và hạt nhỏ gọn nên ăn rất ngon.",
    tasteEn:
      "Idor (Edor) longan offers thick, crisp, juicy-balanced flesh with clean sweetness and compact seeds.",
    broomRisk: "lower",
  },
  {
    id: "XCV",
    labelVi: "Nhãn Xuồng cơm vàng",
    labelEn: "Xuong com vang longan",
    shortVi: "Xuồng cơm vàng",
    shortEn: "Xuong com vang",
    patterns: [/\bxuong\s*com\s*vang\b/, /\bnhan\s*xuong\b/],
    tasteVi:
      "Nhãn Xuồng cơm vàng nổi bật với trái to, cùi dày màu vàng ngà, ăn giòn ngọt và thơm rất đặc trưng.",
    tasteEn:
      "Xuong com vang stands out for large fruit, thick ivory-yellow flesh, crisp texture, and distinct aroma.",
    broomRisk: "higher",
  },
  {
    id: "TDB",
    labelVi: "Nhãn Tiêu da bò",
    labelEn: "Tieu da bo longan",
    shortVi: "Tiêu da bò",
    shortEn: "Tieu da bo",
    patterns: [/\btieu\s*da\s*bo\b/],
    tasteVi:
      "Nhãn Tiêu da bò có vị ngọt đậm, nước nhiều và mùi thơm truyền thống rất dễ ăn.",
    tasteEn:
      "Tieu da bo is prized for rich sweetness, juiciness, and classic longan aroma.",
    broomRisk: "higher",
  },
  {
    id: "HC",
    labelVi: "Nhãn Hương chi",
    labelEn: "Huong chi longan",
    shortVi: "Hương chi",
    shortEn: "Huong chi",
    patterns: [/\bhuong\s*chi\b/],
    tasteVi:
      "Nhãn Hương chi có cơm trắng giòn, ngọt thanh và hương thơm dịu, hợp cả ăn tươi lẫn làm long nhãn.",
    tasteEn:
      "Huong chi has crisp white flesh, mild sweetness, and pleasant fragrance suitable for fresh eating and drying.",
    broomRisk: "moderate",
  },
  {
    id: "DP",
    labelVi: "Nhãn Đường phèn",
    labelEn: "Duong phen longan",
    shortVi: "Đường phèn",
    shortEn: "Duong phen",
    patterns: [/\bduong\s*phen\b/],
    tasteVi:
      "Nhãn Đường phèn nổi tiếng với vị ngọt sắc thanh kiểu đường phèn, cùi ráo và thơm đậm.",
    tasteEn:
      "Duong phen is well known for refined rock-sugar sweetness, firm flesh, and strong aroma.",
    broomRisk: "moderate",
  },
  {
    id: "HY",
    labelVi: "Nhãn lồng Hưng Yên",
    labelEn: "Hung Yen cage longan",
    shortVi: "Nhãn lồng Hưng Yên",
    shortEn: "Hung Yen",
    patterns: [/\bhung\s*yen\b/, /\bnhan\s*long\b/],
    tasteVi:
      "Nhãn lồng Hưng Yên có quả tròn đều, cùi dày giòn, ráo nước và vị ngọt thơm đặc sản miền Bắc.",
    tasteEn:
      "Hung Yen cage longan has thick, crisp, dry-textured flesh and prized sweet fragrance.",
    broomRisk: "moderate",
  },
];

function detectExplicitVariety(normText: string): ExtraCultivarInfo | null {
  for (const prof of CULTIVAR_PROFILES) {
    if (prof.patterns.some((re) => re.test(normText))) {
      return prof;
    }
  }
  return null;
}

export function detectYesNoQuestion(rawQuery: string): boolean {
  const norm = stripDiacritics(rawQuery || "").replace(/\s+/g, " ").trim();
  if (!norm) return false;

  // Explicit binary / trailing Vietnamese Yes-No forms take priority
  if (
    /\b(duoc khong|phai khong|dung khong|ngon khong|ngot khong|tot khong|on khong|chac chan khong|chac khong|ngay khong|nua khong|hay khong|co hoac khong|sao khong|yes or no|or not)\b/.test(
      norm
    ) ||
    /\bco\b.{1,55}\b(khong|ko|chua)\s*\??$/.test(norm) ||
    /\b(khong|chua)\s*\?+$/.test(norm)
  ) {
    return true;
  }

  // Reject WH-questions that happen to contain helper verbs ("Co the nhan biet bang cach nao?", "How can I...")
  const hasViWh =
    /\b(cach nao|the nao|ra sao|la gi|khi nao|o dau|bao nhieu|tai sao|vi sao|lam sao|nhu the nao|may\s+(loai|cach|ngay|thang|lan))\b/.test(
      norm
    ) || /\b(nao|dau|gi|ai)\s*\?*$/.test(norm);
  if (hasViWh) {
    return false;
  }

  if (
    /\b(co nen|co phai|co the|co can|co de|co bi|co lay|co lan|co an|co ngot|co ngon|co hop|co phu hop|co duoc|co khang)\b/.test(
      norm
    )
  ) {
    return true;
  }

  if (/^(what|how|why|when|where|which|who)\b/.test(norm)) {
    return false;
  }
  if (
    /^(is|are|was|were|do|does|did|can|could|should|will|would|may|might|have|has)\b/.test(
      norm
    )
  ) {
    return true;
  }
  return false;
}

export function analyzeConversationContext(params: {
  query: string;
  chatHistory?: readonly ContextTurnInput[];
  weather?: RegionWeatherSnapshot | null;
  lastScan?: ScanResult | null;
}): ConversationContextSnapshot {
  const { query, chatHistory = [], weather = null, lastScan = null } = params;
  const curNorm = stripDiacritics(query || "").replace(/\s+/g, " ").trim();
  const isYesNoQuestion = detectYesNoQuestion(query);

  const historyTexts = chatHistory
    .filter((m) => m.text && m.text.trim().length > 0)
    .slice(-12)
    .map((m) => (m.role === "user" ? `${m.text} ${m.text}` : m.text));
  if (lastScan) {
    const scanDetails = [
      lastScan.name,
      ...(lastScan.observations ?? []),
      lastScan.followUpSummary?.actionSummary ?? "",
    ]
      .filter(Boolean)
      .join(" ");
    if (scanDetails) historyTexts.push(scanDetails);
  }

  const historyCtx = extractContextFromHistory(historyTexts, query);

  // Check explicit cultivar in current turn first, then walk backward in recent turns
  let matchedVariety = detectExplicitVariety(curNorm);
  if (!matchedVariety) {
    for (let i = chatHistory.length - 1; i >= 0; i -= 1) {
      const turn = chatHistory[i];
      if (!turn?.text) continue;
      const hit = detectExplicitVariety(stripDiacritics(turn.text));
      if (hit) {
        matchedVariety = hit;
        break;
      }
    }
  }

  let activeVarietyId: string | null = matchedVariety?.id ?? null;
  let activeVarietyLabelVi = matchedVariety?.labelVi ?? "";
  let activeVarietyLabelEn = matchedVariety?.labelEn ?? "";
  let shortVarietyVi = matchedVariety?.shortVi ?? "";
  let shortVarietyEn = matchedVariety?.shortEn ?? "";

  if (!activeVarietyId && historyCtx.coords.variety !== undefined) {
    const vItem = MILLION_VARIETIES[historyCtx.coords.variety];
    if (vItem) {
      activeVarietyId = vItem.id;
      activeVarietyLabelVi = vItem.labelVi;
      activeVarietyLabelEn = vItem.labelEn;
      shortVarietyVi = vItem.shortVi;
      shortVarietyEn = vItem.shortEn;
    }
  }

  const partItem =
    historyCtx.coords.part !== undefined
      ? MILLION_PARTS[historyCtx.coords.part] ?? null
      : null;
  const symptomItem =
    historyCtx.coords.symptom !== undefined
      ? MILLION_SYMPTOMS[historyCtx.coords.symptom] ?? null
      : null;
  const seasonItem =
    historyCtx.coords.season !== undefined
      ? MILLION_SEASONS[historyCtx.coords.season] ?? null
      : null;

  const scanActionNote = lastScan?.followUpSummary?.actionTitle
    ? ` · ${lastScan.followUpSummary.actionTitle}`
    : "";
  const scanSummaryVi = lastScan
    ? `${lastScan.name} (~${formatPercent(lastScan.confidence)})${scanActionNote}`
    : "";
  const scanSummaryEn = lastScan
    ? `${lastScan.name} (~${formatPercent(lastScan.confidence)})${scanActionNote}`
    : "";

  const weatherSummaryVi = weather
    ? `${weather.regionNameVi} (${Math.round(weather.temperatureC)}°C, ẩm ${Math.round(weather.humidityPct)}%, mưa ${weather.precipitationMm} mm)`
    : "";
  const weatherSummaryEn = weather
    ? `${weather.regionNameEn} (${Math.round(weather.temperatureC)}°C, humidity ${Math.round(weather.humidityPct)}%, rain ${weather.precipitationMm} mm)`
    : "";

  // Classify specific Yes/No intent if applicable
  let yesNoKind: YesNoKind = "none";
  if (isYesNoQuestion) {
    const mentionsWholeTreeCut =
      /\b(cat het|chat bo|chat cay|cat bo hang loat|don ca cay|cat bo het|cut down|cut (the )?whole tree|cut (the )?entire tree|fell (the )?whole tree|prune (the )?whole tree|prune all|remove whole tree|cut everything)\b/.test(
        curNorm
      );
    const mentionsGraft =
      /\b(chiet|ghep|mat ghep|nhan giong|lay giong|graft|air.?layer|scion|propagate)\b/.test(
        curNorm
      );
    const mentionsTools =
      /\b(keo|dao|dung cu|lau con|khu trung|ve sinh keo|tool|shear|prune tool|steriliz|sanitiz)\b/.test(
        curNorm
      );
    const mentionsSpread =
      /\b(lay lan|lay sang|lay nhiem|truyen benh|spread|contagious|infect neighbor)\b/.test(
        curNorm
      );
    const mentionsLookalike =
      /\b(vang la|la vang|gan xanh|chay mep|dom nau|yellow|chlorosis|scorch)\b/.test(
        curNorm
      ) && /\b(choi rong|witches|chac chan|certain)\b/.test(curNorm);
    const mentionsPlantingWeather =
      (/\b(thoi tiet|weather|hom nay|today|mua|nang)\b/.test(curNorm) ||
        (Boolean(weather) && /\b(luc nay|bay gio|right now|now)\b/.test(curNorm))) &&
      /\b(trong|xuong giong|plant|transplant|phu hop|suitable|duoc khong)\b/.test(
        curNorm
      );
    const mentionsPruneNow =
      /\b(cat|tia|prune|cut|trim|bo canh)\b/.test(curNorm);
    const mentionsTaste =
      /\b(an ngon|co ngon|ngon khong|ngot khong|co ngot|vi|com|taste|sweet|good to eat)\b/.test(
        curNorm
      );
    const mentionsBroomRisk =
      /\b(choi rong|khang|de bi|nhiem|chong chiu|witches|susceptib|resistan|tolerant)\b/.test(
        curNorm
      ) && Boolean(activeVarietyId);
    const mentionsScanRef =
      Boolean(lastScan) &&
      /\b(anh|ket qua|vua chup|vua quet|vua gui|vua roi|la nay|la do|anh do|cay nay|photo|scan|result|this leaf)\b/.test(
        curNorm
      ) &&
      /\b(choi rong|benh|khoe|chac|sao|broom|healthy|infected|certain|ok|safe)\b/.test(
        curNorm
      );

    if (mentionsWholeTreeCut) yesNoKind = "prune_whole_tree";
    else if (mentionsGraft) yesNoKind = "graft_suspect";
    else if (mentionsTools) yesNoKind = "sanitize_tools";
    else if (mentionsLookalike) yesNoKind = "yellow_leaf_not_broom";
    else if (mentionsSpread) yesNoKind = "spread_risk";
    else if (mentionsPlantingWeather) yesNoKind = "planting_weather";
    else if (mentionsScanRef) yesNoKind = "scan_is_broom";
    else if (mentionsPruneNow) yesNoKind = "prune_now";
    else if (mentionsTaste && activeVarietyId) yesNoKind = "cultivar_taste";
    else if (mentionsBroomRisk) yesNoKind = "cultivar_broom_risk";
    else if (/\bnhan\s*t1\b/.test(curNorm) && !/\bbenh|choi rong\b/.test(curNorm)) {
      yesNoKind = "cultivar_taste";
    } else yesNoKind = "general_yes_no";
  }

  const isFollowUp =
    historyCtx.isFollowUpQuery ||
    (!detectExplicitVariety(curNorm) && Boolean(matchedVariety)) ||
    (Boolean(lastScan) &&
      /\b(anh|vua|no|cay nay|la nay|la do|photo|scan|this|it)\b/.test(curNorm));

  const viParts: string[] = [];
  const enParts: string[] = [];
  if (shortVarietyVi) {
    viParts.push(shortVarietyVi);
    enParts.push(shortVarietyEn);
  }
  if (symptomItem?.shortVi) {
    viParts.push(symptomItem.shortVi);
    enParts.push(symptomItem.shortEn);
  }
  if (partItem?.shortVi) {
    viParts.push(partItem.shortVi);
    enParts.push(partItem.shortEn);
  }
  if (weather) {
    viParts.push(`${weather.regionNameVi} ${Math.round(weather.temperatureC)}°C`);
    enParts.push(`${weather.regionNameEn} ${Math.round(weather.temperatureC)}°C`);
  }
  if (lastScan) {
    viParts.push(`Ảnh: ${lastScan.name}`);
    enParts.push(`Photo: ${lastScan.name}`);
  }

  return {
    isYesNoQuestion,
    yesNoKind,
    isFollowUp,
    activeVarietyId,
    activeVarietyLabelVi,
    activeVarietyLabelEn,
    activePartLabelVi: partItem?.labelVi ?? "",
    activePartLabelEn: partItem?.labelEn ?? "",
    activeSymptomLabelVi: symptomItem?.labelVi ?? "",
    activeSymptomLabelEn: symptomItem?.labelEn ?? "",
    activeSeasonLabelVi: seasonItem?.labelVi ?? "",
    activeSeasonLabelEn: seasonItem?.labelEn ?? "",
    historyCtx,
    scanSummaryVi,
    scanSummaryEn,
    weatherSummaryVi,
    weatherSummaryEn,
    resolvedNoteVi:
      viParts.length > 0 ? `Ngữ cảnh: ${viParts.slice(0, 4).join(" · ")}` : "",
    resolvedNoteEn:
      enParts.length > 0 ? `Context: ${enParts.slice(0, 4).join(" · ")}` : "",
    carriedFactors: viParts.length,
  };
}

export function evaluateContextualYesNo(params: {
  query: string;
  context: ConversationContextSnapshot;
  weather: RegionWeatherSnapshot | null;
  lastScan: ScanResult | null;
}): YesNoDecision | null {
  const { query, context, weather, lastScan } = params;
  if (!context.isYesNoQuestion || context.yesNoKind === "none") {
    return null;
  }
  const curNorm = stripDiacritics(query || "").replace(/\s+/g, " ").trim();

  switch (context.yesNoKind) {
    case "prune_whole_tree":
      return {
        verdict: "no",
        kind: "prune_whole_tree",
        docIds: ["sofri_pruning_hygiene", "extension_escalation"],
        answerVi:
          "Không. Không nên đốn hạ cả cây hoặc cắt tỉa ồ ạt khi mới nghi ngờ. Hãy đánh dấu cành có đọt xoăn chụm và liên hệ cán bộ khuyến nông kiểm tra trực tiếp.",
        answerEn:
          "No. Do not fell the tree or strip the canopy based on suspicion. Tag affected shoots and contact local extension officers for inspection.",
      };

    case "graft_suspect":
      return {
        verdict: "no",
        kind: "graft_suspect",
        docIds: ["bvtv_mite_vector", "sofri_pruning_hygiene"],
        answerVi:
          "Không. Tuyệt đối không lấy cành chiết hay mắt ghép từ cây nghi bệnh chổi rồng để tránh lây lan mầm bệnh và nhện lông nhung.",
        answerEn:
          "No. Never take air-layers or scions from suspect trees to avoid spreading pathogens and eriophyid mites.",
      };

    case "sanitize_tools":
      return {
        verdict: "yes",
        kind: "sanitize_tools",
        docIds: ["sofri_pruning_hygiene", "bvtv_mite_vector"],
        answerVi:
          "Có. Nên khử trùng kéo cắt cành bằng cồn hoặc xà phòng sau mỗi cành nghi bệnh để tránh lây nhiễm chéo.",
        answerEn:
          "Yes. Sanitize pruning shears with alcohol or soap between cuts to prevent cross-contamination.",
      };

    case "spread_risk":
      return {
        verdict: "yes",
        kind: "spread_risk",
        docIds: ["bvtv_mite_vector", "sofri_pruning_hygiene"],
        answerVi:
          "Có. Bệnh có thể lây lan qua nhện lông nhung (theo gió, côn trùng) hoặc cành ghép mang bệnh. Cần theo dõi các cây xung quanh và giữ tán thông thoáng.",
        answerEn:
          "Yes. Witches' broom spreads via eriophyid mites (wind, insects) or infected scions. Inspect nearby trees and maintain airy canopies.",
      };

    case "yellow_leaf_not_broom":
      return {
        verdict: "no",
        kind: "yellow_leaf_not_broom",
        docIds: ["sofri_witches_broom", "weather_mite_risk"],
        answerVi:
          "Không hẳn (chưa thể khẳng định là chổi rồng từ dấu hiệu này). Vàng lá gân xanh thường do thiếu vi lượng hoặc pH đất, khác với chổi rồng có đọt non co ngắn và mọc túm xoăn nhỏ.",
        answerEn:
          "No, not necessarily. Pale leaves with green veins usually indicate nutrient issues or soil pH, unlike witches' broom which causes stunted, tightly clustered shoots.",
      };

    case "planting_weather": {
      if (!weather) {
        return {
          verdict: "uncertain",
          kind: "planting_weather",
          docIds: ["weather_mite_risk"],
          answerVi:
            "Chưa chắc chắn do thiếu dữ liệu thời tiết thực tế. Nhiệt độ mát dịu 22–32°C, độ ẩm tốt và đất ráo là điều kiện phù hợp để xuống giống.",
          answerEn:
            "Not certain yet due to missing weather data. Generally, mild weather (22–32°C) with good moisture and drainage suits planting.",
        };
      }
      const wLabelVi = `${weather.regionNameVi} (${Math.round(weather.temperatureC)}°C, độ ẩm ${Math.round(weather.humidityPct)}%, lượng mưa ${weather.precipitationMm} mm)`;
      const wLabelEn = `${weather.regionNameEn} (${Math.round(weather.temperatureC)}°C, humidity ${Math.round(weather.humidityPct)}%, rain ${weather.precipitationMm} mm)`;

      if (weather.precipitationMm >= 12) {
        return {
          verdict: "no",
          kind: "planting_weather",
          docIds: ["weather_mite_risk"],
          answerVi: `Không (hôm nay chưa nên trồng). Khu vực ${wLabelVi} đang mưa nhiều, dễ ngập úng rễ. Cần chờ đất ráo nước trước khi xuống giống.`,
          answerEn: `No — avoid planting today. Heavy rainfall in ${wLabelEn} increases waterlogging risk. Wait for drier soil conditions.`,
        };
      }
      if (
        weather.temperatureC >= 34 &&
        weather.humidityPct <= 62 &&
        weather.precipitationMm < 1
      ) {
        return {
          verdict: "no",
          kind: "planting_weather",
          docIds: ["weather_mite_risk"],
          answerVi: `Không nên trồng lúc nắng gắt. Tại ${wLabelVi}, thời tiết đang nóng và hanh; nếu trồng cần đợi chiều mát và che gốc cẩn thận.`,
          answerEn: `No for hot daytime planting. Conditions in ${wLabelEn} are hot and dry; transplant only in the cool late afternoon with shade.`,
        };
      }
      if (typeof weather.windKmh === "number" && weather.windKmh >= 32) {
        return {
          verdict: "uncertain",
          kind: "planting_weather",
          docIds: ["weather_mite_risk"],
          answerVi: `Có thể trồng nhưng lưu ý gió mạnh (${weather.windKmh} km/h) tại ${wLabelVi}. Cần cắm cọc giữ cây con chắc chắn.`,
          answerEn: `Possible with caution due to strong winds (${weather.windKmh} km/h) in ${wLabelEn}. Stake saplings firmly.`,
        };
      }
      return {
        verdict: "yes",
        kind: "planting_weather",
        docIds: ["weather_mite_risk"],
        answerVi: `Có. Thời tiết tại ${wLabelVi} thuận lợi để xuống giống hoặc chăm cơi đọt. Cần chọn cây giống sạch bệnh và giữ đất thoát nước tốt.`,
        answerEn: `Yes. Weather in ${wLabelEn} is favorable for planting. Use certified disease-free saplings and ensure proper drainage.`,
      };
    }

    case "prune_now": {
      if (weather && (weather.precipitationMm >= 8 || weather.humidityPct >= 88)) {
        return {
          verdict: "no",
          kind: "prune_now",
          docIds: ["sofri_pruning_hygiene", "weather_mite_risk"],
          answerVi: `Không nên cắt tỉa khi thời tiết ẩm ướt (${context.weatherSummaryVi}). Vết cắt chậm khô dễ nhiễm nấm; nên đánh dấu cành và chờ ngày nắng ráo.`,
          answerEn: `No. Avoid pruning during wet conditions (${context.weatherSummaryEn}) to prevent fungal infection. Tag branches and wait for dry weather.`,
        };
      }
      if (lastScan?.label === "healthy" && lastScan.status === "ok") {
        return {
          verdict: "no",
          kind: "prune_now",
          docIds: ["sofri_pruning_hygiene"],
          answerVi: `Không cần cắt tỉa dựa trên ảnh lá khỏe mạnh (${context.scanSummaryVi}). Tiếp tục chăm sóc bình thường và theo dõi các cơi đọt.`,
          answerEn: `No pruning needed based on the healthy leaf scan (${context.scanSummaryEn}). Continue normal care and monitor flushes.`,
        };
      }
      const varLabel = context.activeVarietyLabelVi
        ? ` trên ${context.activeVarietyLabelVi}`
        : "";
      return {
        verdict: "yes",
        kind: "prune_now",
        docIds: ["sofri_pruning_hygiene", "extension_escalation"],
        answerVi: `Có, nhưng chỉ cắt khoanh vùng cành có triệu chứng rõ${varLabel}. Cắt lùi vào phần gỗ khỏe 20–30 cm, tiêu hủy cành bệnh xa vườn và lau sạch kéo.`,
        answerEn: `Yes, prune only affected branches${context.activeVarietyLabelEn ? ` on ${context.activeVarietyLabelEn}` : ""}. Cut 20–30 cm into healthy wood, dispose of debris, and sanitize shears.`,
      };
    }

    case "cultivar_taste": {
      const prof =
        CULTIVAR_PROFILES.find((p) => p.id === context.activeVarietyId) ??
        CULTIVAR_PROFILES[0]!;
      return {
        verdict: "yes",
        kind: "cultivar_taste",
        docIds: ["sofri_pruning_hygiene"],
        answerVi: `Có. ${prof.tasteVi} Cần giữ tán thông thoáng và chọn cây giống sạch bệnh để đạt phẩm chất tốt nhất.`,
        answerEn: `Yes. ${prof.tasteEn} Maintain open canopies and plant disease-free nursery stock for best eating quality.`,
      };
    }

    case "cultivar_broom_risk": {
      const prof = CULTIVAR_PROFILES.find((p) => p.id === context.activeVarietyId);
      const vVi = prof?.labelVi || context.activeVarietyLabelVi || "Giống nhãn này";
      const vEn = prof?.labelEn || context.activeVarietyLabelEn || "This variety";
      const asksIfResistant = /\b(khang|it nhiem|chong chiu|resistant|tolerant|less susceptible)\b/.test(
        curNorm
      );

      if (prof?.broomRisk === "lower") {
        return {
          verdict: asksIfResistant ? "yes" : "no",
          kind: "cultivar_broom_risk",
          docIds: ["sofri_pruning_hygiene", "bvtv_mite_vector"],
          answerVi: asksIfResistant
            ? `Có. ${vVi} chống chịu bệnh chổi rồng tốt hơn nhiều giống truyền thống, nhưng vẫn cần theo dõi đọt non và phòng ngừa nhện lông nhung.`
            : `Nguy cơ nhiễm thấp hơn giống truyền thống nhưng không miễn nhiễm hoàn toàn. Vẫn cần phòng nhện lông nhung và chọn mắt ghép sạch bệnh.`,
          answerEn: asksIfResistant
            ? `Yes. ${vEn} has higher field tolerance to witches' broom than older cultivars, though flush monitoring for mites remains necessary.`
            : `Lower risk than traditional cultivars, though not fully immune. Clean scions and mite prevention are still required.`,
        };
      }
      return {
        verdict: asksIfResistant ? "no" : "yes",
        kind: "cultivar_broom_risk",
        docIds: ["bvtv_mite_vector", "sofri_pruning_hygiene"],
        answerVi: asksIfResistant
          ? `Không. ${vVi} không có khả năng miễn nhiễm hoàn toàn. Cần chọn giống sạch và kiểm tra đọt non thường xuyên.`
          : `Có nguy cơ nhiễm khi mật độ nhện lông nhung cao hoặc dùng cành ghép mang bệnh. Cần kiểm tra kỹ các đợt đọt non.`,
        answerEn: asksIfResistant
          ? `No. ${vEn} is not fully resistant. Use verified clean nursery stock and inspect young flushes regularly.`
          : `Yes, there is risk under high mite pressure or from infected propagation wood. Inspect young flushes closely.`,
      };
    }

    case "scan_is_broom": {
      if (!lastScan) return null;
      const pct = formatPercent(lastScan.confidence);
      if (lastScan.status === "not_leaf") {
        return {
          verdict: "uncertain",
          kind: "scan_is_broom",
          docIds: ["lookalike_leaves"],
          answerVi: `Chưa thể xác định do ảnh chưa rõ hoặc không phải lá nhãn (${pct}). Vui lòng chụp lại gần một chùm lá hoặc đọt non đủ sáng.`,
          answerEn: `Uncertain because the photo is unclear or not a longan leaf (${pct}). Please retake a clear close-up of one leaf cluster.`,
        };
      }
      if (lastScan.status === "uncertain" || lastScan.confidence < 0.7) {
        return {
          verdict: "uncertain",
          kind: "scan_is_broom",
          docIds: ["sofri_witches_broom", "extension_escalation"],
          answerVi: `Chưa chắc chắn (độ tin cậy ~${pct}). Hãy trả lời 4 câu hỏi xác nhận triệu chứng bên dưới hoặc chụp góc cận đọt non.`,
          answerEn: `Not certain yet (confidence ~${pct}). Answer the 4 follow-up questions below or take a sharper photo of the shoot tip.`,
        };
      }
      if (lastScan.label === "choi_rong") {
        return {
          verdict: "yes",
          kind: "scan_is_broom",
          docIds: ["sofri_witches_broom", "extension_escalation"],
          answerVi: `Có dấu hiệu nghi ngờ cao (mức sàng lọc khoảng ${pct}) ở bước sàng lọc ban đầu. Cần đánh dấu cây và liên hệ cán bộ khuyến nông kiểm tra trực tiếp.`,
          answerEn: `Yes — high suspicion on initial screening (~${pct}). Tag the tree and consult local agricultural extension staff for confirmation.`,
        };
      }
      return {
        verdict: "no",
        kind: "scan_is_broom",
        docIds: ["sofri_witches_broom", "weather_mite_risk"],
        answerVi: `Không thấy dấu hiệu chổi rồng rõ (nhận diện là lá khỏe mạnh khoảng ${pct}). Cần tiếp tục theo dõi các cơi đọt non kế tiếp.`,
        answerEn: `No obvious witches' broom signs detected (screened as healthy ~${pct}). Continue monitoring upcoming flushes.`,
      };
    }

    default:
      return null;
  }
}