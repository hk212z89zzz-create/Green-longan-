import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { ChatSidebar } from "@/src/components/ChatSidebar";
import { ChatView, type ChatViewHandle } from "@/src/components/ChatView";
import { ErrorBoundary } from "@/src/components/ErrorBoundary";
import {
  FieldJournalShell,
  type NotebookTabId,
} from "@/src/components/FieldJournalShell";
import type { GuidedTourMode } from "@/src/components/GuidedTourOverlay";
import { VarietiesPage } from "@/src/components/journal/VarietiesPage";
import { CareCalendarPage } from "@/src/components/journal/CareCalendarPage";
import { WitchesBroomGuidePage } from "@/src/components/journal/WitchesBroomGuidePage";
import { OrchardLogbookPage } from "@/src/components/journal/OrchardLogbookPage";
import { NotesSheetsStudioPage } from "@/src/components/journal/NotesSheetsStudioPage";
import { AboutJournalPage } from "@/src/components/journal/AboutJournalPage";
import {
  isSupportedDocumentFile,
} from "@/src/lib/documentReader";
import {
  loadUiScalePreset,
  loadWorkspaceDocuments,
  saveUiScalePreset,
} from "@/src/lib/workspaceStorage";
import { runAgentDataAlgorithms } from "@/src/shared/agentDataEngine";
import {
  resolveEffectiveUiScale,
  type UiScalePreset,
} from "@/src/shared/workspaceDocs";
import { autoLearnAndBranchQuery } from "@/src/lib/learnedKnowledgeDb";

const AnonymousSharingInfoModal = lazy(() =>
  import("@/src/components/AnonymousSharingInfoModal").then((m) => ({
    default: m.AnonymousSharingInfoModal,
  }))
);
const DeveloperModeModal = lazy(() =>
  import("@/src/components/DeveloperModeModal").then((m) => ({
    default: m.DeveloperModeModal,
  }))
);
const DevToolsModal = lazy(() =>
  import("@/src/components/DevToolsModal").then((m) => ({
    default: m.DevToolsModal,
  }))
);
const DevThreeStepPhotoModal = lazy(() =>
  import("@/src/components/DevThreeStepPhotoModal").then((m) => ({
    default: m.DevThreeStepPhotoModal,
  }))
);
const FaqBankModal = lazy(() =>
  import("@/src/components/FaqBankModal").then((m) => ({
    default: m.FaqBankModal,
  }))
);
const GuidedTourOverlay = lazy(() =>
  import("@/src/components/GuidedTourOverlay").then((m) => ({
    default: m.GuidedTourOverlay,
  }))
);
const LiveCameraModal = lazy(() =>
  import("@/src/components/LiveCameraModal").then((m) => ({
    default: m.LiveCameraModal,
  }))
);
const ReportRatingModal = lazy(() =>
  import("@/src/components/ReportRatingModal").then((m) => ({
    default: m.ReportRatingModal,
  }))
);
const TrainingHubModal = lazy(() =>
  import("@/src/components/TrainingHubModal").then((m) => ({
    default: m.TrainingHubModal,
  }))
);
const TrainingStudioModal = lazy(() =>
  import("@/src/components/TrainingStudioModal").then((m) => ({
    default: m.TrainingStudioModal,
  }))
);
const BasicTrainingCenterModal = lazy(() =>
  import("@/src/components/BasicTrainingCenterModal").then((m) => ({
    default: m.BasicTrainingCenterModal,
  }))
);
import {
  PermissionPromptCard,
  type PermissionDialogState,
} from "@/src/components/PermissionPromptCard";
import { findBestFaqMatchesAsync } from "@/src/lib/faqBank";
import {
  INITIAL_BRIDGE_STATE,
  connectGoogleBridge,
  consultExternalPlantReference,
  consultGeminiBridge,
  fetchAutoNetworkWeather,
  runSelfPlayTrainingBatch,
  type BridgeConnectionState,
} from "@/src/lib/geminiBridgeClient";
import {
  readAutoBridgeNetworkState,
  subscribeAutoBridgeNetwork,
} from "@/src/lib/wifiBridgeMonitor";
import {
  AUTO_BRIDGE_MAX_RETRIES,
  AUTO_BRIDGE_RETRY_DELAY_MS,
  AUTO_TRAIN_COOLDOWN_MS,
  type AutoBridgeNetworkState,
} from "@/src/shared/selfPlayTrainer";
import {
  countPendingLearnedEntries,
  getAutoBridgePreference,
  getAutoTrainLastRunAt,
  hydrateLocalAiFromLearnedStore,
  saveLearnedEntry,
  setAutoBridgePreference,
} from "@/src/lib/learnedKnowledgeDb";
import { explainLocalScan, runLocalAiQuery } from "@/src/lib/localAiEngine";
import {
  extractOrchardTreeTarget,
  runAgentReasoningLoop,
  type AgentTaskCheckpoint,
  type OrchardTreeLogEntry,
} from "@/src/shared/agentCore";
import {
  createOrUpdateAgentTask,
  deleteTreeObservation,
  listPendingAgentTasks,
  listTreeHistory,
  saveTreeObservation,
  updateAgentTaskStatus,
} from "@/src/lib/orchardMemoryDb";
import type {
  CareStageGuide,
  LonganCultivarProfile,
} from "@/src/shared/longanJournal";
import { detectConversationalIntent } from "@/src/shared/crossLangIntent";
import { classifyPlantTopic } from "@/src/shared/plantScope";
import {
  checkSafetyGuardrail,
  getNeutralInteractiveScanBaseline,
} from "@/src/shared/knowledgeCore";
import type { FarmerSample } from "@/src/lib/farmerSamples";
import { getTranslations } from "@/src/lib/i18n";
import {
  prepareImageFromFile,
  prepareImageFromUrl,
  type PreparedImage,
} from "@/src/lib/imageUtils";
import {
  clearChatHistory,
  compactMessagesForStorage,
  createChatThread,
  createDefaultThreadContext,
  deriveThreadTitle,
  loadActiveThreadId,
  loadChatThreads,
  loadGuidedTourDone,
  loadLanguage,
  loadPermissionPromptSeen,
  loadShareConsent,
  loadSidebarCollapsed,
  saveActiveThreadId,
  saveChatHistory,
  saveChatThreads,
  saveGuidedTourDone,
  saveLanguage,
  savePermissionPromptSeen,
  saveShareConsent,
  saveSidebarCollapsed,
  type AppLanguage,
  type ChatThread,
  type PermissionKind,
} from "@/src/lib/storage";
import {
  DEFAULT_CONF_THRESHOLD,
  evaluateFollowUp,
  formatPercent,
  isActiveClassKey,
  parseStemFilename,
  type ActiveClassKey,
  type ChatMessage,
  type CrossCheckResult,
  type EngineMode,
  type FollowUpAnswers,
  type ScanResult,
} from "@/src/shared/longan";
import { stripDiacritics } from "@/src/shared/textUtils";
import {
  formatWebCommandNotice,
  type WebCommand,
} from "@/src/shared/webCommands";
import { planContextualCommands } from "@/src/shared/commandContextEngine";
import {
  type RegionWeatherSnapshot,
  type SourceCitation,
  type ThreadReferenceContext,
} from "@/src/shared/references";
import { SourcesContextSheet } from "@/src/components/SourcesContextSheet";
import { CitationPreviewModal } from "@/src/components/CitationPreviewModal";
import {
  STEM_VARIETY_TRACKS,
  createEmptyVarietyCounts,
  type StemBucketKey,
  type StemProgressState,
  type StemVarietyCode,
} from "@/src/shared/stem";
import {
  createInitialStemProgress,
  getVarietyTotals,
  loadStemProgress,
  saveStemProgress,
  updateVarietyBucket,
} from "@/src/lib/stemProgress";
import type {
  DevThreeStepCompleteSummary,
  DevThreeStepPhotoItem,
} from "@/src/components/DevThreeStepPhotoModal";

function LazyModalFallback({ language }: { language: AppLanguage }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241E]/25"
    >
      <div className="rounded-xl border border-[#DDD5C5] bg-white px-4 py-2.5 text-sm font-medium text-[#1F241E]">
        {language === "en" ? "Loading..." : "Đang mở..."}
      </div>
    </div>
  );
}

function resolveInitialLanguage(): AppLanguage {
  if (typeof window !== "undefined") {
    const paramLang = new URLSearchParams(window.location.search).get("lang");
    if (paramLang === "en" || paramLang === "vi") {
      return paramLang;
    }
  }
  return loadLanguage();
}

