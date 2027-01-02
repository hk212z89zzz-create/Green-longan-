/**
 * Client-side helper for Nhãn Xanh v0.4.2 manual Google AI connection bridge
 * (Google Search + URL Context) and privacy-safe regional weather detection.
 *
 * Security: Never handles or stores API keys on the client. All Google AI calls
 * stay strictly behind `/api/bridge/connect` and `/api/bridge/consult`.
 */

import {
  sanitizeCitations,
  sanitizeWebResults,
  type RegionWeatherSnapshot,
  type SourceCitation,
  type WebSearchResultItem,
} from "../shared/references";
import type { ScanResult } from "../shared/longan";
import {
  buildTrainingSeeds,
  resolveTrainBatchTierLimit,
  scoreTrainingCandidate,
  type TrainingQuestionStyle,
  type TrainingRunSummary,
} from "../shared/selfPlayTrainer";
import type { KnowledgeCategory } from "../shared/knowledgeCore";
import type { LearnedKnowledgeRecord } from "../shared/trainableKnowledge";
import {
  listGapQuestions,
  listLearnedEntries,
  markAutoTrainCompleted,
  saveBatchLearnedCandidates,
  saveTrainingRun,
} from "./learnedKnowledgeDb";
import { runLocalAiQuery } from "./localAiEngine";

export type BridgeConnectionStatus = "inactive" | "connecting" | "active" | "failed";

export interface BridgeCapabilities {
  gemini: boolean;
  googleSearch: boolean;
  urlContext: boolean;
}

export interface BridgeConnectionState {
  status: BridgeConnectionStatus;
  capabilities: BridgeCapabilities;
  lastCheckedAt: string | null;
  message: string;
  errorCode?: string;
}

export const INITIAL_BRIDGE_STATE: BridgeConnectionState = {
  status: "inactive",
  capabilities: {
    gemini: false,
    googleSearch: false,
    urlContext: false,
  },
  lastCheckedAt: null,
  message: "",
};

export interface GeminiConsultRequest {
  query: string;
  language: "vi" | "en";
  chatHistory: Array<{ role: "user" | "assistant"; text: string }>;
  selectedDocIds: string[];
  weather: RegionWeatherSnapshot | null;
  lastScan: ScanResult | null;
}

export type GeminiConsultResult =
  | {
      ok: true;
      answer: string;
      citations: SourceCitation[];
      webResults?: WebSearchResultItem[];
      blockedBySafety: boolean;
      usedGoogleSearch: boolean;
      usedUrlContext: boolean;
      usedExternalPlantLookup?: boolean;
      plantLabel?: string;
      toolStatus?: { googleSearch: boolean; urlContext: boolean };
      resolvedContextNote?: string;
      isYesNo?: boolean;
      fallbackToLocal: false;
    }
  | {
      ok: false;
      fallbackToLocal: true;
      errorCode?: string;
      error?: string;
    };

export type ExternalPlantReferenceResult =
  | {
      ok: true;
      answer: string;
      citations: SourceCitation[];
      webResults: WebSearchResultItem[];
      blockedBySafety: boolean;
      provider: "google_search" | "wikipedia" | "web_search" | "safety_guardrail";
      plantLabel?: string;
    }
  | {
      ok: false;
      fallbackToLocal: true;
      notPlantTopic?: boolean;
      errorCode?: string;
    };

export function getBrowserTimezoneAndLocale(): {
  tz: string;
  locale: string;
} {
  let tz = "";
  let locale = "";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    tz = "";
  }
  try {
    locale = typeof navigator !== "undefined" ? navigator.language || "" : "";
  } catch {
    locale = "";
  }
  return { tz, locale };
}

