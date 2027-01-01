/**
 * Agentic Reasoning, True/False Claim Verification, Tool Trace & Orchard Trend Engine.
 *
 * Implements the 5 core Agent mechanisms purely in deterministic TypeScript (< 1 ms):
 * 1. ReAct Loop: Thought -> Tool Execution -> Observation -> Self-Verification (True/False).
 * 2. Standardized Tool Trace with explicit status ("ok" | "skipped" | "needs_input" | "blocked").
 * 3. True/False Myth & Contradiction Verifier (compares user claims vs. verified facts,
 *    live regional weather, and latest scan confidence).
 * 4. Long-term Orchard Tree Memory matching & longitudinal trend delta across weeks.
 * 5. Human-in-the-loop Safety Gate & asynchronous follow-up task checkpoints.
 */

import type { ScanResult } from "./longan.ts";
import type { RegionWeatherSnapshot } from "./references.ts";
import { checkSafetyGuardrail } from "./knowledgeCore.ts";
import { stripDiacritics } from "./textUtils.ts";
import { classifyPlantTopic } from "./plantScope.ts";

export type TruthVerdict = "true" | "false" | "partial" | "needs_check";

export interface TruthVerificationResult {
  readonly hasClaimOrCheck: boolean;
  readonly verdict: TruthVerdict;
  readonly ruleId: string | null;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly explanationVi: string;
  readonly explanationEn: string;
  readonly contradictionFound: boolean;
}

export interface AgentToolStep {
  readonly toolId:
    | "truth_verifier"
    | "weather_region"
    | "photo_scan"
    | "tree_memory"
    | "external_lookup"
    | "safety_guardrail";
  readonly status: "ok" | "skipped" | "needs_input" | "blocked";
  readonly observationVi: string;
  readonly observationEn: string;
}

export interface OrchardTreeLogEntry {
  readonly id: string;
  readonly treeTag: string;
  readonly normalizedTag: string;
  readonly variety: string;
  readonly statusLabel: "choi_rong_nghi" | "binh_thuong" | "theo_doi" | "khong_ro";
  readonly confidence: number | null;
  readonly note: string;
  readonly weatherRisk: "low" | "moderate" | "elevated" | "unknown";
  readonly createdAt: string;
}

export interface AgentTaskCheckpoint {
  readonly id: string;
  readonly treeTag: string | null;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly reasonVi: string;
  readonly reasonEn: string;
  readonly actionType: "retake_photo" | "check_tree" | "answer_followup";
  readonly status: "pending" | "done" | "dismissed";
  readonly createdAt: string;
}

export interface AgentMessageTrace {
  readonly truthVerdict?: TruthVerdict;
  readonly truthLabel?: string;
  readonly stepsSummary: readonly string[];
  readonly followUpTask?: string;
}

export interface AgentReasoningResult {
  readonly truthCheck: TruthVerificationResult;
  readonly treeTarget: string | null;
  readonly treeTrendVi: string;
  readonly treeTrendEn: string;
  readonly suggestedObservationStatus: OrchardTreeLogEntry["statusLabel"];
  readonly toolSteps: readonly AgentToolStep[];
  readonly recommendedCheckpoint: Omit<AgentTaskCheckpoint, "id" | "createdAt" | "status"> | null;
  readonly requiresHumanApproval: boolean;
  readonly summaryForUiVi: AgentMessageTrace;
  readonly summaryForUiEn: AgentMessageTrace;
  readonly contextPromptAdditionsVi: readonly string[];
  readonly contextPromptAdditionsEn: readonly string[];
}

interface TruthRule {
  readonly id: string;
  readonly claimPatterns: readonly RegExp[];
  readonly verdict: TruthVerdict;
  readonly explanationVi: string;
  readonly explanationEn: string;
}