export default function App() {
  const [faqModalOpen, setFaqModalOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    return params.get("faq") === "1";
  });
  const [trainingHubOpen, setTrainingHubOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [sharingInfoOpen, setSharingInfoOpen] = useState(false);
  const [trainingImageCount, setTrainingImageCount] = useState<number>(0);
  const [stemProgress, setStemProgress] = useState<StemProgressState>(() =>
    loadStemProgress()
  );
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadSidebarCollapsed()
  );
  const [aiHelperOpen, setAiHelperOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const pathname = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "broom") return false;
    return (
      params.get("guide") === "1" ||
      params.get("tab") === "chat" ||
      pathname === "/de-dung" ||
      pathname.startsWith("/de-dung/")
    );
  });
  const [aiHelperExpanded, setAiHelperExpanded] = useState(false);
  const [uiScalePreset, setUiScalePreset] = useState<UiScalePreset>(() =>
    loadUiScalePreset()
  );
  const [effectiveScalePct, setEffectiveScalePct] = useState<number>(() =>
    resolveEffectiveUiScale(
      loadUiScalePreset(),
      typeof window !== "undefined" ? window.innerWidth : 1280,
      typeof window !== "undefined" ? window.innerHeight : 800
    )
  );
  const [guideMode, setGuideMode] = useState<GuidedTourMode>(() => {
    if (typeof window === "undefined") return "closed";
    const pathname = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (params.get("guide") === "1") return "welcome";
    const isEasyRoute =
      pathname === "/de-dung" || pathname.startsWith("/de-dung/");
    if (!isEasyRoute) return "closed";
    return loadGuidedTourDone() ? "closed" : "welcome";
  });
  const [activeNotebookTab, setActiveNotebookTab] = useState<NotebookTabId>(
    () => {
      if (typeof window === "undefined") return "varieties";
      const pathname = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (
        params.get("guide") === "1" ||
        params.get("tab") === "chat" ||
        params.get("tab") === "broom" ||
        pathname === "/de-dung" ||
        pathname.startsWith("/de-dung/")
      ) {
        return "witches_broom";
      }
      if (params.get("tab") === "care") return "care";
      if (params.get("tab") === "logbook") return "orchard_log";
      if (params.get("tab") === "notes") return "notes_editor";
      if (params.get("tab") === "sheets" || params.get("tab") === "workspace") {
        return "spreadsheets";
      }
      if (
        params.get("tab") === "about" ||
        pathname === "/gioi-thieu" ||
        pathname.startsWith("/gioi-thieu/") ||
        pathname === "/showcase" ||
        pathname.startsWith("/showcase/")
      ) {
        return "about";
      }
      return "varieties";
    }
  );
  const [prefillOrchardVariety, setPrefillOrchardVariety] = useState<
    string | null
  >(null);
  const [hasUnreadChatOrScan, setHasUnreadChatOrScan] = useState(false);
  const [guideStepIndex, setGuideStepIndex] = useState<number>(0);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devToolsOpen, setDevToolsOpen] = useState(false);
  const [pendingThreeStep, setPendingThreeStep] = useState<{
    items: DevThreeStepPhotoItem[];
    origin: "chat" | "devtools";
    preparedChatImg?: PreparedImage;
    originalFileName?: string;
  } | null>(null);
  const [threeStepNotice, setThreeStepNotice] = useState<string | null>(null);
  const [language, setLanguage] = useState<AppLanguage>(() =>
    resolveInitialLanguage()
  );

  // Held strictly in React memory (never persisted to localStorage/sessionStorage).
  const [devToken, setDevToken] = useState<string | null>(null);
  const [permissionDialog, setPermissionDialog] =
    useState<PermissionDialogState | null>(null);

  const [consentEnabled, setConsentEnabled] = useState<boolean>(() =>
    loadShareConsent()
  );

  const [localModelName, setLocalModelName] = useState<string | null>(null);
  const [localModelLoading, setLocalModelLoading] = useState(false);
  const [localModelError, setLocalModelError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState<number>(DEFAULT_CONF_THRESHOLD);
  const [bridgeState, setBridgeState] =
    useState<BridgeConnectionState>(INITIAL_BRIDGE_STATE);
  const [trainingStudioOpen, setTrainingStudioOpen] = useState(false);
  const [trainingCenterOpen, setTrainingCenterOpen] = useState(false);
  const [trainingCenterTab, setTrainingCenterTab] = useState<
    "selfplay" | "teach" | "vision"
  >("selfplay");
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [autoBridgeEnabled, setAutoBridgeEnabled] = useState<boolean>(() =>
    getAutoBridgePreference()
  );
  const [networkState, setNetworkState] = useState<AutoBridgeNetworkState>(() =>
    readAutoBridgeNetworkState(getAutoBridgePreference())
  );
  const [backgroundTraining, setBackgroundTraining] = useState(false);
  const [lastBackgroundNotice, setLastBackgroundNotice] = useState<string | null>(
    null
  );
  const autoConnectKeyRef = useRef<string>("");
  const autoRetryTimerRef = useRef<number | null>(null);
  const autoRetryCountRef = useRef<number>(0);
  const autoTrainInFlightRef = useRef(false);
  const sendInFlightRef = useRef(false);
  const consecutiveBridgeFailuresRef = useRef(0);
  const [pendingClearChatConfirm, setPendingClearChatConfirm] = useState(false);
  const [sourcesSheetOpen, setSourcesSheetOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState<SourceCitation | null>(
    null
  );
  const [weatherCache, setWeatherCache] = useState<
    Record<string, RegionWeatherSnapshot>
  >({});
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [testerImageCount, setTesterImageCount] = useState<number>(0);

  const [chatContextResult, setChatContextResult] = useState<ScanResult | null>(
    null
  );
  const [crossCheckingMsgId, setCrossCheckingMsgId] = useState<string | null>(
    null
  );
  const [crossCheckErrors, setCrossCheckErrors] = useState<
    Record<string, string>
  >({});

  const followUpTimersRef = useRef<Map<string, number>>(new Map());
  const chatScanMetaRef = useRef<
    Map<string, { img: PreparedImage; docId: string | null; isSample: boolean }>
  >(new Map());

  const [initialChatBoot] = useState<{
    threads: ChatThread[];
    activeId: string;
  }>(() => {
    const initialLang = resolveInitialLanguage();
    const existing = loadChatThreads(initialLang);
    if (existing.length > 0) {
      const savedActive = loadActiveThreadId();
      const matched = existing.find((t) => t.id === savedActive);
      const chosen = matched ?? existing[0];
      if (chosen) {
        return { threads: existing, activeId: chosen.id };
      }
    }
    const fresh = createChatThread(initialLang);
    return { threads: [fresh], activeId: fresh.id };
  });

  const [threads, setThreads] = useState<ChatThread[]>(initialChatBoot.threads);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialChatBoot.activeId
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const found = initialChatBoot.threads.find(
      (t) => t.id === initialChatBoot.activeId
    );
    return found ? found.messages : [];
  });
  const messagesThreadIdRef = useRef<string>(initialChatBoot.activeId);

  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [orchardTreeLogs, setOrchardTreeLogs] = useState<OrchardTreeLogEntry[]>(
    []
  );
  const [pendingAgentTasks, setPendingAgentTasks] = useState<
    AgentTaskCheckpoint[]
  >([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCamInputRef = useRef<HTMLInputElement>(null);
  const chatViewRef = useRef<ChatViewHandle>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([listTreeHistory(), listPendingAgentTasks()])
      .then(([trees, tasks]) => {
        if (!active) return;
        setOrchardTreeLogs(trees);
        setPendingAgentTasks(tasks);
      })
      .catch(() => {
        // Non-blocking orchard memory hydration.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!consentEnabled) return;
    const timer = window.setTimeout(() => {
      void import("@/src/lib/firebase").then((m) => m.testConnection());
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [consentEnabled]);

  useEffect(() => {
    saveActiveThreadId(activeThreadId);
  }, [activeThreadId]);

  useEffect(() => {
    saveStemProgress(stemProgress);
  }, [stemProgress]);

  useEffect(() => {
    saveSidebarCollapsed(sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    const applyScale = () => {
      const nextPct = resolveEffectiveUiScale(
        uiScalePreset,
        window.innerWidth,
        window.innerHeight
      );
      setEffectiveScalePct(nextPct);
      document.documentElement.style.fontSize = `${((16 * nextPct) / 100).toFixed(2)}px`;
      document.documentElement.style.setProperty(
        "--ui-scale",
        String(nextPct / 100)
      );
    };
    applyScale();
    saveUiScalePreset(uiScalePreset);
    window.addEventListener("resize", applyScale);
    return () => {
      window.removeEventListener("resize", applyScale);
    };
  }, [uiScalePreset]);

  useEffect(() => {
    if (!devToken) return;
    let active = true;
    void import("@/src/lib/trainingDb")
      .then((m) => m.countTrainingImages())
      .then((count) => {
        if (active) setTrainingImageCount(count);
      });
    return () => {
      active = false;
    };
  }, [devToken]);

  useEffect(() => {
    if (messagesThreadIdRef.current !== activeThreadId) return;
    const compact = compactMessagesForStorage(messages);
    const derivedTitle = deriveThreadTitle(compact, language);
    const hasPhoto = compact.some((m) => Boolean(m.hasPhoto));
    const latestTime = compact[compact.length - 1]?.createdAt;

    saveChatHistory(messages);
    setThreads((prev) => {
      const exists = prev.some((t) => t.id === activeThreadId);
      let next: ChatThread[];
      if (exists) {
        next = prev.map((t) =>
          t.id === activeThreadId
            ? {
                ...t,
                title: derivedTitle,
                hasPhoto: Boolean(t.hasPhoto) || hasPhoto,
                updatedAt: latestTime ?? t.updatedAt,
                messages: compact,
              }
            : t
        );
      } else {
        next = [
          {
            id: activeThreadId,
            title: derivedTitle,
            hasPhoto,
            updatedAt: latestTime ?? new Date().toISOString(),
            messages: compact,
          },
          ...prev,
        ];
      }
      saveChatThreads(next);
      return next;
    });
  }, [messages, activeThreadId, language]);

  useEffect(() => {
    if (!devToken) return;
    let active = true;
    void import("@/src/lib/testerLibraryDb")
      .then((m) => m.countTesterImages())
      .then((count) => {
        if (active) setTesterImageCount(count);
      });
    return () => {
      active = false;
    };
  }, [devToken]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void import("@/src/lib/learnedKnowledgeDb")
        .then(async (m) => {
          await m.hydrateLocalAiFromLearnedStore();
          if (!cancelled) {
            const pending = await m.countPendingLearnedEntries();
            setPendingReviewCount(pending);
          }
        })
        .catch(() => {
          // Non-blocking optional learned-knowledge hydration.
        });

      void import("@/src/lib/tfjsClassifier")
        .then(async (m) => {
          const pub = await m.tryAutoLoadPublicModel();
          if (pub) return pub;
          return m.tryActivateTrainedModel();
        })
        .then((loaded) => {
          if (!cancelled && loaded) {
            setLocalModelName(loaded.sourceName);
            if (
              typeof loaded.labels.threshold === "number" &&
              loaded.labels.threshold >= 0.5 &&
              loaded.labels.threshold <= 0.95
            ) {
              setThreshold(Number(loaded.labels.threshold.toFixed(2)));
            }
          }
        })
        .catch(() => {
          // Ignore optional public/trained local model probe failures.
        });
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const timers = followUpTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const handleChangeLanguage = (next: AppLanguage) => {
    setLanguage(next);
    saveLanguage(next);
  };

  // Subscribe to browser Wi-Fi / online changes (smart fallback on Safari).
  useEffect(() => {
    return subscribeAutoBridgeNetwork(autoBridgeEnabled, (next) => {
      setNetworkState(next);
    });
  }, [autoBridgeEnabled]);

  // Auto-activate Google AI bridge when Wi-Fi (or online fallback) is eligible.
  const bridgeStatusRef = useRef<BridgeConnectionState["status"]>(bridgeState.status);
  bridgeStatusRef.current = bridgeState.status;
  const connectSeqRef = useRef<number>(0);
  const languageRef = useRef<AppLanguage>(language);
  languageRef.current = language;
  const lastExecutedCommandRef = useRef<WebCommand | null>(null);

  const refreshPendingReviewCount = useCallback(async () => {
    try {
      const pending = await countPendingLearnedEntries();
      setPendingReviewCount(pending);
    } catch {
      // Ignore storage read errors cleanly.
    }
  }, []);

  const clearAutoRetryTimer = useCallback(() => {
    if (autoRetryTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!autoBridgeEnabled || !networkState.eligible) {
      autoConnectKeyRef.current = "";
      autoRetryCountRef.current = 0;
      clearAutoRetryTimer();
      connectSeqRef.current += 1;
      if (
        bridgeStatusRef.current === "active" ||
        bridgeStatusRef.current === "failed" ||
        bridgeStatusRef.current === "connecting"
      ) {
        setBridgeState(INITIAL_BRIDGE_STATE);
      }
      return;
    }

    const connectKey = `${networkState.connectionKind}:${networkState.reasonCode}`;
    if (
      bridgeStatusRef.current === "active" ||
      bridgeStatusRef.current === "connecting" ||
      autoConnectKeyRef.current === connectKey
    ) {
      return;
    }

    autoConnectKeyRef.current = connectKey;
    autoRetryCountRef.current = 0;
    clearAutoRetryTimer();

    const attemptAutoConnect = () => {
      const seq = ++connectSeqRef.current;
      const lang = languageRef.current;
      setBridgeState({
        status: "connecting",
        capabilities: { gemini: false, googleSearch: false, urlContext: false },
        lastCheckedAt: new Date().toISOString(),
        message:
          lang === "en"
            ? `Auto-connecting Google AI (${networkState.labelEn})…`
            : `Đang tự kết nối Google AI (${networkState.labelVi})…`,
      });

      void connectGoogleBridge(lang).then((res) => {
        if (connectSeqRef.current !== seq) return;
        setBridgeState(res);
        if (res.status === "active") {
          autoRetryCountRef.current = 0;
          clearAutoRetryTimer();
          return;
        }
        const transient =
          res.errorCode !== "gemini_key_missing" &&
          res.errorCode !== "daily_quota_reached";
        if (
          transient &&
          autoRetryCountRef.current < AUTO_BRIDGE_MAX_RETRIES &&
          typeof window !== "undefined"
        ) {
          autoRetryCountRef.current += 1;
          autoRetryTimerRef.current = window.setTimeout(() => {
            autoRetryTimerRef.current = null;
            if (bridgeStatusRef.current === "failed") {
              attemptAutoConnect();
            }
          }, AUTO_BRIDGE_RETRY_DELAY_MS);
        }
      });
    };

    attemptAutoConnect();
    return () => {
      clearAutoRetryTimer();
    };
  }, [
    autoBridgeEnabled,
    clearAutoRetryTimer,
    networkState.eligible,
    networkState.connectionKind,
    networkState.reasonCode,
    networkState.labelEn,
    networkState.labelVi,
  ]);

  // Gentle background Self-Play Q&A batch when Wi-Fi bridge is active & cooldown elapsed.
  // All users can run basic batches (max 3/5); candidates always enter Pending Quick Review.
  useEffect(() => {
    if (
      bridgeState.status !== "active" ||
      !autoBridgeEnabled ||
      !networkState.eligible ||
      typeof document === "undefined"
    ) {
      return;
    }
    const maybeRunGentleBatch = () => {
      if (
        document.visibilityState !== "visible" ||
        autoTrainInFlightRef.current
      ) {
        return;
      }
      if (Date.now() - getAutoTrainLastRunAt() < AUTO_TRAIN_COOLDOWN_MS) {
        return;
      }
      autoTrainInFlightRef.current = true;
      setBackgroundTraining(true);
      void runSelfPlayTrainingBatch({
        language,
        count: 3,
        ...(devToken ? { devToken } : {}),
        topicFilter: "all",
        trigger: "auto_wifi",
      })
        .then((res) => {
          if (res.ok && res.run && res.run.accepted > 0) {
            void refreshPendingReviewCount();
            setLastBackgroundNotice(
              language === "en"
                ? `Auto Wi-Fi batch added ${res.run.accepted} scored draft(s) waiting for quick review (avg ${res.run.avgScore}/100).`
                : `Lượt tự luyện trên Wi-Fi đã thêm ${res.run.accepted} bản nháp chờ duyệt nhanh (điểm TB ${res.run.avgScore}/100).`
            );
          }
        })
        .finally(() => {
          autoTrainInFlightRef.current = false;
          setBackgroundTraining(false);
        });
    };

    const timer = window.setTimeout(maybeRunGentleBatch, 8000);
    document.addEventListener("visibilitychange", maybeRunGentleBatch);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", maybeRunGentleBatch);
    };
  }, [
    devToken,
    bridgeState.status,
    autoBridgeEnabled,
    networkState.eligible,
    language,
    refreshPendingReviewCount,
  ]);

  const handleToggleAutoBridge = useCallback(
    (next: boolean) => {
      setAutoBridgePreference(next);
      setAutoBridgeEnabled(next);
      autoConnectKeyRef.current = "";
      autoRetryCountRef.current = 0;
      clearAutoRetryTimer();
      connectSeqRef.current += 1;
      if (!next) {
        setBridgeState(INITIAL_BRIDGE_STATE);
      }
    },
    [clearAutoRetryTimer]
  );

  const handleToggleBridge = useCallback(async () => {
    if (bridgeState.status === "connecting") return;
    if (bridgeState.status === "active") {
      setAutoBridgePreference(false);
      setAutoBridgeEnabled(false);
      autoConnectKeyRef.current = "";
      connectSeqRef.current += 1;
      setBridgeState(INITIAL_BRIDGE_STATE);
      return;
    }
    const connectKey = `${networkState.connectionKind}:${networkState.reasonCode}`;
    setAutoBridgePreference(true);
    setAutoBridgeEnabled(true);
    autoConnectKeyRef.current = connectKey;
    const seq = ++connectSeqRef.current;
    setBridgeState({
      status: "connecting",
      capabilities: { gemini: false, googleSearch: false, urlContext: false },
      lastCheckedAt: new Date().toISOString(),
      message:
        language === "en"
          ? "Connecting to Google AI bridge…"
          : "Đang kết nối cầu nối Google AI…",
    });
    const nextState = await connectGoogleBridge(language);
    if (connectSeqRef.current === seq) {
      setBridgeState(nextState);
    }
  }, [bridgeState.status, language, networkState.connectionKind, networkState.reasonCode]);

  const handleChangeEngineMode = (next: EngineMode) => {
    if (next === "local" || next === "cloud") {
      setBridgeState(INITIAL_BRIDGE_STATE);
    }
  };

  const handleOpenGuide = useCallback(() => {
    setFaqModalOpen(false);
    setSharingInfoOpen(false);
    setCameraModalOpen(false);
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    setGuideStepIndex(0);
    setGuideMode("welcome");
  }, []);

  const handleStartGuide = useCallback(() => {
    setGuideStepIndex(0);
    setGuideMode("active");
  }, []);

  const handleCloseGuide = useCallback((dontShowAgain: boolean) => {
    if (dontShowAgain) {
      saveGuidedTourDone(true);
    }
    setGuideMode("closed");
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarMobileOpen(false);
    }
  }, []);

  const handleGuideSidebarState = useCallback((needsSidebar: boolean) => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 768) {
      setSidebarMobileOpen(needsSidebar);
    } else if (needsSidebar) {
      setSidebarCollapsed(false);
    }
  }, []);

  const handleDevLogout = () => {
    const token = devToken;
    setDevToken(null);
    setDevToolsOpen(false);
    setTrainingHubOpen(false);
    setTrainingStudioOpen(false);
    setPendingThreeStep(null);
    if (token) {
      void fetch("/api/dev/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Ignore network errors on logout cleanup.
      });
    }
  };

  const handleOpenDevWorkbench = () => {
    setDevModalOpen(false);
    setDevToolsOpen(true);
  };

  const handleRequestCameraOpen = () => {
    // Open live camera modal directly on click so getUserMedia stays tied to user gesture.
    savePermissionPromptSeen("camera");
    setCameraModalOpen(true);
  };

  const handleRequestFileOpen = () => {
    // Open file picker directly without capture attribute so users always pick from files.
    savePermissionPromptSeen("photos");
    fileInputRef.current?.click();
  };

  const handleRequestMicPermission = () => {
    if (loadPermissionPromptSeen("microphone")) {
      chatViewRef.current?.startVoiceRecognition();
      return;
    }
    setPermissionDialog({ kind: "microphone", mode: "ask" });
  };

  const activeThreadObj = threads.find((t) => t.id === activeThreadId);
  const activeThreadContext: ThreadReferenceContext =
    activeThreadObj?.context ?? createDefaultThreadContext();
  const activeRegionWeather = weatherCache[activeThreadContext.regionId] ?? null;

  const updateActiveThreadContext = (
    updater: (prev: ThreadReferenceContext) => ThreadReferenceContext
  ) => {
    setThreads((prev) => {
      const next = prev.map((t) =>
        t.id === activeThreadId
          ? { ...t, context: updater(t.context ?? createDefaultThreadContext()) }
          : t
      );
      saveChatThreads(next);
      return next;
    });
  };

  const fetchRegionWeather = async (regionId: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(
        `/api/weather?regionId=${encodeURIComponent(regionId)}&lang=${language}`
      );
      if (!res.ok) {
        throw new Error(
          language === "en"
            ? "Could not load weather right now."
            : "Chưa lấy được thời tiết lúc này."
        );
      }
      const data = (await res.json()) as RegionWeatherSnapshot;
      if (data && data.regionId) {
        setWeatherCache((prev) => ({ ...prev, [data.regionId]: data }));
      }
    } catch (err) {
      setWeatherError(
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not load weather right now."
            : "Chưa lấy được thời tiết lúc này."
      );
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleAutoDetectLocationWeather = useCallback(async (): Promise<RegionWeatherSnapshot | null> => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const snap = await fetchAutoNetworkWeather(language);
      if (!snap) {
        setWeatherError(
          language === "en"
            ? "Could not auto-detect weather via network right now. You can select a province manually."
            : "Chưa tự đoán được vị trí qua mạng lúc này. Bạn có thể chọn tỉnh thủ công nhé."
        );
        return null;
      }
      setWeatherCache((prev) => ({ ...prev, [snap.regionId]: snap }));
      setThreads((prev) => {
        const next = prev.map((t) =>
          t.id === activeThreadId
            ? {
                ...t,
                context: {
                  ...(t.context ?? createDefaultThreadContext()),
                  regionId: snap.regionId,
                  includeWeather: true,
                },
              }
            : t
        );
        saveChatThreads(next);
        return next;
      });
      return snap;
    } finally {
      setWeatherLoading(false);
    }
  }, [activeThreadId, language]);

  const handleRequestLocationWeather = () => {
    void handleAutoDetectLocationWeather();
  };

  const handleToggleRefDoc = (docId: string) => {
    updateActiveThreadContext((prev) => {
      const exists = prev.selectedDocIds.includes(docId);
      const nextIds = exists
        ? prev.selectedDocIds.filter((id) => id !== docId)
        : [...prev.selectedDocIds, docId];
      return { ...prev, selectedDocIds: nextIds };
    });
  };

  const handleChangeRefRegion = (regionId: string) => {
    updateActiveThreadContext((prev) => ({ ...prev, regionId }));
    if (activeThreadContext.includeWeather && !weatherCache[regionId]) {
      void fetchRegionWeather(regionId);
    }
  };

  const handleToggleIncludeWeather = (include: boolean) => {
    updateActiveThreadContext((prev) => ({ ...prev, includeWeather: include }));
    if (include && !weatherCache[activeThreadContext.regionId]) {
      void fetchRegionWeather(activeThreadContext.regionId);
    }
  };

  const handlePermissionConfirm = (kind: PermissionKind) => {
    savePermissionPromptSeen(kind);
    setPermissionDialog(null);
    if (kind === "microphone") {
      chatViewRef.current?.startVoiceRecognition();
    } else if (kind === "camera") {
      setCameraModalOpen(true);
    } else if (kind === "location") {
      void handleAutoDetectLocationWeather();
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleToggleConsent = (next: boolean) => {
    setConsentEnabled(next);
    saveShareConsent(next);
  };

  const handleLoadLocalModelFiles = async (files: FileList) => {
    setLocalModelLoading(true);
    setLocalModelError(null);
    try {
      const { loadLocalModelFromFiles } = await import(
        "@/src/lib/tfjsClassifier"
      );
      const loaded = await loadLocalModelFromFiles(files);
      setLocalModelName(loaded.sourceName);
      if (
        typeof loaded.labels.threshold === "number" &&
        loaded.labels.threshold >= 0.5 &&
        loaded.labels.threshold <= 0.95
      ) {
        setThreshold(Number(loaded.labels.threshold.toFixed(2)));
      }
    } catch (err) {
      setLocalModelError(
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not load the model from the selected files."
            : "Không nạp được mô hình từ các tệp đã chọn."
      );
    } finally {
      setLocalModelLoading(false);
    }
  };

  const handleUnloadLocalModel = () => {
    void import("@/src/lib/tfjsClassifier").then((m) =>
      m.clearLoadedLocalModel()
    );
    setLocalModelName(null);
    setLocalModelError(null);
  };

  const buildChatContextForAnalyze = (sourceMessages: ChatMessage[]) =>
    sourceMessages
      .filter(
        (m) => !m.scanLoading && !m.scanError && m.text.trim().length > 0
      )
      .slice(-12)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 400),
      }));

  const classifyImageShared = async (
    img: PreparedImage,
    fileName: string,
    chatContext: Array<{ role: "user" | "assistant"; text: string }> = []
  ): Promise<ScanResult> => {
    const parsedStem = parseStemFilename(fileName);
    const weatherForExplain = activeThreadContext.includeWeather
      ? activeRegionWeather
      : null;

    {
      const tfjs = await import("@/src/lib/tfjsClassifier");
      if (tfjs.getLoadedLocalModel()) {
        const localRes = await tfjs.classifyWithLocalModel(
          img.previewDataUrl,
          threshold,
          language
        );
        const safeLocalLabel: ActiveClassKey = isActiveClassKey(localRes.label)
          ? localRes.label
          : "khong_phai_la_nhan";
        const explained = explainLocalScan({
          language,
          label: safeLocalLabel,
          confidence: localRes.confidence,
          status: localRes.status,
          observations: localRes.observations,
          hasChatContext: chatContext.length > 0,
          selectedDocIds: activeThreadContext.selectedDocIds,
          weather: weatherForExplain,
        });
        return {
          id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
          imageThumb: img.thumbDataUrl,
          fileName,
          label: localRes.label,
          name: localRes.name,
          confidence: localRes.confidence,
          status: localRes.status,
          message: localRes.message,
          observations: localRes.observations,
          top3: localRes.top3,
          probs: localRes.probs,
          stemInfo: parsedStem,
          source: "mobilenet_tfjs",
          contextUsed: chatContext.length > 0,
          contextSummary:
            chatContext.length > 0
              ? language === "en"
                ? `Reviewed with ${chatContext.length} recent note(s) in chat.`
                : `Đã đối chiếu cùng ${chatContext.length} tin nhắn gần nhất.`
              : "",
          detailedExplanation: explained.explanation,
          citations: explained.citations,
        };
      }
    }

    const baseline = getNeutralInteractiveScanBaseline(language);
    const explained = explainLocalScan({
      language,
      label: baseline.label,
      confidence: baseline.confidence,
      status: baseline.status,
      observations: baseline.observations,
      hasChatContext: chatContext.length > 0,
      selectedDocIds: activeThreadContext.selectedDocIds,
      weather: weatherForExplain,
    });
    return {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      imageThumb: img.thumbDataUrl,
      fileName,
      label: baseline.label,
      name: baseline.name,
      confidence: baseline.confidence,
      status: baseline.status,
      message: baseline.message,
      observations: baseline.observations,
      top3: baseline.top3,
      probs: baseline.probs,
      stemInfo: parsedStem,
      source: "mobilenet_tfjs",
      contextUsed: chatContext.length > 0,
      contextSummary:
        chatContext.length > 0
          ? language === "en"
            ? `Reviewed with ${chatContext.length} recent note(s) in chat.`
            : `Đã đối chiếu cùng ${chatContext.length} tin nhắn gần nhất.`
          : "",
      detailedExplanation: explained.explanation,
      citations: explained.citations,
    };
  };

  const uploadChatScan = async (
    msgId: string,
    scan: ScanResult,
    img: PreparedImage,
    isSample: boolean
  ) => {
    if (isSample) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, uploadState: { status: "skipped_sample" } }
            : m
        )
      );
      return;
    }

    if (!consentEnabled) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, uploadState: { status: "skipped_opt_out" } }
            : m
        )
      );
      return;
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, uploadState: { status: "uploading" } } : m
      )
    );

    try {
      const { submitScreeningContribution } = await import(
        "@/src/lib/submissions"
      );
      const id = await submitScreeningContribution({
        submissionKind: "initial",
        label: scan.label,
        confidence: scan.confidence,
        status: scan.status,
        source: scan.source,
        observations: scan.observations,
        previewDataUrl: img.sharePreviewDataUrl,
      });
      chatScanMetaRef.current.set(msgId, { img, docId: id, isSample: false });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, uploadState: { status: "sent" } } : m
        )
      );
    } catch (err) {
      const { getFriendlyUploadError } = await import("@/src/lib/submissions");
      const friendly = getFriendlyUploadError(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, uploadState: { status: "error", message: friendly } }
            : m
        )
      );
    }
  };

  const scheduleFollowUpUpload = (
    key: string,
    parentDocId: string | null,
    isSample: boolean,
    updated: ScanResult,
    answers: FollowUpAnswers
  ) => {
    if (!consentEnabled || isSample) return;
    const prevTimer = followUpTimersRef.current.get(key);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }
    const timer = window.setTimeout(() => {
      void import("@/src/lib/submissions")
        .then(({ submitScreeningContribution }) =>
          submitScreeningContribution({
            submissionKind: "follow_up",
            parentSubmissionId: parentDocId || undefined,
            label: updated.label,
            confidence: updated.confidence,
            status: updated.status,
            source: updated.source,
            observations: updated.observations,
            followUpAnswers: answers,
            finalLabelAfterFollowUp: updated.followUpSummary?.topLabel,
          })
        )
        .catch(() => {
          // Keep incremental follow-up quiet so users stay uninterrupted.
        });
      followUpTimersRef.current.delete(key);
    }, 1500);
    followUpTimersRef.current.set(key, timer);
  };

  const runPreparedImageInChat = async (
    img: PreparedImage,
    fileName: string,
    isSample: boolean,
    promptLabel?: string
  ) => {
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    setChatError(null);
    const userMsgId = `uimg_${Date.now()}`;
    const assistantMsgId = `ascan_${Date.now() + 1}`;
    const now = new Date().toISOString();
    const t = getTranslations(language);

    const userImgMsg: ChatMessage = {
      id: userMsgId,
      role: "user",
      text:
        promptLabel ||
        (isSample
          ? `${t.chat.defaultImagePrompt} (${fileName})`
          : t.chat.defaultImagePrompt),
      imageThumb: img.thumbDataUrl,
      createdAt: now,
    };

    const loadingMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      text: "",
      createdAt: now,
      scanLoading: true,
    };

    const contextSnapshot = buildChatContextForAnalyze(messages);
    setMessages((prev) => [...prev, userImgMsg, loadingMsg]);
    chatScanMetaRef.current.set(assistantMsgId, {
      img,
      docId: null,
      isSample,
    });

    try {
      const scan = await classifyImageShared(img, fileName, contextSnapshot);
      setChatContextResult(scan);
      const contextLine =
        scan.contextUsed && scan.contextSummary
          ? `\n${language === "en" ? "Combined with chat notes" : "Kết hợp thông tin trò chuyện"}: ${scan.contextSummary}`
          : "";
      const bodyText = scan.detailedExplanation || scan.message;

      const recentTreeTag =
        messages
          .slice(-4)
          .reverse()
          .map((m) => extractOrchardTreeTarget(m.text))
          .find((t): t is string => Boolean(t)) ?? null;
      const scanAgentLoop = runAgentReasoningLoop({
        query: recentTreeTag ? `${recentTreeTag} quét ảnh` : "quét ảnh lá nhãn",
        language,
        weather: activeThreadContext.includeWeather ? activeRegionWeather : null,
        lastScan: scan,
        chatHistory: buildChatContextForAnalyze(messages),
        treeHistory: orchardTreeLogs,
      });
      const scanTrace =
        language === "en"
          ? scanAgentLoop.summaryForUiEn
          : scanAgentLoop.summaryForUiVi;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                scanLoading: false,
                scanResult: scan,
                citations: scan.citations,
                agentTrace: scanTrace,
                text: `${t.chat.resultCardLabel}: ${scan.name} (${formatPercent(scan.confidence)}).${contextLine}\n\n${bodyText}`,
                uploadState: { status: "idle" },
              }
            : m
        )
      );
      if (recentTreeTag) {
        void saveTreeObservation({
          treeTag: recentTreeTag,
          statusLabel:
            scan.label === "choi_rong"
              ? "choi_rong_nghi"
              : scan.label === "healthy"
                ? "binh_thuong"
                : "theo_doi",
          confidence: scan.confidence,
          note: `${scan.name} (${formatPercent(scan.confidence)})`,
          weatherRisk: activeRegionWeather?.riskLevel ?? "unknown",
        }).then((saved) => {
          setOrchardTreeLogs((prev) => [...prev, saved].slice(-200));
        });
      }
      if (scanAgentLoop.recommendedCheckpoint) {
        void createOrUpdateAgentTask(scanAgentLoop.recommendedCheckpoint).then(
          (savedTask) => {
            setPendingAgentTasks((prev) =>
              prev.some((tsk) => tsk.id === savedTask.id)
                ? prev
                : [savedTask, ...prev].slice(0, 5)
            );
          }
        );
      }
      void uploadChatScan(assistantMsgId, scan, img, isSample);
      if (!isSample) {
        const storedUrl = img.previewDataUrl || img.sharePreviewDataUrl;
        if (storedUrl) {
          const safeLabel: ActiveClassKey = isActiveClassKey(scan.label)
            ? scan.label
            : "khong_phai_la_nhan";
          const safeProbs: Record<ActiveClassKey, number> | undefined =
            scan.probs
              ? {
                  choi_rong: Number(scan.probs.choi_rong ?? 0),
                  healthy: Number(scan.probs.healthy ?? 0),
                  khong_phai_la_nhan: Number(
                    scan.probs.khong_phai_la_nhan ?? 0
                  ),
                }
              : undefined;
          void import("@/src/lib/trainingDb")
            .then(({ saveChatScanToTrainingDb }) =>
              saveChatScanToTrainingDb({
                imageDataUrl: storedUrl,
                fileName,
                label: safeLabel,
                confidence: scan.confidence,
                probs: safeProbs,
              })
            )
            .then(({ totalCount }) => {
              setTrainingImageCount(totalCount);
            });
        }
      }
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not check this photo. Please send it again."
            : "Tôi chưa kiểm tra được ảnh này. Bạn gửi lại nhé.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, scanLoading: false, scanError: errText }
            : m
        )
      );
    }
  };

  const handleChatImageFile = async (file: File) => {
    setChatError(null);
    if (isSupportedDocumentFile(file)) {
      const lowerName = file.name.toLowerCase();
      const isSpreadsheetExt =
        lowerName.endsWith(".xlsx") ||
        lowerName.endsWith(".xls") ||
        lowerName.endsWith(".csv") ||
        lowerName.endsWith(".tsv");
      setActiveNotebookTab(isSpreadsheetExt ? "spreadsheets" : "notes_editor");
      setChatError(
        isSpreadsheetExt
          ? language === "en"
            ? `Opened Spreadsheets for "${file.name}". Click Upload file there to import it as a sheet.`
            : `Đã chuyển sang mục Bảng tính cho tệp "${file.name}". Bạn hãy nhấn "Tải tệp" để mở và chỉnh sửa.`
          : language === "en"
            ? `Opened Notes Editor for "${file.name}". Click Upload file there to import it as a note.`
            : `Đã chuyển sang mục Soạn thảo Ghi chú cho tệp "${file.name}". Bạn hãy nhấn "Tải tệp" để mở và chỉnh sửa.`
      );
      return;
    }
    try {
      const img = await prepareImageFromFile(file);
      // In Dev Mode, intercept sent photo with the 3-step setup modal so developer saves
      // Giống -> Tình trạng -> Vị trí into one structured local record across 3 steps.
      if (devToken) {
        const previewUrl =
          img.previewDataUrl || img.sharePreviewDataUrl || img.thumbDataUrl;
        if (previewUrl) {
          setThreeStepNotice(null);
          setPendingThreeStep({
            items: [
              {
                imageDataUrl: previewUrl,
                originalFileName: file.name,
                sizeBytes: file.size,
              },
            ],
            origin: "chat",
            preparedChatImg: img,
            originalFileName: file.name,
          });
          return;
        }
      }
      await runPreparedImageInChat(img, file.name, false);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not read this image file."
            : "Không thể đọc tệp ảnh này."
      );
    }
  };

  const handleOpenThreeStepFiles = async (files: FileList) => {
    if (!devToken) return;
    setThreeStepNotice(null);
    const list = Array.from(files).slice(0, 100);
    const preparedItems: DevThreeStepPhotoItem[] = [];
    for (const file of list) {
      if (!file.type.startsWith("image/")) continue;
      try {
        const img = await prepareImageFromFile(file);
        const dataUrl = img.previewDataUrl || img.sharePreviewDataUrl;
        if (!dataUrl) continue;
        preparedItems.push({
          imageDataUrl: dataUrl,
          originalFileName: file.name,
          sizeBytes: file.size,
        });
      } catch {
        // Skip unreadable image file quietly.
      }
    }
    if (preparedItems.length === 0) {
      setThreeStepNotice(
        language === "en"
          ? "No readable image files were selected."
          : "Không đọc được tệp ảnh nào từ lựa chọn vừa rồi."
      );
      return;
    }
    setPendingThreeStep({
      items: preparedItems,
      origin: "devtools",
    });
  };

  const handleThreeStepCompleted = (summary: DevThreeStepCompleteSummary) => {
    const active = pendingThreeStep;
    setPendingThreeStep(null);
    setTrainingImageCount(summary.totalTrainingCount);
    if (summary.updateStemTracker && summary.stemBucket) {
      handleUpdateStemBucket(
        summary.varietyCode,
        summary.stemBucket,
        summary.savedCount
      );
    }

    const rangeLabel =
      summary.savedCount === 1
        ? summary.firstFileName
        : `${summary.firstFileName} → ${summary.lastFileName}`;
    const dupText =
      summary.duplicateUpdated > 0
        ? language === "en"
          ? ` (${summary.duplicateUpdated} duplicate updated)`
          : ` (cập nhật ${summary.duplicateUpdated} ảnh trùng)`
        : "";
    setThreeStepNotice(
      language === "en"
        ? `Saved ${summary.savedCount} record(s): ${rangeLabel}${dupText}.`
        : `Đã lưu ${summary.savedCount} dữ liệu: ${rangeLabel}${dupText}.`
    );

    if (active?.origin === "chat" && active.preparedChatImg) {
      // Keep Dev 3-step chat scans marked as isSample=true so they never pollute Firestore.
      void runPreparedImageInChat(
        active.preparedChatImg,
        summary.firstFileName,
        true
      );
    }
  };

  const handleSkipThreeStepToQuickScan = () => {
    const active = pendingThreeStep;
    setPendingThreeStep(null);
    if (active?.origin === "chat" && active.preparedChatImg) {
      void runPreparedImageInChat(
        active.preparedChatImg,
        active.originalFileName || "dev_quick.jpg",
        true
      );
    }
  };

  const handleSelectSample = async (sample: FarmerSample) => {
    setChatError(null);
    try {
      const img = await prepareImageFromUrl(sample.src);
      await runPreparedImageInChat(img, sample.label, true);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not load sample photo."
            : "Không thể tải ảnh mẫu."
      );
    }
  };

  const handleRetryChatUpload = (messageId: string) => {
    const msg = messages.find((m) => m.id === messageId);
    const meta = chatScanMetaRef.current.get(messageId);
    if (!msg?.scanResult || !meta) return;
    void uploadChatScan(messageId, msg.scanResult, meta.img, meta.isSample);
  };

  const handleCrossCheckScan = async (msgId: string, scan: ScanResult) => {
    setCrossCheckingMsgId(msgId);
    setCrossCheckErrors((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });

    try {
      const meta = chatScanMetaRef.current.get(msgId);
      const imgToCheck = meta?.img ?? (await prepareImageFromUrl(scan.imageThumb));
      let crossCheck: CrossCheckResult;
      let extraDetailed = "";
      let extraContextUsed: boolean | undefined;
      let extraContextSummary = "";
      let extraObservations = scan.observations;

      const weatherForExplain = activeThreadContext.includeWeather
        ? activeRegionWeather
        : null;
      const safeScanLabel: ActiveClassKey = isActiveClassKey(scan.label)
        ? scan.label
        : "khong_phai_la_nhan";
      const explained = explainLocalScan({
        language,
        label: safeScanLabel,
        confidence: scan.confidence,
        status: scan.status,
        observations: extraObservations,
        hasChatContext: buildChatContextForAnalyze(messages).length > 0,
        selectedDocIds: activeThreadContext.selectedDocIds,
        weather: weatherForExplain,
      });

      const tfjs = await import("@/src/lib/tfjsClassifier");
      if (tfjs.getLoadedLocalModel()) {
        const localRes = await tfjs.classifyWithLocalModel(
          imgToCheck.previewDataUrl,
          threshold,
          language
        );
        crossCheck = {
          label: localRes.label,
          name: localRes.name,
          confidence: localRes.confidence,
          status: localRes.status,
          observations: localRes.observations || [],
          checkedAt: new Date().toISOString(),
        };
        extraObservations = localRes.observations || scan.observations;
        extraDetailed = explained.explanation;
      } else {
        crossCheck = {
          label: scan.label,
          name:
            language === "en"
              ? "Local knowledge & symptom check"
              : "Đối chiếu tri thức & triệu chứng cục bộ",
          confidence: scan.confidence,
          status: scan.status,
          observations: scan.observations,
          checkedAt: new Date().toISOString(),
        };
        extraDetailed = explained.explanation;
        extraContextUsed = true;
        extraContextSummary =
          language === "en"
            ? "Checked locally against curated longan references and your active notes."
            : "Đã đối chiếu cục bộ với tài liệu nhãn kiểm duyệt và thông tin bạn đang mở.";
      }

      const updated: ScanResult = {
        ...scan,
        crossCheck,
        ...(extraDetailed ? { detailedExplanation: extraDetailed } : {}),
        ...(explained.citations.length > 0 ? { citations: explained.citations } : {}),
        ...(typeof extraContextUsed === "boolean"
          ? {
              contextUsed: extraContextUsed,
              contextSummary: extraContextSummary,
            }
          : {}),
      };

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, scanResult: updated } : m))
      );
      setChatContextResult((prev) => (prev?.id === scan.id ? updated : prev));

      if (!meta?.isSample && consentEnabled) {
        void import("@/src/lib/submissions")
          .then(({ submitScreeningContribution }) =>
            submitScreeningContribution({
              submissionKind: "cross_check",
              parentSubmissionId: meta?.docId || undefined,
              label: scan.label,
              confidence: scan.confidence,
              status: scan.status,
              source: scan.source,
              observations: extraObservations,
              crossCheckLabel: crossCheck.label,
              crossCheckConfidence: crossCheck.confidence,
            })
          )
          .catch(() => {
            // Non-blocking.
          });
      }
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : language === "en"
            ? "Could not cross-check right now. Please try again later."
            : "Tôi chưa đối chiếu được lúc này. Bạn thử lại sau nhé.";
      setCrossCheckErrors((prev) => ({ ...prev, [msgId]: errText }));
    } finally {
      setCrossCheckingMsgId(null);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void handleChatImageFile(file);
  };

  const handleUpdateFollowUp = (scanId: string, answers: FollowUpAnswers) => {
    let updatedScanForUpload: ScanResult | null = null;
    let parentMsgId: string | null = null;

    setMessages((prev) =>
      prev.map((m) => {
        if (m.scanResult?.id !== scanId) return m;
        const hasAnswers = Object.values(answers).some(Boolean);
        const summary = hasAnswers
          ? evaluateFollowUp(m.scanResult, answers, threshold)
          : undefined;
        const updated: ScanResult = {
          ...m.scanResult,
          followUpAnswers: answers,
          followUpSummary: summary,
        };
        updatedScanForUpload = updated;
        parentMsgId = m.id;
        return { ...m, scanResult: updated };
      })
    );

    if (updatedScanForUpload && parentMsgId) {
      const finalUpdated: ScanResult = updatedScanForUpload;
      const hasAnswers = Object.values(answers).some(Boolean);
      setChatContextResult((prev) =>
        prev?.id === scanId ? finalUpdated : prev
      );
      if (hasAnswers) {
        const meta = chatScanMetaRef.current.get(parentMsgId);
        scheduleFollowUpUpload(
          `chat_${scanId}`,
          meta?.docId || null,
          Boolean(meta?.isSample),
          finalUpdated,
          answers
        );
      }
    }
  };

  const handleSelectThread = (threadId: string) => {
    if (isStreaming) return;
    const target = threads.find((t) => t.id === threadId);
    if (!target) return;
    setChatError(null);
    setChatContextResult(null);
    messagesThreadIdRef.current = target.id;
    setActiveThreadId(target.id);
    setMessages(target.messages);
  };

  const handleNewChat = () => {
    if (isStreaming) return;
    const current = threads.find((t) => t.id === activeThreadId);
    if (current && current.messages.length === 0 && messages.length === 0) {
      setChatError(null);
      return;
    }
    const fresh = createChatThread(language);
    setChatError(null);
    setChatContextResult(null);
    chatScanMetaRef.current.clear();
    messagesThreadIdRef.current = fresh.id;
    setThreads((prev) => {
      const next = [fresh, ...prev];
      saveChatThreads(next);
      return next;
    });
    setActiveThreadId(fresh.id);
    setMessages([]);
  };

  const handleDeleteThread = (threadId: string) => {
    if (isStreaming) return;
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createChatThread(language);
        messagesThreadIdRef.current = fresh.id;
        setActiveThreadId(fresh.id);
        setMessages([]);
        clearChatHistory();
        saveChatThreads([fresh]);
        return [fresh];
      }
      if (threadId === activeThreadId) {
        const nextActive = remaining[0];
        if (nextActive) {
          messagesThreadIdRef.current = nextActive.id;
          setActiveThreadId(nextActive.id);
          setMessages(nextActive.messages);
        }
      }
      saveChatThreads(remaining);
      return remaining;
    });
  };

  const executeWebCommand = (
    cmd: WebCommand,
    targetLang: AppLanguage = language
  ): string => {
    if (cmd.type !== "request_clear_chat") {
      lastExecutedCommandRef.current = cmd;
    }
    switch (cmd.type) {
      case "open_camera":
        handleRequestCameraOpen();
        break;
      case "open_file_picker":
        handleRequestFileOpen();
        break;
      case "open_faq":
        setFaqModalOpen(true);
        break;
      case "open_guide":
        handleOpenGuide();
        break;
      case "switch_language":
        handleChangeLanguage(cmd.language);
        break;
      case "set_engine_mode":
        handleChangeEngineMode(cmd.mode);
        break;
      case "request_clear_chat":
        setPendingClearChatConfirm(true);
        break;
    }
    return formatWebCommandNotice(
      cmd,
      cmd.type === "switch_language" ? cmd.language : targetLang
    );
  };

  const handleConfirmClearChat = () => {
    setPendingClearChatConfirm(false);
    handleNewChat();
  };

  const handleCancelClearChat = () => {
    setPendingClearChatConfirm(false);
  };

  const handleCompleteAgentTask = (taskId: string) => {
    setPendingAgentTasks((prev) => prev.filter((t) => t.id !== taskId));
    void updateAgentTaskStatus(taskId, "done");
  };

  const handleDismissAgentTask = (taskId: string) => {
    setPendingAgentTasks((prev) => prev.filter((t) => t.id !== taskId));
    void updateAgentTaskStatus(taskId, "dismissed");
  };

  const handleActionAgentTask = (task: AgentTaskCheckpoint) => {
    if (task.actionType === "retake_photo") {
      handleRequestCameraOpen();
    }
    handleCompleteAgentTask(task.id);
  };

  const persistAgentSideEffects = (
    agentRes: ReturnType<typeof runAgentReasoningLoop>,
    noteText: string,
    scan: ScanResult | null,
    weather: RegionWeatherSnapshot | null
  ) => {
    if (agentRes.treeTarget) {
      void saveTreeObservation({
        treeTag: agentRes.treeTarget,
        statusLabel: agentRes.suggestedObservationStatus,
        confidence: scan?.confidence ?? null,
        note: noteText,
        weatherRisk: weather?.riskLevel ?? "unknown",
      }).then((saved) => {
        setOrchardTreeLogs((prev) => [...prev, saved].slice(-200));
      });
    }
    if (agentRes.recommendedCheckpoint) {
      void createOrUpdateAgentTask(agentRes.recommendedCheckpoint).then(
        (savedTask) => {
          setPendingAgentTasks((prev) =>
            prev.some((tsk) => tsk.id === savedTask.id)
              ? prev
              : [savedTask, ...prev].slice(0, 5)
          );
        }
      );
    }
  };

  const handleInsertOfflineQa = (question: string, answer: string) => {
    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `ufaq_${Date.now()}`,
      role: "user",
      text: question,
      createdAt: now,
    };
    const botMsg: ChatMessage = {
      id: `afaq_${Date.now() + 1}`,
      role: "assistant",
      text: answer,
      createdAt: now,
      fromOfflineFaq: true,
    };
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    setChatError(null);
    setMessages((prev) => [...prev, userMsg, botMsg]);
  };

  const sendChatMessage = async (
    text: string,
    options?: { forceWebSearch?: boolean }
  ) => {
    const cleanText = text.trim();
    if (!cleanText || sendInFlightRef.current) return;
    const forceWebSearch = Boolean(options?.forceWebSearch);
    sendInFlightRef.current = true;
    const requestStartedAt = Date.now();
    const waitForAiPacing = async () => {
      const remainingMs = 3000 - (Date.now() - requestStartedAt);
      if (remainingMs > 0) {
        await new Promise<void>((resolve) =>
          window.setTimeout(resolve, remainingMs)
        );
      }
    };

    const latestThreadScan =
      [...messages].reverse().find((m) => Boolean(m.scanResult))?.scanResult ??
      null;
    const mentionsPhotoInQuery =
      /\b(anh|vua chup|vua quet|vua gui|ket qua quet|la do|anh do|photo|scan|picture)\b/.test(
        stripDiacritics(cleanText)
      );
    const contextToUse =
      chatContextResult ?? (mentionsPhotoInQuery ? latestThreadScan : null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `a_${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      createdAt: new Date().toISOString(),
    };

    setChatError(null);
    setIsStreaming(true);
    setMessages((prev) => [...prev, userMsg, placeholderMsg]);

    let resolvedWeatherForFallback: RegionWeatherSnapshot | null =
      activeThreadContext.includeWeather ? activeRegionWeather : null;

    try {
      const priorHistory = buildChatContextForAnalyze(messages);
      const safetyCheck = checkSafetyGuardrail(text, language);
      const intentCheck = detectConversationalIntent(text);
      const commandPlan = safetyCheck.triggered
        ? null
        : planContextualCommands(cleanText, {
            currentLanguage: language,
            lastScan: contextToUse,
            lastExecutedCommand: lastExecutedCommandRef.current,
          });
      const plannedCommands = commandPlan?.commands ?? [];
      const effectiveLang = commandPlan?.effectiveLanguage ?? language;
      const effectiveQuery =
        plannedCommands.length > 0 &&
        commandPlan &&
        commandPlan.residualQuery.length >= 3
          ? commandPlan.residualQuery
          : cleanText;
      const commandNotice =
        plannedCommands.length > 0
          ? plannedCommands
              .map((cmd) => executeWebCommand(cmd, effectiveLang))
              .join(" ")
          : "";
      const commandContextSummary = commandPlan
        ? effectiveLang === "en"
          ? commandPlan.contextSummaryEn
          : commandPlan.contextSummaryVi
        : "";

      const agentReasoning = runAgentReasoningLoop({
        query: effectiveQuery,
        language: effectiveLang,
        weather: resolvedWeatherForFallback,
        lastScan: contextToUse,
        chatHistory: priorHistory,
        treeHistory: orchardTreeLogs,
        hasPendingClearCommand: plannedCommands.some(
          (c) => c.type === "request_clear_chat"
        ),
      });
      const agentTraceForMsg =
        effectiveLang === "en"
          ? agentReasoning.summaryForUiEn
          : agentReasoning.summaryForUiVi;

      // If the entire user prompt resolved cleanly to UI commands without a residual Q&A, finish cleanly
      if (
        plannedCommands.length > 0 &&
        commandPlan &&
        commandPlan.residualQuery.length < 3 &&
        !intentCheck
      ) {
        await waitForAiPacing();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: commandNotice,
                  fromOfflineFaq: true,
                  consultSource: "local_100m",
                  agentTrace: agentTraceForMsg,
                  ...(commandContextSummary
                    ? { contextBridgeNote: commandContextSummary }
                    : {}),
                }
              : m
          )
        );
        return;
      }

      // Local-first AI Agent data algorithms (spreadsheets, trends, clustering, disease ranking).
      // Runs 100% on-device so private notes/sheets never leave the browser.
      const canRunAgentAnalytics =
        !safetyCheck.triggered &&
        !intentCheck &&
        (plannedCommands.length === 0 ||
          Boolean(commandPlan && commandPlan.residualQuery.length >= 3));
      if (canRunAgentAnalytics) {
        const dataAlg = runAgentDataAlgorithms({
          query: effectiveQuery,
          workspaceDocs: loadWorkspaceDocuments(effectiveLang),
          orchardLogs: orchardTreeLogs,
          weather: resolvedWeatherForFallback,
        });
        if (dataAlg.triggered) {
          const algSteps =
            effectiveLang === "en" ? dataAlg.stepsEn : dataAlg.stepsVi;
          const algTrace = {
            ...agentTraceForMsg,
            stepsSummary: [...agentTraceForMsg.stepsSummary, ...algSteps],
          };
          const algBody =
            effectiveLang === "en" ? dataAlg.responseEn : dataAlg.responseVi;
          const finalAlgText = commandNotice
            ? `${commandNotice}\n\n${algBody}`
            : algBody;
          const algNoteBase =
            effectiveLang === "en"
              ? "AI Agent · Local data analytics"
              : "AI Agent · Thuật toán dữ liệu cục bộ";
          const algNote = commandContextSummary
            ? `${commandContextSummary} · ${algNoteBase}`
            : algNoteBase;

          await waitForAiPacing();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: finalAlgText,
                    fromOfflineFaq: true,
                    consultSource: "local_100m",
                    contextBridgeNote: algNote,
                    agentTrace: algTrace,
                  }
                : m
            )
          );
          persistAgentSideEffects(
            agentReasoning,
            cleanText,
            contextToUse,
            resolvedWeatherForFallback
          );
          return;
        }
      }

      // Google-like live web search when explicitly requested (while keeping longan/orchard priority & safety guardrails)
      if (
        forceWebSearch &&
        !safetyCheck.triggered &&
        !intentCheck &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        const localAlgPreview = canRunAgentAnalytics
          ? runAgentDataAlgorithms({
              query: effectiveQuery,
              workspaceDocs: loadWorkspaceDocuments(effectiveLang),
              orchardLogs: orchardTreeLogs,
              weather: resolvedWeatherForFallback,
            })
          : null;
        const searchRes = await consultExternalPlantReference({
          query: effectiveQuery,
          language: effectiveLang,
          chatHistory: priorHistory,
          allowGeneralLongan: true,
          allowGeneralTopics: true,
        });
        if (searchRes.ok) {
          const providerLabel =
            searchRes.provider === "safety_guardrail"
              ? effectiveLang === "en"
                ? "Agricultural safety guardrail"
                : "Quy tắc an toàn khuyến nông"
              : searchRes.provider === "google_search"
                ? "Google Search"
                : searchRes.provider === "wikipedia"
                  ? "Wikipedia"
                  : effectiveLang === "en"
                    ? "Web Search"
                    : "Tìm kiếm web";
          const localPrefix =
            localAlgPreview && localAlgPreview.triggered
              ? `${effectiveLang === "en" ? localAlgPreview.responseEn : localAlgPreview.responseVi}\n\n`
              : "";
          const finalWebText = `${commandNotice ? `${commandNotice}\n\n` : ""}${localPrefix}${searchRes.answer}`;
          const webTrace = {
            ...agentTraceForMsg,
            stepsSummary: [
              ...agentTraceForMsg.stepsSummary,
              effectiveLang === "en"
                ? `[Search] Queried ${providerLabel} for live web results`
                : `[Tìm kiếm] Tra cứu trực tiếp qua ${providerLabel}`,
            ],
          };
          await waitForAiPacing();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: finalWebText,
                    fromOfflineFaq: false,
                    consultSource:
                      searchRes.provider === "google_search"
                        ? "gemini_search"
                        : "google_bridge",
                    contextBridgeNote:
                      effectiveLang === "en"
                        ? `Google-style search · ${providerLabel}`
                        : `Tìm kiếm web · ${providerLabel}`,
                    agentTrace: webTrace,
                    ...(searchRes.citations.length > 0
                      ? { citations: searchRes.citations }
                      : {}),
                    ...(searchRes.webResults.length > 0
                      ? { webResults: searchRes.webResults }
                      : {}),
                  }
                : m
            )
          );
          persistAgentSideEffects(
            agentReasoning,
            cleanText,
            contextToUse,
            resolvedWeatherForFallback
          );
          return;
        }
      }

      // Manual bridge gating: use Google AI + Search + URL Context ONLY when the bridge is active
      // and the input isn't a safety refusal, local command-only input, or instant conversational intent.
      const shouldUseGoogleBridge =
        bridgeState.status === "active" &&
        !safetyCheck.triggered &&
        !intentCheck &&
        (plannedCommands.length === 0 ||
          Boolean(commandPlan && commandPlan.residualQuery.length >= 3)) &&
        (typeof navigator === "undefined" || navigator.onLine !== false);

      let fellBackFromActiveBridge = false;

      const plantTopic = classifyPlantTopic(
        effectiveQuery,
        priorHistory.map((m) => m.text)
      );

      if (shouldUseGoogleBridge) {
        const asksWeather =
          /\b(thoi tiet|weather|mua|nang|nhiet do|do am|hom nay|today|trong nhan|xuong giong|plant)\b/i.test(
            effectiveQuery.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
          );
        if (!resolvedWeatherForFallback && asksWeather) {
          resolvedWeatherForFallback = await handleAutoDetectLocationWeather();
        }

        const bridgeHistoryWithMemory = agentReasoning.treeTarget
          ? [
              ...priorHistory,
              {
                role: "assistant" as const,
                text:
                  effectiveLang === "en"
                    ? agentReasoning.treeTrendEn
                    : agentReasoning.treeTrendVi,
              },
            ]
          : priorHistory;

        const bridgeRes = await consultGeminiBridge({
          query: effectiveQuery,
          language: effectiveLang,
          chatHistory: bridgeHistoryWithMemory,
          selectedDocIds: activeThreadContext.selectedDocIds,
          weather: resolvedWeatherForFallback,
          lastScan: contextToUse,
        });

        if (bridgeRes.ok) {
          consecutiveBridgeFailuresRef.current = 0;
          if (bridgeRes.toolStatus) {
            setBridgeState((prev) => ({
              ...prev,
              capabilities: {
                gemini: true,
                googleSearch: bridgeRes.toolStatus!.googleSearch,
                urlContext: bridgeRes.toolStatus!.urlContext,
              },
            }));
          }

          const activeTools: string[] = [];
          if (bridgeRes.usedGoogleSearch) activeTools.push("Google Search");
          if (bridgeRes.usedUrlContext) activeTools.push("URL Context");

          const isExternalReply = Boolean(
            bridgeRes.usedExternalPlantLookup || plantTopic.kind === "external_plant"
          );
          const externalTag = isExternalReply
            ? effectiveLang === "en"
              ? `External plant${bridgeRes.plantLabel ? ` (${bridgeRes.plantLabel})` : ""}`
              : `Nguồn ngoài cây nhãn${bridgeRes.plantLabel ? ` (${bridgeRes.plantLabel})` : ""}`
            : "";

          const baseBridgeNote = bridgeRes.blockedBySafety
            ? effectiveLang === "en"
              ? "Agricultural safety guardrail"
              : "Quy tắc an toàn khuyến nông"
            : activeTools.length > 0
              ? `Google AI${externalTag ? ` · ${externalTag}` : ""} · ${activeTools.join(" & ")}`
              : effectiveLang === "en"
                ? `Google AI bridge${externalTag ? ` · ${externalTag}` : ""}`
                : `Cầu nối Google AI${externalTag ? ` · ${externalTag}` : ""}`;
          const noteParts = [
            baseBridgeNote,
            !bridgeRes.blockedBySafety && agentReasoning.truthCheck.hasClaimOrCheck
              ? effectiveLang === "en"
                ? agentReasoning.truthCheck.labelEn
                : agentReasoning.truthCheck.labelVi
              : "",
            !bridgeRes.blockedBySafety ? commandContextSummary : "",
            !bridgeRes.blockedBySafety ? bridgeRes.resolvedContextNote : "",
          ].filter((p): p is string => Boolean(p));
          const bridgeNote = noteParts.join(" · ");
          const finalBridgeText = commandNotice
            ? `${commandNotice}\n\n${bridgeRes.answer}`
            : bridgeRes.answer;

          await waitForAiPacing();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: finalBridgeText,
                    fromOfflineFaq: false,
                    consultSource: "google_bridge",
                    contextBridgeNote: bridgeNote,
                    agentTrace: agentTraceForMsg,
                    ...(bridgeRes.citations.length > 0
                      ? { citations: bridgeRes.citations }
                      : {}),
                    ...(bridgeRes.webResults && bridgeRes.webResults.length > 0
                      ? { webResults: bridgeRes.webResults }
                      : {}),
                  }
                : m
            )
          );
          persistAgentSideEffects(
            agentReasoning,
            cleanText,
            contextToUse,
            resolvedWeatherForFallback
          );
          if (!isExternalReply) {
            void autoLearnAndBranchQuery(
              effectiveQuery,
              bridgeRes.answer,
              effectiveLang
            ).then(() => void refreshPendingReviewCount());
          }
          return;
        }

        // Only disconnect the bridge on fatal config/quota errors or 3 consecutive failures.
        // Single transient timeouts/429s fall back cleanly for this turn without breaking long sessions.
        fellBackFromActiveBridge = true;
        const fatalBridgeError =
          bridgeRes.errorCode === "gemini_key_missing" ||
          bridgeRes.errorCode === "daily_quota_reached";
        consecutiveBridgeFailuresRef.current += 1;
        if (fatalBridgeError || consecutiveBridgeFailuresRef.current >= 3) {
          setBridgeState({
            status: "failed",
            capabilities: { gemini: false, googleSearch: false, urlContext: false },
            lastCheckedAt: new Date().toISOString(),
            message:
              bridgeRes.error ||
              (language === "en"
                ? "Google AI bridge unavailable. Using offline data."
                : "Google AI tạm gián đoạn, đang dùng dữ liệu nội bộ."),
          });
        }
      }

      // Automatic external-source lookup when asking about plants/crops outside built-in longan knowledge
      if (
        !safetyCheck.triggered &&
        !intentCheck &&
        (plannedCommands.length === 0 ||
          Boolean(commandPlan && commandPlan.residualQuery.length >= 3)) &&
        plantTopic.kind === "external_plant" &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        const extRes = await consultExternalPlantReference({
          query: effectiveQuery,
          language: effectiveLang,
          chatHistory: priorHistory,
        });
        if (extRes.ok) {
          const providerLabel =
            extRes.provider === "safety_guardrail"
              ? effectiveLang === "en"
                ? "Agricultural safety guardrail"
                : "Quy tắc an toàn khuyến nông"
              : extRes.provider === "google_search"
                ? effectiveLang === "en"
                  ? `External plant (${extRes.plantLabel ?? "web"}) · Google Search`
                  : `Tham khảo ngoài (${extRes.plantLabel ?? "web"}) · Google Search`
                : effectiveLang === "en"
                  ? `External plant (${extRes.plantLabel ?? "botany"}) · Wikipedia`
                  : `Tham khảo ngoài (${extRes.plantLabel ?? "thực vật"}) · Wikipedia`;
          const extNote = commandContextSummary
            ? `${commandContextSummary} · ${providerLabel}`
            : providerLabel;
          const finalExtText = commandNotice
            ? `${commandNotice}\n\n${extRes.answer}`
            : extRes.answer;

          await waitForAiPacing();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: finalExtText,
                    fromOfflineFaq: false,
                    consultSource:
                      extRes.provider === "google_search"
                        ? "google_bridge"
                        : "local_fallback",
                    contextBridgeNote: extNote,
                    agentTrace: agentTraceForMsg,
                    ...(extRes.citations.length > 0
                      ? { citations: extRes.citations }
                      : {}),
                    ...(extRes.webResults.length > 0
                      ? { webResults: extRes.webResults }
                      : {}),
                  }
                : m
            )
          );
          persistAgentSideEffects(
            agentReasoning,
            cleanText,
            contextToUse,
            resolvedWeatherForFallback
          );
          return;
        }
      }

      const matchedFaqs = await findBestFaqMatchesAsync(
        effectiveQuery,
        effectiveLang,
        3
      ).catch(() => []);
      const localRes = runLocalAiQuery({
        query: effectiveQuery,
        language: effectiveLang,
        engineMode: "local",
        chatHistory: priorHistory,
        selectedDocIds: activeThreadContext.selectedDocIds,
        weather: resolvedWeatherForFallback,
        lastScan: contextToUse,
        lastExecutedCommand: lastExecutedCommandRef.current,
        fallbackFaqs: matchedFaqs,
        treeHistory: orchardTreeLogs,
      });

      const finalText = commandNotice
        ? `${commandNotice}\n\n${localRes.text}`
        : localRes.text;

      const fallbackBaseLabel =
        effectiveLang === "en"
          ? "Bridge unavailable · Offline combos"
          : "Cầu nối tạm ngắt · Tổ hợp trên máy";
      const baseNote =
        commandContextSummary && localRes.contextBridgeNote
          ? `${commandContextSummary} · ${localRes.contextBridgeNote}`
          : commandContextSummary || localRes.contextBridgeNote;
      const composedNote = fellBackFromActiveBridge
        ? baseNote
          ? `${fallbackBaseLabel} · ${baseNote}`
          : fallbackBaseLabel
        : baseNote;

      const localTraceForMsg = localRes.agentReasoning
        ? (localRes.replyLanguageUsed ?? effectiveLang) === "en"
          ? localRes.agentReasoning.summaryForUiEn
          : localRes.agentReasoning.summaryForUiVi
        : agentTraceForMsg;

      // Auto external-source fallback when internal local data is insufficient while online
      if (
        !safetyCheck.triggered &&
        !intentCheck &&
        (plannedCommands.length === 0 ||
          Boolean(commandPlan && commandPlan.residualQuery.length >= 3)) &&
        localRes.isGapCandidate &&
        plantTopic.kind !== "external_plant" &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        const extFallbackRes = await consultExternalPlantReference({
          query: effectiveQuery,
          language: effectiveLang,
          chatHistory: priorHistory,
          allowGeneralLongan: true,
          allowGeneralTopics: true,
        });
        if (extFallbackRes.ok) {
          const providerTag =
            extFallbackRes.provider === "google_search"
              ? "Google Search"
              : extFallbackRes.provider === "wikipedia"
                ? "Wikipedia"
                : extFallbackRes.provider === "web_search"
                  ? effectiveLang === "en"
                    ? "Web Search"
                    : "Tìm kiếm web"
                  : effectiveLang === "en"
                    ? "Safety guardrail"
                    : "Quy tắc an toàn";
          const extStep =
            effectiveLang === "en"
              ? `[External] Checked ${providerTag} automatically (limited local match)`
              : `[Nguồn ngoài] Tự động tra ${providerTag} do dữ liệu nội bộ còn thiếu`;
          const extTrace = {
            ...localTraceForMsg,
            stepsSummary: [...localTraceForMsg.stepsSummary, extStep],
          };
          const extNoteBase =
            effectiveLang === "en"
              ? `Auto external lookup · ${providerTag}`
              : `Tự tra nguồn ngoài · ${providerTag}`;
          const extNote = commandContextSummary
            ? `${commandContextSummary} · ${extNoteBase}`
            : extNoteBase;
          const finalExtFallbackText = commandNotice
            ? `${commandNotice}\n\n${extFallbackRes.answer}`
            : extFallbackRes.answer;

          await waitForAiPacing();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: finalExtFallbackText,
                    fromOfflineFaq: false,
                    consultSource:
                      extFallbackRes.provider === "google_search"
                        ? "google_bridge"
                        : "local_fallback",
                    contextBridgeNote: extNote,
                    agentTrace: extTrace,
                    ...(extFallbackRes.citations.length > 0
                      ? { citations: extFallbackRes.citations }
                      : {}),
                    ...(extFallbackRes.webResults.length > 0
                      ? { webResults: extFallbackRes.webResults }
                      : {}),
                  }
                : m
            )
          );
          persistAgentSideEffects(
            localRes.agentReasoning ?? agentReasoning,
            cleanText,
            contextToUse,
            resolvedWeatherForFallback
          );
          return;
        }
      }

      await waitForAiPacing();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: finalText,
                fromOfflineFaq: true,
                consultSource: fellBackFromActiveBridge ? "local_fallback" : "local_100m",
                agentTrace: localTraceForMsg,
                ...(composedNote ? { contextBridgeNote: composedNote } : {}),
                ...(localRes.citations.length > 0
                  ? { citations: localRes.citations }
                  : {}),
              }
            : m
        )
      );
      persistAgentSideEffects(
        localRes.agentReasoning ?? agentReasoning,
        cleanText,
        contextToUse,
        resolvedWeatherForFallback
      );

      if (
        !localRes.isExternalPlantCandidate &&
        plantTopic.kind !== "external_plant"
      ) {
        void autoLearnAndBranchQuery(
          effectiveQuery,
          localRes.text,
          effectiveLang
        ).then(() => void refreshPendingReviewCount());
      }

      if (localRes.suggestOpenReport) {
        setReportModalOpen(true);
      }

      if (
        localRes.isGapCandidate &&
        !localRes.isExternalPlantCandidate &&
        plantTopic.kind !== "external_plant"
      ) {
        void import("@/src/lib/learnedKnowledgeDb")
          .then((m) => m.logUnresolvedQueryForBridge(effectiveQuery, effectiveLang))
          .catch(() => {
            // Non-blocking gap question capture.
          });
      }
    } catch {
      const fallbackRes = runLocalAiQuery({
        query: cleanText,
        language,
        engineMode: "local",
        chatHistory: buildChatContextForAnalyze(messages),
        selectedDocIds: activeThreadContext.selectedDocIds,
        weather: activeThreadContext.includeWeather ? activeRegionWeather : null,
        lastScan: null,
        fallbackFaqs: [],
      });
      await waitForAiPacing();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: fallbackRes.text,
                fromOfflineFaq: true,
                consultSource: "local_fallback",
                ...(fallbackRes.contextBridgeNote
                  ? { contextBridgeNote: fallbackRes.contextBridgeNote }
                  : {}),
                ...(fallbackRes.citations.length > 0
                  ? { citations: fallbackRes.citations }
                  : {}),
              }
            : m
        )
      );
    } finally {
      sendInFlightRef.current = false;
      setIsStreaming(false);
    }
  };

  const stemTotalLogged = STEM_VARIETY_TRACKS.reduce((sum, v) => {
    const totals = getVarietyTotals(
      stemProgress[v.code] ?? createEmptyVarietyCounts()
    );
    return sum + totals.totalAll;
  }, 0);

  const handleUpdateStemBucket = (
    varietyCode: StemVarietyCode,
    bucket: StemBucketKey,
    delta: number
  ) => {
    setStemProgress((prev) =>
      updateVarietyBucket(prev, varietyCode, bucket, delta)
    );
  };

  const handleResetStemProgress = () => {
    setStemProgress(createInitialStemProgress());
  };

  const activeThreadTitle =
    threads.find((t) => t.id === activeThreadId)?.title ||
    (language === "en" ? "New conversation" : "Cuộc trò chuyện mới");

  const handleSelectNotebookTab = (tab: NotebookTabId) => {
    setActiveNotebookTab(tab);
    if (tab === "witches_broom" && aiHelperOpen) {
      setHasUnreadChatOrScan(false);
    }
  };

  const handleOpenAbout = () => {
    setActiveNotebookTab("about");
    setSidebarMobileOpen(false);
  };

  const handleOpenTrainingCenter = (
    tab: "selfplay" | "teach" | "vision" = "selfplay"
  ) => {
    setTrainingCenterTab(tab);
    setTrainingCenterOpen(true);
    setSidebarMobileOpen(false);
    void refreshPendingReviewCount();
  };

  const handleTeachMessage = async (params: {
    messageId: string;
    questionText: string;
    answerVi: string;
    answerEn?: string;
    synonyms: string[];
    approveNow: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await saveLearnedEntry(
      {
        category: "disease",
        titleVi: params.questionText.slice(0, 90),
        titleEn: (params.answerEn ? params.questionText : params.questionText).slice(0, 90),
        qVi: params.questionText,
        qEn: params.questionText,
        aVi: params.answerVi,
        aEn: params.answerEn || params.answerVi,
        synonyms: params.synonyms,
        keywords: params.synonyms,
        source: "user_taught",
      },
      { approveImmediately: params.approveNow }
    );
    if (!res.ok) {
      return { ok: false, error: res.reason };
    }
    await hydrateLocalAiFromLearnedStore();
    await refreshPendingReviewCount();
    return { ok: true };
  };

  const handleSaveScanForTraining = async (params: {
    messageId: string;
    scan: ScanResult;
    label: ActiveClassKey;
  }): Promise<{ ok: boolean; saved: boolean; totalCount: number }> => {
    const meta = chatScanMetaRef.current.get(params.messageId);
    const imageDataUrl = meta?.img.previewDataUrl || params.scan.imageThumb;
    if (!imageDataUrl) {
      return { ok: false, saved: false, totalCount: trainingImageCount };
    }
    const safeProbs = params.scan.probs
      ? {
          choi_rong: Number(params.scan.probs.choi_rong ?? 0),
          healthy: Number(params.scan.probs.healthy ?? 0),
          khong_phai_la_nhan: Number(
            params.scan.probs.khong_phai_la_nhan ?? 0
          ),
        }
      : undefined;
    try {
      const { saveChatScanToTrainingDb } = await import(
        "@/src/lib/trainingDb"
      );
      const savedRes = await saveChatScanToTrainingDb({
        imageDataUrl,
        fileName: `chat-${params.messageId}.jpg`,
        label: params.label,
        confidence: params.scan.confidence,
        probs: safeProbs,
      });
      setTrainingImageCount(savedRes.totalCount);
      return { ok: true, ...savedRes };
    } catch {
      return { ok: false, saved: false, totalCount: trainingImageCount };
    }
  };

  const handleAskAboutCultivar = (cultivar: LonganCultivarProfile) => {
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    void sendChatMessage(
      language === "en" ? cultivar.quickQuestionEn : cultivar.quickQuestionVi
    );
  };

  const handleLogCultivarInOrchard = (cultivar: LonganCultivarProfile) => {
    setPrefillOrchardVariety(
      language === "en" ? cultivar.nameEn : cultivar.nameVi
    );
    setActiveNotebookTab("orchard_log");
  };

  const handleAskAboutCareStage = (stage: CareStageGuide) => {
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    const prompt =
      language === "en"
        ? `What should I pay attention to during "${stage.titleEn}" (${stage.timingEn})?`
        : `Ở chặng "${stage.titleVi}" (${stage.timingVi}), tôi cần lưu ý những điểm nào nhất cho vườn nhãn?`;
    void sendChatMessage(prompt);
  };

  const handleAddOrchardEntry = async (input: {
    treeTag: string;
    variety: string;
    statusLabel: OrchardTreeLogEntry["statusLabel"];
    note: string;
  }) => {
    const saved = await saveTreeObservation({
      treeTag: input.treeTag,
      variety: input.variety,
      statusLabel: input.statusLabel,
      note: input.note,
      weatherRisk: activeRegionWeather?.riskLevel ?? "unknown",
    });
    setOrchardTreeLogs((prev) => [...prev, saved].slice(-200));
  };

  const handleDeleteOrchardEntry = async (entryId: string) => {
    setOrchardTreeLogs((prev) => prev.filter((e) => e.id !== entryId));
    await deleteTreeObservation(entryId);
  };

  const handleAskAiAboutTree = (entry: OrchardTreeLogEntry) => {
    setActiveNotebookTab("witches_broom");
    setAiHelperOpen(true);
    setHasUnreadChatOrScan(false);
    const prompt =
      language === "en"
        ? `Review logbook status for ${entry.treeTag} (${entry.variety}): ${entry.note}`
        : `Đối chiếu sổ vườn cho ${entry.treeTag} (${entry.variety}): ${entry.note}`;
    void sendChatMessage(prompt);
  };

  const weatherMastheadSummary = activeRegionWeather
    ? `${language === "en" ? activeRegionWeather.regionNameEn : activeRegionWeather.regionNameVi} · ${activeRegionWeather.temperatureC}°C`
    : undefined;

  return (
    <ErrorBoundary>
      <div className="nx-viewport-shell flex min-w-0 flex-col overflow-hidden bg-[#FBF8F1] text-[#1F241E]">
        {/* Direct file picker (NO capture attribute so it always opens files/gallery) */}
        <input
          ref={fileInputRef}
          type="file"
          aria-label={
            language === "en"
              ? "Upload photo or document file"
              : "Chọn tệp ảnh hoặc tài liệu"
          }
          accept="image/jpeg,image/png,image/webp,image/*,.txt,.csv,.tsv,.docx,.xlsx,.xls"
          onChange={handleInputChange}
          className="sr-only"
          tabIndex={-1}
        />
        {/* Native camera fallback if getUserMedia is unavailable or denied */}
        <input
          ref={nativeCamInputRef}
          type="file"
          aria-label={
            language === "en"
              ? "Capture leaf photo with camera"
              : "Chụp ảnh lá nhãn bằng camera"
          }
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="sr-only"
          tabIndex={-1}
        />

        <FieldJournalShell
          language={language}
          activeTab={activeNotebookTab}
          onSelectTab={handleSelectNotebookTab}
          devModeActive={Boolean(devToken)}
          onLogoDevTrigger={() => setDevModalOpen(true)}
          onOpenDevTools={() => setDevToolsOpen(true)}
          onChangeLanguage={handleChangeLanguage}
          onOpenFaq={() => setFaqModalOpen(true)}
          onOpenSources={() => setSourcesSheetOpen(true)}
          onOpenGuide={handleOpenGuide}
          onOpenAbout={handleOpenAbout}
          onOpenReport={() => setReportModalOpen(true)}
          onOpenTrainingCenter={() => handleOpenTrainingCenter("selfplay")}
          pendingReviewCount={pendingReviewCount}
          onOpenChatSidebar={() => setSidebarMobileOpen(true)}
          onQuickCamera={handleRequestCameraOpen}
          activeSourceCount={activeThreadContext.selectedDocIds.length}
          hasWeatherContext={activeThreadContext.includeWeather}
          weatherSummaryText={weatherMastheadSummary}
          orchardNoteCount={orchardTreeLogs.length}
          hasPendingScanOrUnread={hasUnreadChatOrScan}
          isAiChatView={activeNotebookTab === "witches_broom" && aiHelperOpen}
          uiScalePreset={uiScalePreset}
          effectiveScalePct={effectiveScalePct}
          onChangeUiScale={(next) => setUiScalePreset(next)}
        >
          {activeNotebookTab === "varieties" ? (
            <VarietiesPage
              language={language}
              onAskAboutCultivar={handleAskAboutCultivar}
              onLogCultivarInOrchard={handleLogCultivarInOrchard}
            />
          ) : null}

          {activeNotebookTab === "care" ? (
            <CareCalendarPage
              language={language}
              weather={activeRegionWeather}
              onOpenSources={() => setSourcesSheetOpen(true)}
              onAskAboutStage={handleAskAboutCareStage}
              onGoToLogbook={() => setActiveNotebookTab("orchard_log")}
            />
          ) : null}

          {activeNotebookTab === "witches_broom" ? (
            <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {/* Primary Page: 03. Longan Diseases (hidden only on <lg when AI helper drawer is open) */}
              <div
                className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
                  aiHelperOpen ? "hidden lg:flex" : "flex"
                }`}
              >
                <WitchesBroomGuidePage
                  language={language}
                  aiHelperOpen={aiHelperOpen}
                  onToggleAiHelper={() => {
                    setAiHelperOpen((prev) => {
                      const next = !prev;
                      if (next) setHasUnreadChatOrScan(false);
                      return next;
                    });
                  }}
                  onQuickSearchOrAsk={(query, forceWebSearch) => {
                    setAiHelperOpen(true);
                    setHasUnreadChatOrScan(false);
                    void sendChatMessage(query, {
                      forceWebSearch: Boolean(forceWebSearch),
                    });
                  }}
                  onRequestCamera={handleRequestCameraOpen}
                  onRequestFile={handleRequestFileOpen}
                  onSelectSample={(sample) => void handleSelectSample(sample)}
                  onAskAboutDisease={(question) => {
                    setAiHelperOpen(true);
                    setHasUnreadChatOrScan(false);
                    void sendChatMessage(question);
                  }}
                />
              </div>

              {/* Embedded On-Demand AI Helper Component (docked right on desktop, full sheet inside Ch. 03 on mobile) */}
              {aiHelperOpen ? (
                <aside
                  data-testid="ai-helper-panel"
                  aria-label={
                    language === "en"
                      ? "Longan diseases AI helper"
                      : "Trợ lý AI hỗ trợ bệnh cây nhãn"
                  }
                  className={`flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-[#E4DCCB] bg-[#FBF8F1] font-sans lg:border-l ${
                    aiHelperExpanded
                      ? "lg:w-[660px] xl:w-[740px]"
                      : "lg:w-[450px] xl:w-[500px]"
                  }`}
                >
                  <ChatSidebar
                    drawerOnly={true}
                    language={language}
                    threads={threads}
                    activeThreadId={activeThreadId}
                    mobileOpen={sidebarMobileOpen}
                    collapsed={sidebarCollapsed}
                    onToggleCollapse={() =>
                      setSidebarCollapsed((prev) => !prev)
                    }
                    consentEnabled={consentEnabled}
                    devModeActive={Boolean(devToken)}
                    localModelName={localModelName}
                    testerImageCount={testerImageCount}
                    trainingImageCount={trainingImageCount}
                    onToggleConsent={handleToggleConsent}
                    onOpenSharingInfo={() => setSharingInfoOpen(true)}
                    onCloseMobile={() => setSidebarMobileOpen(false)}
                    onSelectThread={handleSelectThread}
                    onNewThread={handleNewChat}
                    onDeleteThread={handleDeleteThread}
                    onOpenFaq={() => setFaqModalOpen(true)}
                    onOpenAbout={handleOpenAbout}
                    onOpenGuide={handleOpenGuide}
                    onChangeLanguage={handleChangeLanguage}
                    onOpenReport={() => setReportModalOpen(true)}
                    onOpenDevTools={() => setDevToolsOpen(true)}
                  />
                  <ChatView
                    ref={chatViewRef}
                    embeddedInJournal={true}
                    onCloseHelper={() => {
                      setAiHelperOpen(false);
                      setSidebarMobileOpen(false);
                    }}
                    helperExpanded={aiHelperExpanded}
                    onToggleHelperExpand={() =>
                      setAiHelperExpanded((prev) => !prev)
                    }
                    onOpenThreadHistory={() => setSidebarMobileOpen(true)}
                    language={language}
                    activeThreadTitle={activeThreadTitle}
                    messages={messages}
                    isStreaming={isStreaming}
                    chatError={chatError}
                    contextResult={chatContextResult}
                    devModeActive={Boolean(devToken)}
                    threshold={threshold}
                    bridgeState={bridgeState}
                    autoBridgeEnabled={autoBridgeEnabled}
                    networkLabel={
                      language === "en"
                        ? networkState.labelEn
                        : networkState.labelVi
                    }
                    networkEligible={networkState.eligible}
                    localModelName={localModelName}
                    pendingClearChatConfirm={pendingClearChatConfirm}
                    crossCheckingMsgId={crossCheckingMsgId}
                    crossCheckErrors={crossCheckErrors}
                    onChangeLanguage={handleChangeLanguage}
                    onToggleBridge={() => void handleToggleBridge()}
                    onConfirmClearChat={handleConfirmClearChat}
                    onCancelClearChat={handleCancelClearChat}
                    onClearContext={() => setChatContextResult(null)}
                    onSendMessage={(text) => void sendChatMessage(text)}
                    onSearchWeb={(text) =>
                      void sendChatMessage(text, { forceWebSearch: true })
                    }
                    onSelectSample={(sample) => void handleSelectSample(sample)}
                    onCrossCheckScan={(msgId, scan) =>
                      void handleCrossCheckScan(msgId, scan)
                    }
                    onRequestCameraOpen={handleRequestCameraOpen}
                    onRequestFileOpen={handleRequestFileOpen}
                    onRequestMicPermission={handleRequestMicPermission}
                    onShowPermissionStatus={(kind, mode) =>
                      setPermissionDialog({ kind, mode })
                    }
                    onUpdateScanFollowUp={handleUpdateFollowUp}
                    onRetryScanUpload={handleRetryChatUpload}
                    onOpenSidebar={() => setSidebarMobileOpen(true)}
                    sidebarCollapsed={sidebarCollapsed}
                    onToggleSidebarCollapse={() =>
                      setSidebarCollapsed((prev) => !prev)
                    }
                    onNewChat={handleNewChat}
                    onOpenGuide={handleOpenGuide}
                    onLogoDevTrigger={() => setDevModalOpen(true)}
                    activeSourceCount={activeThreadContext.selectedDocIds.length}
                    hasWeatherContext={activeThreadContext.includeWeather}
                    serverOfflineMode={true}
                    onOpenSources={() => setSourcesSheetOpen(true)}
                    onSelectCitation={(cit) => setActiveCitation(cit)}
                    onOpenReport={() => setReportModalOpen(true)}
                    onOpenAbout={handleOpenAbout}
                    onOpenFaq={() => setFaqModalOpen(true)}
                    pendingAgentTask={pendingAgentTasks[0] ?? null}
                    onActionAgentTask={handleActionAgentTask}
                    onCompleteAgentTask={handleCompleteAgentTask}
                    onDismissAgentTask={handleDismissAgentTask}
                    pendingReviewCount={pendingReviewCount}
                    onOpenTrainingCenter={handleOpenTrainingCenter}
                    onTeachMessage={handleTeachMessage}
                    onSaveScanForTraining={handleSaveScanForTraining}
                  />
                </aside>
              ) : null}
            </div>
          ) : null}

          {activeNotebookTab === "orchard_log" ? (
            <OrchardLogbookPage
              language={language}
              entries={orchardTreeLogs}
              pendingTasks={pendingAgentTasks}
              prefillVariety={prefillOrchardVariety}
              onAddEntry={handleAddOrchardEntry}
              onDeleteEntry={handleDeleteOrchardEntry}
              onCompleteTask={handleCompleteAgentTask}
              onDismissTask={handleDismissAgentTask}
              onAskAiAboutTree={handleAskAiAboutTree}
              onScanForTree={handleRequestCameraOpen}
            />
          ) : null}

          {activeNotebookTab === "notes_editor" ? (
            <NotesSheetsStudioPage
              key="notes"
              language={language}
              mode="notes"
              onSwitchMode={(target) =>
                setActiveNotebookTab(
                  target === "sheets" ? "spreadsheets" : "notes_editor"
                )
              }
              onForwardImageToChat={(file) => {
                setActiveNotebookTab("witches_broom");
                setAiHelperOpen(true);
                void handleChatImageFile(file);
              }}
            />
          ) : null}

          {activeNotebookTab === "spreadsheets" ? (
            <NotesSheetsStudioPage
              key="sheets"
              language={language}
              mode="sheets"
              onSwitchMode={(target) =>
                setActiveNotebookTab(
                  target === "sheets" ? "spreadsheets" : "notes_editor"
                )
              }
              onForwardImageToChat={(file) => {
                setActiveNotebookTab("witches_broom");
                setAiHelperOpen(true);
                void handleChatImageFile(file);
              }}
            />
          ) : null}

          {activeNotebookTab === "about" ? (
            <AboutJournalPage
              language={language}
              onOpenNotebook={() => setActiveNotebookTab("varieties")}
              onOpenGuide={handleOpenGuide}
            />
          ) : null}

        </FieldJournalShell>

        <SourcesContextSheet
          open={sourcesSheetOpen}
          language={language}
          context={activeThreadContext}
          weather={activeRegionWeather}
          weatherLoading={weatherLoading}
          weatherError={weatherError}
          onToggleDoc={handleToggleRefDoc}
          onChangeRegion={handleChangeRefRegion}
          onToggleIncludeWeather={handleToggleIncludeWeather}
          onRequestLocationWeather={handleRequestLocationWeather}
          onRefreshRegionWeather={() =>
            void fetchRegionWeather(activeThreadContext.regionId)
          }
          onOpenPermissionPrompt={(kind) => {
            setSourcesSheetOpen(false);
            setPermissionDialog({ kind, mode: "ask" });
          }}
          onClose={() => setSourcesSheetOpen(false)}
        />

        <CitationPreviewModal
          citation={activeCitation}
          language={language}
          onClose={() => setActiveCitation(null)}
        />

        {cameraModalOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <LiveCameraModal
              open={cameraModalOpen}
              language={language}
              onCaptureFile={(file) => void handleChatImageFile(file)}
              onFallbackNativeCamera={() => nativeCamInputRef.current?.click()}
              onFallbackFilePicker={() => fileInputRef.current?.click()}
              onClose={() => setCameraModalOpen(false)}
            />
          </Suspense>
        ) : null}

        {faqModalOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <FaqBankModal
              open={faqModalOpen}
              language={language}
              devModeActive={Boolean(devToken)}
              onClose={() => setFaqModalOpen(false)}
              onSelectQuestion={handleInsertOfflineQa}
            />
          </Suspense>
        ) : null}

        {trainingCenterOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <BasicTrainingCenterModal
              open={trainingCenterOpen}
              initialTab={trainingCenterTab}
              language={language}
              devModeActive={Boolean(devToken)}
              devToken={devToken}
              threshold={threshold}
              bridgeState={bridgeState}
              autoBridgeEnabled={autoBridgeEnabled}
              networkState={networkState}
              backgroundTraining={backgroundTraining}
              lastBackgroundNotice={lastBackgroundNotice}
              onClose={() => setTrainingCenterOpen(false)}
              onToggleAutoBridge={handleToggleAutoBridge}
              onKnowledgeChanged={() => {
                void hydrateLocalAiFromLearnedStore();
                void refreshPendingReviewCount();
              }}
              onTrainedModelActivated={(name) => setLocalModelName(name)}
              onOpenDevSelfPlayStudio={() => {
                setTrainingCenterOpen(false);
                setTrainingStudioOpen(true);
              }}
              onOpenDevTrainingHub={() => {
                setTrainingCenterOpen(false);
                setTrainingHubOpen(true);
              }}
            />
          </Suspense>
        ) : null}

        {devToken && trainingStudioOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <TrainingStudioModal
              open={Boolean(devToken && trainingStudioOpen)}
              language={language}
              devToken={devToken}
              autoBridgeEnabled={autoBridgeEnabled}
              networkState={networkState}
              backgroundTraining={backgroundTraining}
              lastBackgroundNotice={lastBackgroundNotice}
              onClose={() => setTrainingStudioOpen(false)}
              onToggleAutoBridge={handleToggleAutoBridge}
              onKnowledgeChanged={() => {
                void hydrateLocalAiFromLearnedStore();
                void refreshPendingReviewCount();
              }}
            />
          </Suspense>
        ) : null}

        {sharingInfoOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <AnonymousSharingInfoModal
              open={sharingInfoOpen}
              language={language}
              consentEnabled={consentEnabled}
              onToggleConsent={handleToggleConsent}
              onClose={() => setSharingInfoOpen(false)}
            />
          </Suspense>
        ) : null}

        {devToken && trainingHubOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <TrainingHubModal
              open={trainingHubOpen}
              language={language}
              threshold={threshold}
              stemProgress={stemProgress}
              onUpdateStemBucket={handleUpdateStemBucket}
              onResetStemProgress={handleResetStemProgress}
              onImageCountChange={setTrainingImageCount}
              onTrainedModelActivated={(name) => setLocalModelName(name)}
              onClose={() => setTrainingHubOpen(false)}
            />
          </Suspense>
        ) : null}

        {reportModalOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <ReportRatingModal
              open={reportModalOpen}
              language={language}
              contextSummary={
                chatContextResult
                  ? `lang=${language} | scan=${chatContextResult.label} (${Math.round(chatContextResult.confidence * 100)}%) | status=${chatContextResult.status}`
                  : `lang=${language}`
              }
              onClose={() => setReportModalOpen(false)}
            />
          </Suspense>
        ) : null}

        {devToolsOpen && devToken ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <DevToolsModal
              open={devToolsOpen && Boolean(devToken)}
              language={language}
              threshold={threshold}
              testerImageCount={testerImageCount}
              trainingImageCount={trainingImageCount}
              stemTotalLogged={stemTotalLogged}
              localModelName={localModelName}
              localModelLoading={localModelLoading}
              localModelError={localModelError}
              onLoadLocalModelFiles={(files) =>
                void handleLoadLocalModelFiles(files)
              }
              onUnloadLocalModel={handleUnloadLocalModel}
              onSelectSample={(sample) => void handleSelectSample(sample)}
              onTesterCountChange={setTesterImageCount}
              onOpenTrainingHub={() => {
                setDevToolsOpen(false);
                setTrainingHubOpen(true);
              }}
              onOpenTrainingStudio={() => {
                setDevToolsOpen(false);
                setTrainingStudioOpen(true);
              }}
              threeStepNotice={threeStepNotice}
              onOpenThreeStepFiles={(files) =>
                void handleOpenThreeStepFiles(files)
              }
              onClose={() => setDevToolsOpen(false)}
            />
          </Suspense>
        ) : null}

        {devToken && pendingThreeStep ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <DevThreeStepPhotoModal
              open={Boolean(devToken && pendingThreeStep)}
              language={language}
              items={pendingThreeStep.items}
              origin={pendingThreeStep.origin}
              onCompleted={handleThreeStepCompleted}
              onSkipToQuickScan={
                pendingThreeStep.origin === "chat"
                  ? handleSkipThreeStepToQuickScan
                  : undefined
              }
              onClose={() => setPendingThreeStep(null)}
            />
          </Suspense>
        ) : null}

        <PermissionPromptCard
          dialog={permissionDialog}
          language={language}
          onChangeLanguage={handleChangeLanguage}
          onConfirm={handlePermissionConfirm}
          onClose={() => setPermissionDialog(null)}
        />

        {devModalOpen ? (
          <Suspense fallback={<LazyModalFallback language={language} />}>
            <DeveloperModeModal
              open={devModalOpen}
              language={language}
              devToken={devToken}
              threshold={threshold}
              localModelName={localModelName}
              testerImageCount={testerImageCount}
              onChangeThreshold={setThreshold}
              onOpenWorkbench={handleOpenDevWorkbench}
              onUnlock={(token) => setDevToken(token)}
              onLock={handleDevLogout}
              onClose={() => setDevModalOpen(false)}
            />
          </Suspense>
        ) : null}

        {guideMode !== "closed" ? (
          <Suspense fallback={null}>
            <GuidedTourOverlay
              mode={guideMode}
              stepIndex={guideStepIndex}
              language={language}
              onStart={handleStartGuide}
              onStepChange={setGuideStepIndex}
              onClose={handleCloseGuide}
              onRequestSidebarState={handleGuideSidebarState}
            />
          </Suspense>
        ) : null}
      </div>
    </ErrorBoundary>
  );
}