export async function connectGoogleBridge(
  language: "vi" | "en"
): Promise<BridgeConnectionState> {
  const checkedAt = new Date().toISOString();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      status: "failed",
      capabilities: { gemini: false, googleSearch: false, urlContext: false },
      lastCheckedAt: checkedAt,
      message:
        language === "en"
          ? "Device is offline. Using offline data."
          : "Thiết bị đang ngoại tuyến. Đang dùng dữ liệu nội bộ.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch("/api/bridge/connect", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ language }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      status?: string;
      checkedAt?: string;
      capabilities?: Partial<BridgeCapabilities>;
      message?: string;
      errorCode?: string;
    } | null;

    if (!res.ok || !data?.ok || data.status !== "active") {
      return {
        status: "failed",
        capabilities: { gemini: false, googleSearch: false, urlContext: false },
        lastCheckedAt:
          typeof data?.checkedAt === "string" ? data.checkedAt : checkedAt,
        ...(typeof data?.errorCode === "string" && data.errorCode.trim()
          ? { errorCode: data.errorCode.trim() }
          : {}),
        message:
          typeof data?.message === "string" && data.message.trim()
            ? data.message.trim()
            : language === "en"
              ? "Could not activate the Google AI bridge right now. Staying on offline question combos."
              : "Chưa kích hoạt được cầu nối Google AI lúc này. Bạn tạm dùng tổ hợp câu hỏi trên máy nhé.",
      };
    }

    return {
      status: "active",
      capabilities: {
        gemini: Boolean(data.capabilities?.gemini ?? true),
        googleSearch: Boolean(data.capabilities?.googleSearch),
        urlContext: Boolean(data.capabilities?.urlContext),
      },
      lastCheckedAt:
        typeof data.checkedAt === "string" ? data.checkedAt : checkedAt,
      message:
        typeof data.message === "string" && data.message.trim()
          ? data.message.trim()
          : language === "en"
            ? "Google AI bridge is active."
            : "Đã kích hoạt cầu nối Google AI.",
    };
  } catch {
    return {
      status: "failed",
      capabilities: { gemini: false, googleSearch: false, urlContext: false },
      lastCheckedAt: checkedAt,
      message:
        language === "en"
          ? "Could not reach the server to activate the Google AI bridge."
          : "Chưa kết nối được máy chủ để kích hoạt cầu nối Google AI.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAutoNetworkWeather(
  language: "vi" | "en"
): Promise<RegionWeatherSnapshot | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return null;
  }
  const { tz, locale } = getBrowserTimezoneAndLocale();
  const params = new URLSearchParams({
    auto: "1",
    lang: language,
  });
  if (tz) params.set("tz", tz);
  if (locale) params.set("locale", locale);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`/api/weather?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RegionWeatherSnapshot;
    if (!data || !data.regionId) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function consultGeminiBridge(
  req: GeminiConsultRequest
): Promise<GeminiConsultResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, fallbackToLocal: true, errorCode: "offline" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch("/api/bridge/consult", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: req.query,
        language: req.language,
        chatHistory: req.chatHistory.slice(-10),
        selectedDocIds: req.selectedDocIds,
        weather: req.weather
          ? {
              regionId: req.weather.regionId,
              regionNameVi: req.weather.regionNameVi,
              regionNameEn: req.weather.regionNameEn,
              temperatureC: req.weather.temperatureC,
              humidityPct: req.weather.humidityPct,
              precipitationMm: req.weather.precipitationMm,
              windKmh: req.weather.windKmh,
              riskLevel: req.weather.riskLevel,
              fetchedAt: req.weather.fetchedAt,
              isSeasonalFallback: req.weather.isSeasonalFallback,
              plantingSuitabilityVi: req.weather.plantingSuitabilityVi,
              plantingSuitabilityEn: req.weather.plantingSuitabilityEn,
              locationSource: req.weather.locationSource,
            }
          : null,
        lastScan: req.lastScan
          ? {
              label: req.lastScan.label,
              name: req.lastScan.name,
              confidence: req.lastScan.confidence,
              status: req.lastScan.status,
              observations: req.lastScan.observations?.slice(0, 3) ?? [],
              followUpActionTitle: req.lastScan.followUpSummary?.actionTitle ?? "",
              followUpActionSummary:
                req.lastScan.followUpSummary?.actionSummary ?? "",
            }
          : null,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      answer?: unknown;
      citations?: unknown;
      webResults?: unknown;
      blockedBySafety?: unknown;
      usedGoogleSearch?: unknown;
      usedUrlContext?: unknown;
      usedExternalPlantLookup?: unknown;
      plantLabel?: unknown;
      toolStatus?: { googleSearch?: unknown; urlContext?: unknown };
      resolvedContextNote?: unknown;
      isYesNo?: unknown;
      fallbackToLocal?: unknown;
      errorCode?: unknown;
      error?: unknown;
    } | null;

    if (!res.ok || !data?.ok || typeof data.answer !== "string") {
      return {
        ok: false,
        fallbackToLocal: true,
        errorCode:
          typeof data?.errorCode === "string"
            ? data.errorCode
            : `http_${res.status}`,
        error: typeof data?.error === "string" ? data.error : undefined,
      };
    }

    const webResults = sanitizeWebResults(data.webResults);
    return {
      ok: true,
      answer: data.answer.trim(),
      citations: sanitizeCitations(data.citations),
      ...(webResults.length > 0 ? { webResults } : {}),
      blockedBySafety: Boolean(data.blockedBySafety),
      usedGoogleSearch: Boolean(data.usedGoogleSearch),
      usedUrlContext: Boolean(data.usedUrlContext),
      ...(data.usedExternalPlantLookup ? { usedExternalPlantLookup: true } : {}),
      ...(typeof data.plantLabel === "string" && data.plantLabel.trim()
        ? { plantLabel: data.plantLabel.trim() }
        : {}),
      ...(data.toolStatus
        ? {
            toolStatus: {
              googleSearch: Boolean(data.toolStatus.googleSearch),
              urlContext: Boolean(data.toolStatus.urlContext),
            },
          }
        : {}),
      ...(typeof data.resolvedContextNote === "string" &&
      data.resolvedContextNote.trim()
        ? { resolvedContextNote: data.resolvedContextNote.trim() }
        : {}),
      ...(typeof data.isYesNo === "boolean" ? { isYesNo: data.isYesNo } : {}),
      fallbackToLocal: false,
    };
  } catch {
    try {
      const localRes = await runLocalAiQuery({
        query: req.query,
        language: req.language,
        chatHistory: req.chatHistory,
        selectedDocIds: req.selectedDocIds,
        weather: req.weather,
        lastScan: req.lastScan,
      });
      return {
        ok: true,
        answer: localRes.text,
        citations: localRes.citations,
        blockedBySafety: localRes.safetyTriggered,
        usedGoogleSearch: false,
        usedUrlContext: false,
        fallbackToLocal: false,
      };
    } catch {
      return { ok: false, fallbackToLocal: true, errorCode: "network_error" };
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function consultExternalPlantReference(params: {
  query: string;
  language: "vi" | "en";
  chatHistory?: Array<{ role: "user" | "assistant"; text: string }>;
  allowGeneralLongan?: boolean;
  allowGeneralTopics?: boolean;
}): Promise<ExternalPlantReferenceResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, fallbackToLocal: true, errorCode: "offline" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch("/api/external/plant-reference", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: params.query,
        language: params.language,
        chatHistory: (params.chatHistory ?? []).slice(-6),
        ...(params.allowGeneralLongan ? { allowGeneralLongan: true } : {}),
        ...(params.allowGeneralTopics ? { allowGeneralTopics: true } : {}),
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      answer?: unknown;
      citations?: unknown;
      webResults?: unknown;
      blockedBySafety?: unknown;
      provider?: unknown;
      plantLabel?: unknown;
      notPlantTopic?: unknown;
      errorCode?: unknown;
    } | null;

    if (!res.ok || !data?.ok || typeof data.answer !== "string") {
      return {
        ok: false,
        fallbackToLocal: true,
        ...(data?.notPlantTopic ? { notPlantTopic: true } : {}),
        errorCode:
          typeof data?.errorCode === "string"
            ? data.errorCode
            : `http_${res.status}`,
      };
    }

    const provider =
      data.provider === "google_search" ||
      data.provider === "wikipedia" ||
      data.provider === "web_search" ||
      data.provider === "safety_guardrail"
        ? data.provider
        : "wikipedia";

    return {
      ok: true,
      answer: data.answer.trim(),
      citations: sanitizeCitations(data.citations),
      webResults: sanitizeWebResults(data.webResults),
      blockedBySafety: Boolean(data.blockedBySafety),
      provider,
      ...(typeof data.plantLabel === "string" && data.plantLabel.trim()
        ? { plantLabel: data.plantLabel.trim() }
        : {}),
    };
  } catch {
    return { ok: false, fallbackToLocal: true, errorCode: "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

export type TrainingStage =
  | "idle"
  | "selecting"
  | "generating"
  | "scoring"
  | "saving"
  | "done"
  | "error";

export interface SelfPlayBatchResult {
  ok: boolean;
  run?: TrainingRunSummary;
  acceptedRecords: LearnedKnowledgeRecord[];
  error?: string;
  errorCode?: string;
}

export async function runSelfPlayTrainingBatch(options: {
  language: "vi" | "en";
  count: number;
  devToken?: string;
  topicFilter?: KnowledgeCategory | "all";
  trigger: "auto_wifi" | "manual";
  onStage?: (stage: TrainingStage) => void;
}): Promise<SelfPlayBatchResult> {
  const { language, count, devToken, trigger, onStage } = options;
  const topicFilter = options.topicFilter ?? "all";
  const hasDevToken = Boolean(devToken && devToken.trim().length > 0);
  const { effectiveCount } = resolveTrainBatchTierLimit(hasDevToken, count);

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    onStage?.("error");
    return {
      ok: false,
      acceptedRecords: [],
      errorCode: "offline",
      error:
        language === "en"
          ? "Device is offline. Self-play training runs automatically when Wi-Fi returns."
          : "Thiết bị đang mất mạng. Hệ thống sẽ tự luyện tập khi có Wi-Fi trở lại.",
    };
  }

  onStage?.("selecting");
  const [gaps, existingEntries] = await Promise.all([
    listGapQuestions(),
    listLearnedEntries(),
  ]);
  const seeds = buildTrainingSeeds({
    count: effectiveCount,
    topicFilter,
    gapQuestions: gaps,
    existingEntries,
  });
  const existingTexts = existingEntries.map((e) => e.qVi);
  const avoidStems = existingTexts.slice(0, 30);

  onStage?.("generating");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (hasDevToken && devToken) {
      headers.Authorization = `Bearer ${devToken}`;
    }
    const res = await fetch("/api/bridge/train-batch", {
      method: "POST",
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        language,
        seeds,
        avoidStems,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      model?: string;
      totalGenerated?: number;
      rejectedSafety?: number;
      candidates?: Array<
        LearnedKnowledgeRecord & {
          seedOrigin?: "gap" | "matrix_8d";
          questionStyle?: TrainingQuestionStyle;
        }
      >;
      errorCode?: string;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok || !Array.isArray(data.candidates)) {
      if (trigger === "auto_wifi") {
        markAutoTrainCompleted();
      }
      onStage?.("error");
      return {
        ok: false,
        acceptedRecords: [],
        errorCode: data?.errorCode || `http_${res.status}`,
        error:
          data?.error ||
          (language === "en"
            ? "Could not generate a training batch right now."
            : "Chưa tạo được lô câu hỏi luyện tập lúc này."),
      };
    }

    onStage?.("scoring");
    const runningPool = [...existingTexts];
    const acceptedRecords: LearnedKnowledgeRecord[] = [];
    let rejectedSafety = Number(data.rejectedSafety ?? 0);
    let rejectedDuplicate = 0;
    let totalScoreSum = 0;

    for (const raw of data.candidates) {
      const rubric = scoreTrainingCandidate(
        {
          category: raw.category,
          qVi: raw.qVi,
          qEn: raw.qEn,
          aVi: raw.aVi,
          aEn: raw.aEn,
          synonyms: raw.synonyms,
          keywords: raw.keywords,
          questionStyle: raw.questionStyle,
        },
        runningPool
      );
      if (!rubric.safetyPassed) {
        rejectedSafety += 1;
        continue;
      }
      if (rubric.isDuplicate) {
        rejectedDuplicate += 1;
        continue;
      }

      runningPool.push(raw.qVi);
      totalScoreSum += rubric.total;
      acceptedRecords.push({
        ...raw,
        status: "pending",
        source: "gemini_bridge",
        seedOrigin: raw.seedOrigin ?? "matrix_8d",
        questionStyle: raw.questionStyle ?? "short_phone",
        rubricScore: {
          total: rubric.total,
          naturalness: rubric.naturalness,
          novelty: rubric.novelty,
          grounding: rubric.grounding,
          maxSimilarity: rubric.maxSimilarity,
          styleNotes: rubric.styleNotes,
        },
      });
    }

    onStage?.("saving");
    if (acceptedRecords.length > 0) {
      await saveBatchLearnedCandidates(acceptedRecords);
    }

    const run: TrainingRunSummary = {
      id: `run_${Date.now().toString(36)}`,
      ranAt: new Date().toISOString(),
      trigger,
      topicFilter,
      requested: seeds.length,
      accepted: acceptedRecords.length,
      rejectedSafety,
      rejectedDuplicate,
      avgScore:
        acceptedRecords.length > 0
          ? Math.round(totalScoreSum / acceptedRecords.length)
          : 0,
      model: data.model || "gemini-3.5-flash-lite",
    };
    saveTrainingRun(run);
    if (trigger === "auto_wifi") {
      markAutoTrainCompleted();
    }

    onStage?.("done");
    return {
      ok: true,
      run,
      acceptedRecords,
    };
  } catch {
    onStage?.("error");
    return {
      ok: false,
      acceptedRecords: [],
      errorCode: "network_error",
      error:
        language === "en"
          ? "Network interrupted during training batch. Local bank remains safe."
          : "Mạng bị ngắt khi đang luyện tập. Dữ liệu trên máy vẫn an toàn.",
    };
  } finally {
    clearTimeout(timer);
  }
}