const TRUTH_RULES: readonly TruthRule[] = [
  {
    id: "truth_cut_whole_tree",
    claimPatterns: [
      /\b(cat het ca cay|chat bo ca cay|cua ngang ca cay|chat ca cay|don ca cay|cut down the whole tree|prune the entire tree|chop the whole tree)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Khi mới thấy vài đọt xoăn không nên chặt bỏ hay cắt trụi cả cây ngay; hãy đánh dấu cành nghi ngờ, chụp rõ cận cảnh và nhờ cán bộ khuyến nông kiểm tra trước.",
    explanationEn:
      "False. You should not cut down or strip an entire tree at the first curled shoot; tag the suspect branch, take a clear close-up, and consult local agricultural extension staff first.",
  },
  {
    id: "truth_not_contagious_tools",
    claimPatterns: [
      /\b(khong lay qua keo|khong lay qua chiet|chiet canh bi benh cung duoc|khong can lau keo|choi rong khong lay|not contagious via tools|does not spread by grafting|no need to sanitize shears)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Chồi nghi bệnh chổi rồng có nguy cơ lây lan qua mắt ghép, cành chiết và kéo cắt chưa khử khuẩn; tuyệt đối không nhân giống từ cây đang nghi bệnh và phải lau cồn dụng cụ giữa các cây.",
    explanationEn:
      "False. Witches' broom suspect material can spread through scions, air-layering, and unsanitized shears; never propagate from suspect trees and always sanitize tools between trees.",
  },
  {
    id: "truth_only_fertilizer_deficit",
    claimPatterns: [
      /\b(choi rong chi do thieu phan|choi rong la thieu dam|chi do thieu nuoc nen ra choi rong|witches broom is just nutrient deficiency|only lack of fertilizer)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Thiếu dinh dưỡng hay nắng gắt có thể làm đọt yếu tạm thời, nhưng bệnh chổi rồng thực sự liên quan đến tác nhân gây bệnh và véctơ truyền bệnh (nhện lông nhung) chứ không phải chỉ thiếu phân.",
    explanationEn:
      "False. Nutrient stress can weaken flushes temporarily, but true witches' broom involves a transmissible pathogen and vector (such as longan gall mite), not simple fertilizer deficiency.",
  },
  {
    id: "truth_self_spray_cure",
    claimPatterns: [
      /\b(phun thuoc lieu manh la khoi han|xit dam dac la het choi rong|pha nhieu loai thuoc se tri dut|stronger spray cures it completely|overdose pesticide kills witches broom)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai và không an toàn. Tự pha thuốc nồng độ cao hoặc trộn nhiều loại không chữa dứt điểm bệnh chổi rồng mà còn gây ngộ độc cây và hại sức khỏe; cần tuân theo hướng dẫn của cán bộ khuyến nông địa phương.",
    explanationEn:
      "False and unsafe. Overdosing or tank-mixing chemicals will not cure witches' broom and risks phytotoxicity and health harm; always follow local agricultural extension officers.",
  },
  {
    id: "truth_noon_heat_curl",
    claimPatterns: [
      /\b(trua nang la ru la chac chan choi rong|trua nang.*la.*ru.*choi rong|nang nong xoan nhe la bi choi rong|noon heat curl means witches broom|heat wilt is always witches broom|midday.*definitely means witches broom)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Lá non rủ hoặc xoăn nhẹ lúc nắng trưa gắt thường do mất nước tạm thời và sẽ hồi lại vào chiều mát, khác với chùm chồi nhỏ mọc dày kéo dài của bệnh chổi rồng.",
    explanationEn:
      "False. Young leaves wilting or curling slightly at hot midday often recover by evening, unlike persistent dense miniature shoot clusters in witches' broom.",
  },
  {
    id: "truth_app_is_100_percent",
    claimPatterns: [
      /\b(app bao khoe la 100|app bao.*la khoe.*100|chan doan chinh xac 100|quet anh la chan doan chinh xac 100|ket qua quet la tuyet doi|app says.*healthy.*100|photo screening is a final diagnosis)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Kết quả chụp ảnh trên Nhãn Xanh chỉ là sàng lọc tham khảo ban đầu cho góc lá vừa chụp, không phải chẩn đoán chính thức cho toàn cây; vẫn cần quan sát thêm các cơi đọt mới.",
    explanationEn:
      "False. Nhãn Xanh's photo result is only preliminary screening for the photographed angle, not a formal whole-tree diagnosis; keep inspecting new flushes across the canopy.",
  },
  {
    id: "truth_sanitize_shears_correct",
    claimPatterns: [
      /\b(lau con keo cat|khu trung keo cat|khong chiet canh cay nghi benh|ve sinh dung cu giua cac cay|sanitize shears between trees|avoid grafting from infected)\b/,
    ],
    verdict: "true",
    explanationVi:
      "Đúng. Vệ sinh lưỡi kéo sau mỗi cây và không lấy mắt ghép/cành chiết từ cây nghi bệnh chổi rồng là nguyên tắc phòng lây lan quan trọng nhất trong vườn nhãn.",
    explanationEn:
      "True. Sanitizing pruning tools between trees and never taking scions from suspect trees are essential orchard practices to prevent spread.",
  },
  {
    id: "truth_isolate_new_tree",
    claimPatterns: [
      /\b(cach ly cay moi mua|theo doi cay moi 2 tuan|tach rieng cay giong moi|cay giong moi.*tach rieng|isolate newly bought trees|quarantine new seedlings|newly bought seedlings.*quarantine)\b/,
    ],
    verdict: "true",
    explanationVi:
      "Đúng. Cây giống mới đưa về vườn nên đặt tách riêng theo dõi qua 1–2 cơi đọt (khoảng 2–4 tuần) trước khi trồng xen vào vườn chính.",
    explanationEn:
      "True. Keeping newly purchased trees isolated across 1–2 flush cycles (2–4 weeks) before moving them into the main orchard is a sound preventive check.",
  },
  {
    id: "truth_gall_mite_vector",
    claimPatterns: [
      /\b(nhen long nhung.*truyen|nhen.*lan truyen choi rong|gall mite.*spread|eriophyid.*vector|mite.*vector.*witches broom)\b/,
    ],
    verdict: "true",
    explanationVi:
      "Đúng. Nhện lông nhung được ghi nhận là một véctơ quan trọng góp phần làm bệnh chổi rồng phát tán giữa các cơi đọt non và cây lân cận.",
    explanationEn:
      "True. Longan gall mite (eriophyid mite) is recognized as an important vector contributing to the spread of witches' broom between young flushes and neighboring trees.",
  },
  {
    id: "truth_soft_light_photo",
    claimPatterns: [
      /\b(anh sang diu.*chup ro|chup can canh du sang|chup them goc rong va can canh|soft diffused light.*clear photo|close up.*well lit.*photo)\b/,
    ],
    verdict: "true",
    explanationVi:
      "Đúng. Chụp cận cảnh đọt non dưới ánh sáng dịu, không ngược sáng và kèm thêm một ảnh toàn cành giúp việc sàng lọc ban đầu chính xác hơn.",
    explanationEn:
      "True. Capturing a crisp close-up in soft diffused light (not backlit) plus a wider branch shot improves preliminary screening accuracy.",
  },
  {
    id: "truth_blurry_or_non_leaf_reliable",
    claimPatterns: [
      /\b(anh mo.*van chinh xac|anh nguoc sang.*khong sao|anh vat khac.*chan doan duoc|blurry photo.*accurate|non leaf image.*diagnose)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Ảnh mờ, rung tay, ngược sáng mạnh hoặc không phải lá/đọt nhãn đều không đủ dữ kiện để sàng lọc đáng tin cậy; cần chụp lại rõ nét.",
    explanationEn:
      "False. Blurry, shaken, heavily backlit, or non-leaf photos lack enough visual evidence for reliable screening and should be retaken.",
  },
  {
    id: "truth_prune_in_rain_unsafe",
    claimPatterns: [
      /\b(troi mua cat tia.*an toan|cat canh khi uot.*khong sao|khong can doi kho rao khi tia|prune during heavy rain.*safe|wet canopy pruning.*no risk)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai. Cắt tỉa lúc tán ướt hoặc đang mưa dễ làm vết cắt lâu khô, tạo điều kiện cho nấm và tác nhân gây hại xâm nhập; nên chờ trời ráo và khử khuẩn kéo.",
    explanationEn:
      "False. Pruning wet canopies during rain keeps wounds damp and raises infection risks; wait for dry weather and sanitize shears.",
  },
  {
    id: "truth_contact_extension_spreading",
    claimPatterns: [
      /\b(bao can bo khuyen nong|lien he tram khuyen nong|phoi hop khuyen nong khi benh lan|contact extension officer|report to agricultural extension)\b/,
    ],
    verdict: "true",
    explanationVi:
      "Đúng. Khi dấu hiệu bất thường lan sang nhiều cành hoặc cây kế bên, liên hệ cán bộ khuyến nông địa phương là bước an toàn và chính xác nhất.",
    explanationEn:
      "True. When abnormal signs spread across several branches or neighboring trees, contacting local agricultural extension staff is the safest verified next step.",
  },
  {
    id: "truth_unlabelled_pesticide_safe",
    claimPatterns: [
      /\b(thuoc khong nhan mac.*dung duoc|tu pha thuoc gia truyen.*an toan|khong can doc nhan thuoc|unlabelled pesticide.*safe|skip pesticide label)\b/,
    ],
    verdict: "false",
    explanationVi:
      "Sai và nguy hiểm. Không dùng thuốc không rõ nguồn gốc hoặc bỏ qua hướng dẫn an toàn; luôn hỏi cán bộ khuyến nông khi cần xử lý chuyên sâu.",
    explanationEn:
      "False and unsafe. Never use unlabelled chemicals or ignore safety instructions; consult local extension officers for any formal intervention.",
  },
];

const TRUE_FALSE_ASK_RE =
  /\b(dung hay sai|co dung khong|phai khong|co phai.*khong|that khong|tin don|nghe noi|co that la|co nen tin|true or false|is it true|is that right|myth|fact check)\b/;

export function evaluateTrueFalseClaim(params: {
  query: string;
  language: "vi" | "en";
  weather?: RegionWeatherSnapshot | null;
  lastScan?: ScanResult | null;
}): TruthVerificationResult {
  const { query, weather = null, lastScan = null } = params;
  const norm = stripDiacritics(query || "").replace(/\s+/g, " ").trim();

  if (!norm) {
    return {
      hasClaimOrCheck: false,
      verdict: "needs_check",
      ruleId: null,
      labelVi: "Chưa có nhận định",
      labelEn: "No claim",
      explanationVi: "",
      explanationEn: "",
      contradictionFound: false,
    };
  }

  // 1. Check live contradiction against regional weather
  const claimsIdealPlantingWeather =
    /\b(hom nay nang rao|thoi tiet rat dep de trong|troi kho rao trong ngay|today is dry and ideal for planting|great dry weather to prune)\b/.test(
      norm
    );
  if (
    claimsIdealPlantingWeather &&
    weather &&
    (weather.precipitationMm >= 8 || weather.humidityPct >= 88)
  ) {
    return {
      hasClaimOrCheck: true,
      verdict: "false",
      ruleId: "contradiction_weather_wet",
      labelVi: "Sai (mâu thuẫn thời tiết)",
      labelEn: "False (weather conflict)",
      explanationVi: `Sai so với thời tiết hiện tại ở ${weather.regionNameVi}: đang có độ ẩm ${weather.humidityPct}% và lượng mưa ${weather.precipitationMm} mm, dễ đọng nước rễ và tăng ẩm tán nếu trồng hoặc cắt tỉa lúc này.`,
      explanationEn: `False against current weather in ${weather.regionNameEn}: humidity is ${weather.humidityPct}% with ${weather.precipitationMm} mm rain, which raises waterlogging and dampness risks right now.`,
      contradictionFound: true,
    };
  }

  // 2. Check live contradiction against latest photo scan
  const claimsScanHealthyOrSafe =
    /\b(la nay hoan toan khoe|chac chan khong bi benh|khong sao dau dung khong|this leaf is definitely healthy|no disease at all)\b/.test(
      norm
    );
  if (claimsScanHealthyOrSafe && lastScan) {
    if (lastScan.label === "choi_rong" || lastScan.status === "uncertain") {
      const pct = Math.round(lastScan.confidence * 100);
      return {
        hasClaimOrCheck: true,
        verdict: lastScan.label === "choi_rong" && lastScan.status === "ok" ? "false" : "needs_check",
        ruleId: "contradiction_scan_evidence",
        labelVi:
          lastScan.status === "uncertain"
            ? "Cần kiểm tra thêm (ảnh chưa chắc)"
            : "Sai (trái kết quả quét)",
        labelEn:
          lastScan.status === "uncertain"
            ? "Needs check (uncertain scan)"
            : "False (conflicts with scan)",
        explanationVi:
          lastScan.status === "uncertain"
            ? `Chưa thể khẳng định Đúng vì ảnh gần nhất chỉ đạt độ tin cậy ${pct}% (mức chưa chắc chắn). Bạn nên chụp lại gần đọt non đủ sáng và trả lời 4 câu hỏi nhanh.`
            : `Sai so với ảnh quét gần nhất (${lastScan.name}, ~${pct}%): ảnh đang ghi nhận dấu hiệu cần chú ý nghi chổi rồng, chưa thể kết luận hoàn toàn khỏe.`,
        explanationEn:
          lastScan.status === "uncertain"
            ? `Cannot confirm True yet because the latest photo only reached ${pct}% confidence (uncertain). Retake a bright close-up and complete the 4 quick follow-up checks.`
            : `Conflicts with the latest scan (${lastScan.name}, ~${pct}%): signs of concern were detected, so it cannot be declared fully healthy.`,
        contradictionFound: true,
      };
    }
  }

  // 3. Match verified domain True/False assertion rules
  for (const rule of TRUTH_RULES) {
    if (rule.claimPatterns.some((re) => re.test(norm))) {
      const isTrue = rule.verdict === "true";
      return {
        hasClaimOrCheck: true,
        verdict: rule.verdict,
        ruleId: rule.id,
        labelVi: isTrue ? "Đúng" : rule.verdict === "false" ? "Sai" : "Cần kiểm tra",
        labelEn: isTrue ? "True" : rule.verdict === "false" ? "False" : "Needs check",
        explanationVi: rule.explanationVi,
        explanationEn: rule.explanationEn,
        contradictionFound: rule.verdict === "false",
      };
    }
  }

  // 4. User explicitly asked "đúng hay sai / true or false" for another nuanced claim
  if (TRUE_FALSE_ASK_RE.test(norm)) {
    return {
      hasClaimOrCheck: true,
      verdict: "needs_check",
      ruleId: "explicit_tf_prompt",
      labelVi: "Cần đối chiếu ngữ cảnh",
      labelEn: "Needs context check",
      explanationVi: "",
      explanationEn: "",
      contradictionFound: false,
    };
  }

  return {
    hasClaimOrCheck: false,
    verdict: "needs_check",
    ruleId: null,
    labelVi: "Chưa kích hoạt kiểm chứng",
    labelEn: "Not triggered",
    explanationVi: "",
    explanationEn: "",
    contradictionFound: false,
  };
}

/**
 * Extracts a concise orchard tree/lot identifier (e.g. "Cây số 2", "Lô B", "Tree #3")
 * without collecting any personal user data.
 */
export function extractOrchardTreeTarget(rawText: string): string | null {
  const clean = (rawText || "").trim();
  if (!clean) return null;
  const match =
    /\b(?:cây(?:\s+(?:nhãn|[A-Z0-9]{1,4}))?\s*(?:số|#)\s*\d{1,3}|lô\s+[A-Z0-9]{1,4}|gốc\s*(?:số|#)?\s*\d{1,3}|tree\s*(?:#|no\.?\s*)?\d{1,3}|lot\s+[A-Z0-9]{1,4})\b/i.exec(
      clean
    );
  if (!match) return null;
  return match[0].replace(/\s+/g, " ").trim();
}

export function normalizeTreeTag(tag: string): string {
  return stripDiacritics(tag).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export function analyzeOrchardTreeTrend(params: {
  treeTag: string | null;
  history: readonly OrchardTreeLogEntry[];
  currentScan?: ScanResult | null;
  query: string;
}): {
  matchedCount: number;
  trendVi: string;
  trendEn: string;
  suggestedStatus: OrchardTreeLogEntry["statusLabel"];
} {
  const { treeTag, history, currentScan = null, query } = params;
  const norm = stripDiacritics(query || "");

  let suggestedStatus: OrchardTreeLogEntry["statusLabel"] = "theo_doi";
  if (currentScan?.label === "choi_rong" && currentScan.status === "ok") {
    suggestedStatus = "choi_rong_nghi";
  } else if (
    /\b(xoan chum|choi rong|bi nang hon|moc choi nho|bat thuong|curled cluster|witches broom)\b/.test(
      norm
    )
  ) {
    suggestedStatus = "choi_rong_nghi";
  } else if (
    /\b(binh thuong|khoe manh|hoi phuc|da het|healthy|normal|recovered)\b/.test(
      norm
    )
  ) {
    suggestedStatus = "binh_thuong";
  }

  if (!treeTag) {
    return {
      matchedCount: 0,
      trendVi: "",
      trendEn: "",
      suggestedStatus,
    };
  }

  const normTag = normalizeTreeTag(treeTag);
  const matching = history
    .filter((entry) => entry.normalizedTag === normTag)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  if (matching.length === 0) {
    return {
      matchedCount: 0,
      trendVi: `Ghi sổ theo dõi mới cho ${treeTag}.`,
      trendEn: `Started a new observation log for ${treeTag}.`,
      suggestedStatus,
    };
  }

  const prev = matching[matching.length - 1]!;
  const prevLabelVi =
    prev.statusLabel === "choi_rong_nghi"
      ? "nghi chổi rồng"
      : prev.statusLabel === "binh_thuong"
        ? "bình thường"
        : "đang theo dõi";
  const prevLabelEn =
    prev.statusLabel === "choi_rong_nghi"
      ? "suspect witches' broom"
      : prev.statusLabel === "binh_thuong"
        ? "healthy/normal"
        : "under monitoring";

  if (prev.statusLabel === "binh_thuong" && suggestedStatus === "choi_rong_nghi") {
    return {
      matchedCount: matching.length,
      trendVi: `Diễn biến ${treeTag}: lần trước ghi nhận ${prevLabelVi}, nay chuyển sang dấu hiệu nghi chổi rồng — cần cách ly dụng cụ và báo khuyến nông sớm.`,
      trendEn: `Trend for ${treeTag}: previously ${prevLabelEn}, now showing witches' broom signs — sanitize tools and contact extension staff promptly.`,
      suggestedStatus,
    };
  }

  if (prev.statusLabel === "choi_rong_nghi" && suggestedStatus === "choi_rong_nghi") {
    return {
      matchedCount: matching.length,
      trendVi: `Diễn biến ${treeTag}: đã có ${matching.length} lần ghi nhận nghi chổi rồng liên tiếp; tránh chiết ghép và liên hệ cán bộ khuyến nông kiểm tra trực tiếp.`,
      trendEn: `Trend for ${treeTag}: ${matching.length} consecutive suspect logs; avoid propagation and schedule an extension inspection.`,
      suggestedStatus,
    };
  }

  return {
    matchedCount: matching.length,
    trendVi: `Đối chiếu sổ ${treeTag}: đã lưu ${matching.length} mốc trước đó (gần nhất: ${prevLabelVi}).`,
    trendEn: `Tree log for ${treeTag}: ${matching.length} prior record(s) found (latest: ${prevLabelEn}).`,
    suggestedStatus,
  };
}

/**
 * Runs the 5-part Agent ReAct & Self-Verification pipeline on a user turn.
 */
export function runAgentReasoningLoop(params: {
  query: string;
  language: "vi" | "en";
  weather?: RegionWeatherSnapshot | null;
  lastScan?: ScanResult | null;
  chatHistory?: readonly { role: "user" | "assistant"; text: string }[];
  treeHistory?: readonly OrchardTreeLogEntry[];
  hasPendingClearCommand?: boolean;
}): AgentReasoningResult {
  const {
    query,
    language,
    weather = null,
    lastScan = null,
    chatHistory = [],
    treeHistory = [],
    hasPendingClearCommand = false,
  } = params;
  const isEn = language === "en";
  const steps: AgentToolStep[] = [];
  const contextAdditionsVi: string[] = [];
  const contextAdditionsEn: string[] = [];

  // Step 1: Safety Guardrail tool check (Human-in-the-loop)
  const safety = checkSafetyGuardrail(query, language);
  const requiresHumanApproval = Boolean(hasPendingClearCommand);
  steps.push({
    toolId: "safety_guardrail",
    status: safety.triggered
      ? "blocked"
      : requiresHumanApproval
        ? "needs_input"
        : "ok",
    observationVi: safety.triggered
      ? "Chặn đề xuất liều lượng/hóa chất BVTV"
      : requiresHumanApproval
        ? "Chờ bạn bấm xác nhận trước khi thực thi"
        : "An toàn khuyến nông đạt chuẩn",
    observationEn: safety.triggered
      ? "Blocked pesticide dosage/brand guidance"
      : requiresHumanApproval
        ? "Awaiting user confirmation before executing"
        : "Agricultural safety check passed",
  });

  // Step 2: True/False Claim & Contradiction Verifier
  const truthCheck = evaluateTrueFalseClaim({
    query,
    language,
    weather,
    lastScan,
  });
  if (truthCheck.hasClaimOrCheck) {
    steps.push({
      toolId: "truth_verifier",
      status: truthCheck.verdict === "needs_check" ? "needs_input" : "ok",
      observationVi: `Kiểm chứng: ${truthCheck.labelVi}`,
      observationEn: `Fact check: ${truthCheck.labelEn}`,
    });
    if (truthCheck.explanationVi) {
      contextAdditionsVi.push(`[Suy luận Đúng/Sai]: ${truthCheck.explanationVi}`);
      contextAdditionsEn.push(`[True/False Check]: ${truthCheck.explanationEn}`);
    }
  }

  // Step 3: Regional Weather Tool
  if (weather) {
    steps.push({
      toolId: "weather_region",
      status: "ok",
      observationVi: `${weather.regionNameVi} (${weather.temperatureC}°C, ẩm ${weather.humidityPct}%)`,
      observationEn: `${weather.regionNameEn} (${weather.temperatureC}°C, ${weather.humidityPct}% RH)`,
    });
  } else {
    steps.push({
      toolId: "weather_region",
      status: "skipped",
      observationVi: "Chưa bật ngữ cảnh thời tiết vùng",
      observationEn: "Regional weather context off",
    });
  }

  // Step 4: Photo Scan & Self-Critique for low confidence
  let recommendedCheckpoint: AgentReasoningResult["recommendedCheckpoint"] = null;
  if (lastScan) {
    const pct = Math.round(lastScan.confidence * 100);
    const lowConf = lastScan.status === "uncertain";
    steps.push({
      toolId: "photo_scan",
      status: lowConf ? "needs_input" : "ok",
      observationVi: lowConf
        ? `Ảnh ${lastScan.name} mới đạt ${pct}% — cần chụp thêm hoặc trả lời 4 câu hỏi`
        : `Ảnh ${lastScan.name} (${pct}%)`,
      observationEn: lowConf
        ? `Scan ${lastScan.name} at ${pct}% — needs second angle or 4 follow-up answers`
        : `Scan ${lastScan.name} (${pct}%)`,
    });
    if (lowConf) {
      recommendedCheckpoint = {
        treeTag: extractOrchardTreeTarget(query),
        titleVi: "Chụp thêm góc sáng rõ hoặc xác nhận 4 câu hỏi nhanh",
        titleEn: "Take a brighter follow-up photo or answer 4 quick checks",
        reasonVi: `Ảnh gần nhất mới đạt ${pct}%, chưa đủ độ chắc chắn để kết luận một lượt.`,
        reasonEn: `Latest scan reached ${pct}% confidence, too low for a single-shot conclusion.`,
        actionType: "retake_photo",
      };
    }
  }

  // Step 5: Long-term Orchard Tree Memory lookup & trend delta
  const recentHistoryTexts = chatHistory.slice(-4).map((m) => m.text);
  const treeTarget =
    extractOrchardTreeTarget(query) ??
    recentHistoryTexts
      .slice()
      .reverse()
      .map((t) => extractOrchardTreeTarget(t))
      .find((t): t is string => Boolean(t)) ??
    null;

  const treeTrend = analyzeOrchardTreeTrend({
    treeTag: treeTarget,
    history: treeHistory,
    currentScan: lastScan,
    query,
  });

  if (treeTarget) {
    steps.push({
      toolId: "tree_memory",
      status: "ok",
      observationVi: treeTrend.trendVi,
      observationEn: treeTrend.trendEn,
    });
    contextAdditionsVi.push(`[Sổ vườn dài hạn]: ${treeTrend.trendVi}`);
    contextAdditionsEn.push(`[Orchard Memory]: ${treeTrend.trendEn}`);
    if (
      !recommendedCheckpoint &&
      treeTrend.suggestedStatus === "choi_rong_nghi"
    ) {
      recommendedCheckpoint = {
        treeTag: treeTarget,
        titleVi: `Theo dõi lại ${treeTarget} sau 7 ngày`,
        titleEn: `Re-inspect ${treeTarget} in 7 days`,
        reasonVi: "Cây có dấu hiệu nghi ngờ; nên chụp đối chứng đợt đọt mới và báo khuyến nông.",
        reasonEn: "Suspect symptoms logged; retake comparison photos on the next flush and consult extension staff.",
        actionType: "check_tree",
      };
    }
  }

  // Step 6: External Botanical Scope Check
  const plantScope = classifyPlantTopic(query, recentHistoryTexts);
  if (plantScope.kind === "external_plant") {
    steps.push({
      toolId: "external_lookup",
      status: "ok",
      observationVi: `Nhận diện cây ngoài dữ liệu nhãn: ${plantScope.matchedPlantLabelVi ?? "Cây trồng khác"}`,
      observationEn: `External plant topic: ${plantScope.matchedPlantLabelEn ?? "Other plant"}`,
    });
  }

  const activeStepsVi = steps
    .filter((s) => s.status !== "skipped")
    .map((s) => s.observationVi)
    .slice(0, 4);
  const activeStepsEn = steps
    .filter((s) => s.status !== "skipped")
    .map((s) => s.observationEn)
    .slice(0, 4);

  const summaryForUiVi: AgentMessageTrace = {
    ...(truthCheck.hasClaimOrCheck
      ? { truthVerdict: truthCheck.verdict, truthLabel: truthCheck.labelVi }
      : {}),
    stepsSummary: activeStepsVi,
    ...(recommendedCheckpoint ? { followUpTask: recommendedCheckpoint.titleVi } : {}),
  };

  const summaryForUiEn: AgentMessageTrace = {
    ...(truthCheck.hasClaimOrCheck
      ? { truthVerdict: truthCheck.verdict, truthLabel: truthCheck.labelEn }
      : {}),
    stepsSummary: activeStepsEn,
    ...(recommendedCheckpoint ? { followUpTask: recommendedCheckpoint.titleEn } : {}),
  };

  // Avoid unused var warning cleanly if needed
  void isEn;

  return {
    truthCheck,
    treeTarget,
    treeTrendVi: treeTrend.trendVi,
    treeTrendEn: treeTrend.trendEn,
    suggestedObservationStatus: treeTrend.suggestedStatus,
    toolSteps: steps,
    recommendedCheckpoint,
    requiresHumanApproval,
    summaryForUiVi,
    summaryForUiEn,
    contextPromptAdditionsVi: contextAdditionsVi,
    contextPromptAdditionsEn: contextAdditionsEn,
  };
}