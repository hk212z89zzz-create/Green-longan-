import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudCheck,
  CloudOff,
  CloudSun,
  Flag,
  Globe,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Leaf,
  ListChecks,
  Loader2,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  PanelLeftOpen,
  PencilLine,
  Plus,
  Search,
  SendHorizontal,
  ShieldCheck,
  SquarePen,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AnsweringTipTicker } from "@/src/components/AnsweringTipTicker";
import { useDevTapTrigger } from "@/src/components/NavShell";
import { OfflineIndicator } from "@/src/components/OfflineIndicator";
import { PWAInstallButton } from "@/src/components/PWAInstallButton";
import { getFarmerSamples, type FarmerSample } from "@/src/lib/farmerSamples";
import { getLocalizedClassName, getTranslations } from "@/src/lib/i18n";
import type { BridgeConnectionState } from "@/src/lib/geminiBridgeClient";
import type { AppLanguage, PermissionKind } from "@/src/lib/storage";
import {
  FOLLOWUP_QUESTIONS,
  formatPercent,
  isActiveClassKey,
  type ActiveClassKey,
  type ChatMessage,
  type FollowUpAnswer,
  type FollowUpAnswers,
  type ScanResult,
} from "@/src/shared/longan";
import type { SourceCitation } from "@/src/shared/references";
import type { AgentTaskCheckpoint } from "@/src/shared/agentCore";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
}

export interface ChatViewHandle {
  startVoiceRecognition: () => void;
}

interface ChatViewProps {
  language: AppLanguage;
  activeThreadTitle: string;
  messages: ChatMessage[];
  isStreaming: boolean;
  chatError: string | null;
  contextResult: ScanResult | null;
  devModeActive: boolean;
  threshold: number;
  bridgeState: BridgeConnectionState;
  autoBridgeEnabled?: boolean;
  networkLabel?: string;
  networkEligible?: boolean;
  localModelName: string | null;
  pendingClearChatConfirm: boolean;
  crossCheckingMsgId: string | null;
  crossCheckErrors: Record<string, string>;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleBridge: () => void;
  onConfirmClearChat: () => void;
  onCancelClearChat: () => void;
  onClearContext: () => void;
  onSendMessage: (text: string) => void;
  onSearchWeb?: (text: string) => void;
  onSelectSample: (sample: FarmerSample) => void;
  onCrossCheckScan: (msgId: string, scan: ScanResult) => void;
  onRequestCameraOpen: () => void;
  onRequestFileOpen: () => void;
  onRequestMicPermission: () => void;
  onShowPermissionStatus: (
    kind: PermissionKind,
    mode: "denied" | "unsupported"
  ) => void;
  onUpdateScanFollowUp: (scanId: string, answers: FollowUpAnswers) => void;
  onRetryScanUpload: (messageId: string) => void;
  onOpenSidebar: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  onNewChat: () => void;
  onOpenGuide: () => void;
  onLogoDevTrigger: () => void;
  activeSourceCount: number;
  hasWeatherContext: boolean;
  serverOfflineMode?: boolean;
  onOpenSources: () => void;
  onSelectCitation: (citation: SourceCitation) => void;
  onOpenReport?: () => void;
  onOpenAbout?: () => void;
  onOpenFaq?: () => void;
  pendingAgentTask?: AgentTaskCheckpoint | null;
  onActionAgentTask?: (task: AgentTaskCheckpoint) => void;
  onCompleteAgentTask?: (taskId: string) => void;
  onDismissAgentTask?: (taskId: string) => void;
  embeddedInJournal?: boolean;
  onCloseHelper?: () => void;
  helperExpanded?: boolean;
  onToggleHelperExpand?: () => void;
  onOpenThreadHistory?: () => void;
  pendingReviewCount?: number;
  onOpenTrainingCenter?: (tab?: "selfplay" | "teach" | "vision") => void;
  onTeachMessage?: (params: {
    messageId: string;
    questionText: string;
    answerVi: string;
    answerEn?: string;
    synonyms: string[];
    approveNow: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveScanForTraining?: (params: {
    messageId: string;
    scan: ScanResult;
    label: ActiveClassKey;
  }) => Promise<{ ok: boolean; saved: boolean; totalCount: number }>;
}

const RELEASE_BANNER_STORAGE_KEY = "nhan_xanh_release_banner_v042";

function ReleaseStatusStrip({
  language,
  onOpenAbout,
}: {
  language: AppLanguage;
  onOpenAbout?: () => void;
}) {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return (
        typeof window !== "undefined" &&
        window.localStorage.getItem(RELEASE_BANNER_STORAGE_KEY) === "dismissed"
      );
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const isEn = language === "en";

  const handleDismiss = () => {
    setDismissed(true);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RELEASE_BANNER_STORAGE_KEY, "dismissed");
      }
    } catch {
      // ignore storage errors on restricted browsers
    }
  };

  return (
    <div
      role="region"
      aria-label={
        isEn ? "Latest release updates" : "Trạng thái cập nhật phiên bản mới"
      }
      className="safe-px flex shrink-0 items-center justify-between gap-2 border-b border-[#D4E3D8] bg-[#E7F1EA]/75 py-1.5 text-[11px] leading-snug text-[#1B4B2C] sm:text-xs"
    >
      <button
        type="button"
        onClick={() => onOpenAbout?.()}
        disabled={!onOpenAbout}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left transition-colors hover:text-[#143A21] disabled:cursor-default"
      >
        <span className="min-w-0 truncate">
          <strong className="font-semibold">
            {isEn ? "Updated:" : "Cập nhật mới:"}
          </strong>{" "}
          {isEn
            ? "v0.4.2 (UI overhaul: Word & Sheets Times New Roman, 5-disease guide + Google AI search) · v0.4.1"
            : "v0.4.2 (Đại tu giao diện: Word & Bảng tính Times New Roman, 5 bệnh nhãn + tìm kiếm Google) · v0.4.1"}
        </span>
        {onOpenAbout ? (
          <span className="shrink-0 font-semibold underline underline-offset-2">
            {isEn ? "Details" : "Xem"}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={
          isEn ? "Dismiss update status" : "Ẩn dòng trạng thái cập nhật"
        }
        title={isEn ? "Dismiss" : "Ẩn"}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#355440] transition-colors hover:bg-[#D4E3D8]/70 hover:text-[#143A21]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function formatMessageTime(iso: string, isEn: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(isEn ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export const ChatView = forwardRef<ChatViewHandle, ChatViewProps>(
  function ChatView(
    {
      language,
      activeThreadTitle,
      messages,
      isStreaming,
      chatError,
      contextResult,
      devModeActive,
      threshold,
      bridgeState,
      autoBridgeEnabled = true,
      networkLabel = "",
      networkEligible = false,
      localModelName,
      pendingClearChatConfirm,
      crossCheckingMsgId,
      crossCheckErrors,
      onChangeLanguage,
      onToggleBridge,
      onConfirmClearChat,
      onCancelClearChat,
      onClearContext,
      onSendMessage,
      onSearchWeb,
      onSelectSample,
      onCrossCheckScan,
      onRequestCameraOpen,
      onRequestFileOpen,
      onRequestMicPermission,
      onShowPermissionStatus,
      onUpdateScanFollowUp,
      onRetryScanUpload,
      onOpenSidebar,
      sidebarCollapsed,
      onToggleSidebarCollapse,
      onNewChat,
      onOpenGuide,
      onLogoDevTrigger,
      activeSourceCount,
      hasWeatherContext,
      serverOfflineMode = false,
      onOpenSources,
      onSelectCitation,
      onOpenReport,
      onOpenAbout,
      onOpenFaq,
      pendingAgentTask = null,
      onActionAgentTask,
      onCompleteAgentTask,
      onDismissAgentTask,
      embeddedInJournal = false,
      onCloseHelper,
      helperExpanded = false,
      onToggleHelperExpand,
      onOpenThreadHistory,
      pendingReviewCount = 0,
      onOpenTrainingCenter,
      onTeachMessage,
      onSaveScanForTraining,
    },
    ref
  ) {
    const [draft, setDraft] = useState("");
    const [isListening, setIsListening] = useState(false);
    const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
    const [toolbarExpanded, setToolbarExpanded] = useState(true);
    const [toggledFollowUpIds, setToggledFollowUpIds] = useState<
      Record<string, boolean>
    >({});
    const [pacingSecondsLeft, setPacingSecondsLeft] = useState<number>(0);
    const [teachingMsgId, setTeachingMsgId] = useState<string | null>(null);
    const teachEditorRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
      if (!teachingMsgId) return;
      const timer = window.setTimeout(() => {
        teachEditorRef.current?.scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        });
      }, 60);
      return () => window.clearTimeout(timer);
    }, [teachingMsgId]);
    const [teachQuestionDraft, setTeachQuestionDraft] = useState("");
    const [teachAnswerVi, setTeachAnswerVi] = useState("");
    const [teachAnswerEn, setTeachAnswerEn] = useState("");
    const [teachSynonyms, setTeachSynonyms] = useState("");
    const [teachBusy, setTeachBusy] = useState(false);
    const [teachFeedback, setTeachFeedback] = useState<
      Record<string, { ok: boolean; text: string }>
    >({});
    const [relabelOpenMsgId, setRelabelOpenMsgId] = useState<string | null>(null);
    const [relabelChoice, setRelabelChoice] = useState<
      Record<string, ActiveClassKey>
    >({});
    const [relabelBusyMsgId, setRelabelBusyMsgId] = useState<string | null>(null);
    const [relabelFeedback, setRelabelFeedback] = useState<
      Record<string, { ok: boolean; text: string }>
    >({});

    const findPrecedingUserQuestion = (msgIdx: number): string => {
      for (let i = msgIdx - 1; i >= 0; i -= 1) {
        const candidate = messages[i];
        if (candidate && candidate.role === "user" && candidate.text?.trim()) {
          return candidate.text.trim();
        }
      }
      return "";
    };

    const handleOpenTeachEditor = (msgId: string, msgIdx: number, existingText: string) => {
      if (teachingMsgId === msgId) {
        setTeachingMsgId(null);
        return;
      }
      const prevQ = findPrecedingUserQuestion(msgIdx);
      setTeachQuestionDraft(prevQ);
      setTeachAnswerVi(isEn ? "" : existingText);
      setTeachAnswerEn(isEn ? existingText : "");
      setTeachSynonyms("");
      setTeachingMsgId(msgId);
    };

    const handleSubmitTeachEditor = async (msgId: string, approveNow: boolean) => {
      if (!onTeachMessage || teachBusy) return;
      const q = teachQuestionDraft.trim();
      const ansVi = teachAnswerVi.trim() || teachAnswerEn.trim();
      const ansEn = teachAnswerEn.trim();
      if (q.length < 4 || ansVi.length < 12) {
        setTeachFeedback((prev) => ({
          ...prev,
          [msgId]: {
            ok: false,
            text: isEn
              ? "Please enter a question (4+ chars) and an answer (12+ chars)."
              : "Vui lòng nhập câu hỏi (≥ 4 ký tự) và câu trả lời (≥ 12 ký tự).",
          },
        }));
        return;
      }
      setTeachBusy(true);
      try {
        const synonyms = teachSynonyms
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);
        const res = await onTeachMessage({
          messageId: msgId,
          questionText: q,
          answerVi: ansVi,
          ...(ansEn ? { answerEn: ansEn } : {}),
          synonyms,
          approveNow,
        });
        if (res.ok) {
          setTeachingMsgId(null);
          setTeachFeedback((prev) => ({
            ...prev,
            [msgId]: {
              ok: true,
              text: approveNow
                ? isEn
                  ? "Saved & taught local AI on this device."
                  : "Đã lưu và dạy ngay cho AI cục bộ trên máy này."
                : isEn
                  ? "Saved to the Quick Approval Queue for review."
                  : "Đã lưu vào Hàng chờ duyệt nhanh để bạn kiểm tra.",
            },
          }));
        } else {
          setTeachFeedback((prev) => ({
            ...prev,
            [msgId]: {
              ok: false,
              text:
                res.error ||
                (isEn
                  ? "Blocked by safety screening. Please avoid dosage instructions."
                  : "Bị chặn bởi bộ lọc an toàn. Tránh kê liều thuốc hóa học."),
            },
          }));
        }
      } finally {
        setTeachBusy(false);
      }
    };

    const handleConfirmSaveScan = async (msgId: string, scan: ScanResult) => {
      if (!onSaveScanForTraining || relabelBusyMsgId) return;
      const fallbackLabel: ActiveClassKey = isActiveClassKey(scan.label)
        ? scan.label
        : "choi_rong";
      const chosenLabel: ActiveClassKey =
        relabelChoice[msgId] ?? fallbackLabel;
      setRelabelBusyMsgId(msgId);
      try {
        const res = await onSaveScanForTraining({
          messageId: msgId,
          scan,
          label: chosenLabel,
        });
        if (res.ok) {
          setRelabelOpenMsgId(null);
          setRelabelFeedback((prev) => ({
            ...prev,
            [msgId]: {
              ok: true,
              text: res.saved
                ? isEn
                  ? `Saved to browser image trainer (${res.totalCount} photos total).`
                  : `Đã lưu vào kho ảnh huấn luyện trên máy (${res.totalCount} ảnh).`
                : isEn
                  ? "This photo is already in your local training set."
                  : "Ảnh này đã có trong kho ảnh huấn luyện trên máy.",
            },
          }));
        } else {
          setRelabelFeedback((prev) => ({
            ...prev,
            [msgId]: {
              ok: false,
              text: isEn
                ? "Could not save photo for training."
                : "Chưa thể lưu ảnh này để huấn luyện.",
            },
          }));
        }
      } finally {
        setRelabelBusyMsgId(null);
      }
    };

    useEffect(() => {
      if (!isStreaming) {
        setPacingSecondsLeft(0);
        return;
      }
      setPacingSecondsLeft(3);
      const timer = window.setInterval(() => {
        setPacingSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
      }, 1000);
      return () => window.clearInterval(timer);
    }, [isStreaming]);

    const endRef = useRef<HTMLDivElement>(null);
    const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
    const baseDraftRef = useRef("");

    const isEn = language === "en";
    const t = getTranslations(language);
    const c = t.chat;
    const s = t.screen;
    const samples = getFarmerSamples(language);
    const { tapHint, handleLogoClick } = useDevTapTrigger(
      language,
      devModeActive,
      onLogoDevTrigger
    );
    const answerOptions: Array<{ value: FollowUpAnswer; label: string }> = [
      { value: "yes", label: s.yes },
      { value: "no", label: s.no },
      { value: "unknown", label: s.unknown },
    ];

    useEffect(() => {
      endRef.current?.scrollIntoView({
        behavior: "auto",
        block: "end",
      });
    }, [messages, isStreaming]);

    useEffect(() => {
      return () => {
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore cleanup stop errors.
        }
      };
    }, []);

    const stopListening = () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors.
      }
      recognitionRef.current = null;
      setIsListening(false);
    };

    const startVoiceRecognition = (langOverride?: AppLanguage) => {
      setVoiceNotice(null);

      const win = window as WindowWithSpeech;
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechCtor) {
        onShowPermissionStatus("microphone", "unsupported");
        return;
      }

      try {
        if (recognitionRef.current) {
          recognitionRef.current.stop();
          recognitionRef.current = null;
        }
        const activeLang = langOverride || language;
        const recognition = new SpeechCtor();
        recognition.lang = activeLang === "en" ? "en-US" : "vi-VN";
        recognition.interimResults = true;
        recognition.continuous = false;
        baseDraftRef.current = draft.trim();

        recognition.onresult = (event) => {
          let spoken = "";
          for (let i = 0; i < event.results.length; i += 1) {
            spoken += event.results[i]?.[0]?.transcript || "";
          }
          const combined = [baseDraftRef.current, spoken.trim()]
            .filter(Boolean)
            .join(" ");
          setDraft(combined);
        };

        recognition.onerror = (event) => {
          if (
            event.error === "not-allowed" ||
            event.error === "service-not-allowed"
          ) {
            onShowPermissionStatus("microphone", "denied");
          } else if (event.error !== "aborted") {
            setVoiceNotice(c.voiceNotClear);
          }
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognition.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch {
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceNotice(c.voiceStartError);
      }
    };

    useImperativeHandle(ref, () => ({
      startVoiceRecognition: () => startVoiceRecognition(),
    }));

    const handleMicClick = () => {
      setVoiceNotice(null);
      if (isListening) {
        stopListening();
        return;
      }
      const win = window as WindowWithSpeech;
      if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
        onShowPermissionStatus("microphone", "unsupported");
        return;
      }
      onRequestMicPermission();
    };

    const handleSwitchVoiceLanguage = (nextLang: AppLanguage) => {
      onChangeLanguage(nextLang);
      if (isListening) {
        stopListening();
        window.setTimeout(() => startVoiceRecognition(nextLang), 150);
      }
    };

    const submitText = (text: string, forceWebSearch = false) => {
      const clean = text.trim();
      if (!clean || isStreaming) return;
      if (isListening) stopListening();
      setVoiceNotice(null);
      setDraft("");
      if (forceWebSearch && onSearchWeb) {
        onSearchWeb(clean);
      } else {
        onSendMessage(clean);
      }
    };

    const handleSubmit = (e: FormEvent) => {
      e.preventDefault();
      submitText(draft, false);
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitText(draft);
      }
    };

    const toggleFollowUpForMsg = (msgId: string, currentlyOpen: boolean) => {
      setToggledFollowUpIds((prev) => ({ ...prev, [msgId]: !currentlyOpen }));
    };

    const getTone = (scan: ScanResult) => {
      const label = scan.followUpSummary?.topLabel || scan.label;
      if (scan.status === "not_leaf" || label === "khong_phai_la_nhan") {
        return {
          box: "bg-[#F0F2F0] text-[#525B50]",
          heading: "text-[#1F241E]",
          bar: "bg-[#7A8478]",
          Icon: HelpCircle,
        };
      }
      if (label === "choi_rong") {
        return {
          box: "bg-[#FBEAE7] text-[#A63A2B]",
          heading: "text-[#7A271C]",
          bar: "bg-[#A63A2B]",
          Icon: AlertTriangle,
        };
      }
      if (scan.status === "uncertain") {
        return {
          box: "bg-[#FBF0DF] text-[#B45309]",
          heading: "text-[#8A3F06]",
          bar: "bg-[#B45309]",
          Icon: HelpCircle,
        };
      }
      return {
        box: "bg-[#E7F1EA] text-[#24613A]",
        heading: "text-[#1B4B2C]",
        bar: "bg-[#24613A]",
        Icon: CheckCircle2,
      };
    };

    const hasDraft = draft.trim().length > 0;
    const headerTitle =
      messages.length > 0 ? activeThreadTitle : "Nhãn Xanh";

    return (
      <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[#FBF8F1]">
        {embeddedInJournal ? (
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#E4DCCB] bg-[#FBF8F1]/90 px-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onOpenThreadHistory ?? onOpenSidebar}
                title={isEn ? "Chat history" : "Lịch sử trò chuyện"}
                aria-label={isEn ? "Chat history" : "Lịch sử trò chuyện"}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#DDD5C5] bg-white px-2 text-xs font-medium text-[#1F241E] hover:bg-[#F3EDE0] whitespace-nowrap"
              >
                <PanelLeftOpen className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                <span>{isEn ? "History" : "Lịch sử"}</span>
              </button>
              <span className="truncate text-xs font-semibold text-[#1F241E] sm:text-sm">
                {messages.length > 0
                  ? activeThreadTitle
                  : isEn
                    ? "AI Helper"
                    : "Trợ lý AI hỗ trợ"}
              </span>
              {contextResult ? (
                <span className="hidden truncate text-xs text-[#525B50] sm:inline">
                  ·{" "}
                  {`${c.contextPrefix} ${getLocalizedClassName(
                    language,
                    contextResult.label,
                    contextResult.name
                  )} (${formatPercent(contextResult.confidence)})`}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {contextResult ? (
                <button
                  type="button"
                  onClick={onClearContext}
                  title={c.detachContext}
                  aria-label={c.detachContextAria}
                  className="inline-flex h-7 items-center gap-1 rounded border border-[#DDD5C5] bg-white px-2 text-xs font-medium text-[#525B50] hover:bg-[#F3EDE0]"
                >
                  <X className="h-3 w-3" />
                  <span className="hidden sm:inline">{c.detachContext}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#DDD5C5] bg-white px-2 text-xs font-semibold text-[#1F241E] hover:bg-[#F3EDE0] whitespace-nowrap"
              >
                <SquarePen className="h-3.5 w-3.5 text-[#24613A]" />
                <span className="hidden sm:inline">
                  {isEn ? "New" : "Cuộc mới"}
                </span>
              </button>
              {onToggleHelperExpand ? (
                <button
                  type="button"
                  onClick={onToggleHelperExpand}
                  title={
                    helperExpanded
                      ? isEn
                        ? "Compact panel"
                        : "Thu gọn khung"
                      : isEn
                        ? "Expand panel"
                        : "Mở rộng khung"
                  }
                  aria-label={
                    helperExpanded
                      ? isEn
                        ? "Compact panel"
                        : "Thu gọn khung"
                      : isEn
                        ? "Expand panel"
                        : "Mở rộng khung"
                  }
                  className="hidden h-7 w-7 items-center justify-center rounded border border-[#DDD5C5] bg-white text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E] lg:inline-flex"
                >
                  {helperExpanded ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : null}
              {onCloseHelper ? (
                <button
                  type="button"
                  data-testid="close-ai-helper-btn"
                  onClick={onCloseHelper}
                  title={isEn ? "Close AI Helper" : "Đóng Trợ lý AI"}
                  aria-label={isEn ? "Close AI Helper" : "Đóng Trợ lý AI"}
                  className="inline-flex h-7 items-center gap-1 rounded border border-[#DDD5C5] bg-white px-2 text-xs font-semibold text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E] whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{isEn ? "Close" : "Đóng"}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <header className="flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-[#DDD5C5] bg-white px-2.5 sm:px-4">
            <div className="relative flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label={
                  isEn ? "Open conversation history" : "Mở lịch sử trò chuyện"
                }
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#1F241E] hover:bg-[#F3EDE0] md:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              {sidebarCollapsed ? (
                <button
                  type="button"
                  onClick={onToggleSidebarCollapse}
                  title={isEn ? "Expand sidebar" : "Mở rộng thanh bên"}
                  aria-label={isEn ? "Expand sidebar" : "Mở rộng thanh bên"}
                  className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD5C5] text-[#525B50] hover:bg-[#FBF8F1] hover:text-[#1F241E] md:inline-flex"
                >
                  <PanelLeftOpen className="h-[18px] w-[18px]" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleLogoClick}
                aria-label="Nhãn Xanh"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C]"
              >
                <Leaf className="h-4 w-4" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="truncate text-sm font-semibold leading-tight text-[#1F241E] sm:text-base">
                    {headerTitle}
                  </h1>
                  {devModeActive ? (
                    <button
                      type="button"
                      onClick={onLogoDevTrigger}
                      className="shrink-0 rounded border border-[#C6D8CB] bg-[#E7F1EA] px-1.5 py-0.5 text-[9px] font-bold text-[#1B4B2C]"
                    >
                      DEV
                    </button>
                  ) : null}
                </div>
                {contextResult ? (
                  <p className="truncate text-[11px] leading-tight text-[#525B50]">
                    {`${c.contextPrefix} ${getLocalizedClassName(
                      language,
                      contextResult.label,
                      contextResult.name
                    )} · ${formatPercent(contextResult.confidence)}`}
                  </p>
                ) : null}
              </div>

              {tapHint ? (
                <span
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none absolute left-10 top-full z-40 mt-1 whitespace-nowrap rounded-lg bg-[#1F241E] px-2.5 py-1 text-xs font-medium text-white"
                >
                  {tapHint}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {contextResult ? (
                <button
                  type="button"
                  onClick={onClearContext}
                  title={c.detachContext}
                  aria-label={c.detachContextAria}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#DDD5C5] px-2 text-xs font-medium text-[#525B50] hover:bg-[#FBF8F1]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{c.detachContext}</span>
                </button>
              ) : null}

              <PWAInstallButton language={language} />

              <button
                type="button"
                onClick={onOpenGuide}
                title={t.guide.replayLabel}
                aria-label={t.guide.replayAria}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1B4B2C]"
              >
                <HelpCircle className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                data-tour="lang-mobile"
                onClick={() => onChangeLanguage(isEn ? "vi" : "en")}
                aria-label={t.langSwitchAria}
                className="inline-flex h-9 items-center rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] px-2 text-xs font-semibold text-[#1B4B2C] hover:bg-[#E7F1EA]"
              >
                {isEn ? "EN" : "VI"}
              </button>

              {onOpenReport ? (
                <button
                  type="button"
                  onClick={onOpenReport}
                  title={isEn ? "Report error & rate" : "Báo lỗi & đánh giá"}
                  aria-label={
                    isEn ? "Report error & rate" : "Báo lỗi & đánh giá"
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#525B50] hover:bg-[#E7F1EA] hover:text-[#1B4B2C]"
                >
                  <Flag className="h-[17px] w-[17px]" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={onNewChat}
                title={isEn ? "New chat" : "Cuộc mới"}
                aria-label={isEn ? "New chat" : "Cuộc mới"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#1F241E] hover:bg-[#F3EDE0]"
              >
                <SquarePen className="h-[18px] w-[18px]" />
              </button>
            </div>
          </header>
        )}

        <OfflineIndicator language={language} />
        {!embeddedInJournal ? (
          <ReleaseStatusStrip language={language} onOpenAbout={onOpenAbout} />
        ) : null}

        {/* Scrollable message canvas */}
        <div className="nx-scroll-touch min-h-0 flex-1 overflow-y-auto px-3 py-3.5 sm:px-5 sm:py-5">
          <div className="mx-auto flex w-full max-w-3xl flex-col space-y-3 sm:space-y-3.5">
            {messages.length === 0 ? (
              <div className="mx-auto flex w-full max-w-2xl flex-col py-3 sm:py-6">
                <div className="rounded-2xl border border-[#DDD5C5] bg-white p-5 sm:p-6">
                  <p className="text-xs font-semibold text-[#24613A]">
                    {isEn
                      ? "Longan diseases · Google-style AI Search & Photo Screening"
                      : "Bệnh cây nhãn · Trợ lý AI & Tìm kiếm kiểu Google"}
                  </p>
                  <h2 className="headline-balance mt-1 font-serif text-2xl font-semibold text-[#1F241E]">
                    {isEn
                      ? "Ask AI, search the web, or screen a leaf photo"
                      : "Tìm kiếm Google, hỏi đáp AI hoặc chụp soi lá"}
                  </h2>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#3D463C]">
                    {isEn
                      ? "Longan orchard knowledge, weather, and your notes are checked first; when online, search any topic like Google with source links."
                      : "Hệ thống ưu tiên dữ liệu cây nhãn, thời tiết và sổ vườn trước; khi có mạng có thể tìm bất kỳ chủ đề nào như Google kèm link kết quả."}
                  </p>

                  {/* Google-style instant search bar */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitText(draft, Boolean(onSearchWeb));
                    }}
                    className="mt-3.5 flex items-center gap-2 rounded-xl border border-[#C6D8CB] bg-[#FBF8F1] p-1.5 focus-within:border-[#24613A] focus-within:bg-white"
                  >
                    <Search className="ml-2 h-4 w-4 shrink-0 text-[#24613A]" />
                    <input
                      type="text"
                      data-testid="ai-google-search-input"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={
                        isEn
                          ? "Search Google or ask about longan diseases…"
                          : "Tìm như Google hoặc hỏi bệnh cây nhãn…"
                      }
                      className="min-h-[38px] min-w-0 flex-1 bg-transparent px-1 text-sm text-[#1F241E] placeholder:text-[#6B756A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="ai-google-search-submit"
                      disabled={!draft.trim() || isStreaming}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-[#24613A] px-3 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#1B4B2C] disabled:bg-[#DDD5C5] disabled:text-[#6B756A]"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0" />
                      <span>{isEn ? "Search" : "Tìm kiếm"}</span>
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => {
                      setVoiceNotice(null);
                      onRequestCameraOpen();
                    }}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#24613A] bg-white px-4 text-sm font-semibold text-[#1B4B2C] hover:bg-[#E7F1EA]"
                  >
                    <Camera className="h-4.5 w-4.5 shrink-0" />
                    <span>
                      {isEn
                        ? "Take a leaf photo now"
                        : "Chụp lá kiểm tra ngay"}
                    </span>
                  </button>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceNotice(null);
                        onRequestFileOpen();
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-2.5 text-xs font-semibold text-[#1F241E] hover:bg-[#F3EDE0] sm:text-sm"
                    >
                      <ImagePlus className="h-4 w-4 shrink-0 text-[#24613A]" />
                      <span className="truncate">
                        {isEn ? "From files" : "Chọn ảnh từ máy"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFaq?.()}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-2.5 text-xs font-semibold text-[#1F241E] hover:bg-[#F3EDE0] sm:text-sm"
                    >
                      <BookOpen className="h-4 w-4 shrink-0 text-[#24613A]" />
                      <span className="truncate">
                        {isEn ? "Question combos" : "Tổ hợp câu hỏi"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Flat hairline sample cards */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 px-0.5">
                    <span className="text-xs font-semibold text-[#525B50]">
                      {s.samplesTitle}
                    </span>
                    <span className="text-[11px] text-[#6B756A]">
                      {isEn ? "Tap to screen" : "Nhấn để thử sàng lọc"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {samples.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => onSelectSample(sample)}
                        className="flex min-w-0 items-center gap-2 rounded-xl border border-[#DDD5C5] bg-white p-2 text-left hover:border-[#24613A]"
                      >
                        <img
                          src={sample.thumbSrc || sample.src}
                          alt={sample.alt}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-12 w-14 shrink-0 rounded-lg bg-[#E7F1EA] object-cover sm:h-14 sm:w-16"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[#1F241E] sm:text-sm">
                            {sample.label}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#525B50]">
                            {sample.caption}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2-column concise quick questions */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {c.quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => submitText(prompt)}
                      className="flex min-h-[46px] items-center rounded-xl border border-[#DDD5C5] bg-white px-3.5 py-2 text-left text-sm font-medium leading-snug text-[#1F241E] hover:border-[#24613A] hover:bg-[#E7F1EA]/40"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isUser = msg.role === "user";
                const msgTime = formatMessageTime(msg.createdAt, isEn);

                if (msg.imageThumb && isUser) {
                  return (
                    <div key={msg.id} className="nx-msg-in flex justify-end">
                      <div className="max-w-[82%] space-y-1.5 rounded-2xl rounded-br-sm border border-[#C6D8CB] bg-[#E7F1EA] p-2 text-[#15241A] sm:max-w-[68%]">
                        <img
                          src={msg.imageThumb}
                          alt={
                            isEn
                              ? "Longan leaf photo you sent"
                              : "Ảnh lá nhãn bạn gửi"
                          }
                          referrerPolicy="no-referrer"
                          className="max-h-56 w-full rounded-xl object-cover"
                        />
                        <div className="flex items-end justify-between gap-3 px-1.5 pb-0.5">
                          {msg.text ? (
                            <p className="text-sm leading-snug sm:text-[15px]">
                              {msg.text}
                            </p>
                          ) : (
                            <span />
                          )}
                          {msgTime ? (
                            <span className="shrink-0 text-[10px] text-[#355440] tabular-nums">
                              {msgTime}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (msg.scanLoading) {
                  return (
                    <div
                      key={msg.id}
                      className="nx-msg-in flex items-end gap-2 justify-start"
                    >
                      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DDD5C5] bg-white text-[#24613A] sm:flex">
                        <Leaf className="h-4 w-4" />
                      </span>
                      <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-sm border border-[#DDD5C5] bg-white px-4 py-3 text-sm text-[#525B50]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                        <span>{c.analyzingBubble}</span>
                      </div>
                    </div>
                  );
                }

                if (msg.scanError) {
                  return (
                    <div
                      key={msg.id}
                      className="nx-msg-in flex items-end gap-2 justify-start"
                    >
                      <div className="inline-flex max-w-[90%] items-start gap-2 rounded-2xl rounded-bl-sm border border-[#E2B9B2] bg-[#FBEAE7] px-4 py-3 text-sm text-[#7A271C]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A63A2B]" />
                        <span>{msg.scanError}</span>
                      </div>
                    </div>
                  );
                }

                if (msg.scanResult) {
                  const scan = msg.scanResult;
                  const tone = getTone(scan);
                  const ToneIcon = tone.Icon;
                  const activeLabel =
                    scan.followUpSummary?.topLabel || scan.label;
                  const activeConf =
                    scan.followUpSummary?.topProbability ?? scan.confidence;
                  const displayClassName = getLocalizedClassName(
                    language,
                    activeLabel,
                    scan.name
                  );
                  const explicitToggle = toggledFollowUpIds[msg.id];
                  const isFollowOpen =
                    explicitToggle !== undefined
                      ? explicitToggle
                      : scan.status === "uncertain";
                  const isCrossCheckingThis = crossCheckingMsgId === msg.id;
                  const crossCheckErr = crossCheckErrors[msg.id];

                  return (
                    <div
                      key={msg.id}
                      className="nx-msg-in flex items-end gap-2 justify-start"
                    >
                      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DDD5C5] bg-white text-[#24613A] sm:flex">
                        <Leaf className="h-4 w-4" />
                      </span>
                      <div className="w-full max-w-[92%] space-y-3 rounded-2xl rounded-bl-sm border border-[#DDD5C5] bg-white p-3.5 sm:max-w-[82%] sm:p-4">
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone.box}`}
                          >
                            <ToneIcon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-[#6B756A]">
                              {c.resultCardLabel}
                            </div>
                            <div
                              className={`text-base font-bold leading-snug sm:text-lg ${tone.heading}`}
                            >
                              {displayClassName}
                            </div>
                          </div>
                          {msgTime ? (
                            <span className="shrink-0 text-[10px] text-[#6B756A] tabular-nums">
                              {msgTime}
                            </span>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-baseline justify-between text-xs text-[#525B50]">
                            <span>{c.confidenceLabel}</span>
                            <span className="font-bold text-[#1F241E] tabular-nums">
                              {formatPercent(activeConf)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0F2F0]">
                            <div
                              className={`h-full rounded-full ${tone.bar}`}
                              style={{
                                width: `${Math.round(activeConf * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        {scan.contextUsed && scan.contextSummary ? (
                          <div className="rounded-xl bg-[#E7F1EA]/70 px-3 py-2 text-xs leading-relaxed text-[#1B4B2C]">
                            <span className="font-semibold text-[#24613A]">
                              {isEn
                                ? "Combined with chat notes: "
                                : "Đã kết hợp lời kể trong chat: "}
                            </span>
                            <span className="text-[#1F241E]">
                              {scan.contextSummary}
                            </span>
                          </div>
                        ) : null}

                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#1F241E] sm:text-[15px]">
                          {scan.detailedExplanation || scan.message}
                        </p>

                        {scan.observations.length > 0 ? (
                          <div className="space-y-1.5 border-t border-[#F0F2F0] pt-2.5">
                            <div className="text-xs font-semibold text-[#1F241E]">
                              {s.observationsHeading}
                            </div>
                            <ul className="space-y-1 text-xs leading-relaxed text-[#525B50] sm:text-sm">
                              {scan.observations.map((obs, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#24613A]"
                                  />
                                  <span>{obs}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {scan.source === "mobilenet_tfjs" ||
                        localModelName ||
                        scan.crossCheck ? (
                          <div className="rounded-xl border border-[#DCE2DB] bg-[#F5F7F5] p-3">
                            {scan.crossCheck ? (
                              <div className="space-y-1 text-xs sm:text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="font-semibold text-[#24613A]">
                                    {s.crossCheckDone}
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      scan.label === scan.crossCheck.label
                                        ? "text-[#1B4B2C]"
                                        : "text-[#9A5B0A]"
                                    }`}
                                  >
                                    {scan.label === scan.crossCheck.label
                                      ? isEn
                                        ? "Agreed"
                                        : "Trùng khớp"
                                      : isEn
                                        ? "Differ — check closer"
                                        : "Khác nhau — nên xem kỹ"}
                                  </span>
                                </div>
                                <div className="text-[#1F241E]">
                                  <span className="text-[#525B50]">
                                    {scan.source === "mobilenet_tfjs"
                                      ? isEn
                                        ? "Local check: "
                                        : "Đối chiếu cục bộ: "
                                      : isEn
                                        ? "Local vision model: "
                                        : "Mô hình ảnh cục bộ: "}
                                  </span>
                                  <span className="font-semibold">
                                    {getLocalizedClassName(
                                      language,
                                      scan.crossCheck.label,
                                      scan.crossCheck.name
                                    )}{" "}
                                    ·{" "}
                                    <span className="tabular-nums">
                                      {formatPercent(scan.crossCheck.confidence)}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <span className="text-xs text-[#525B50]">
                                  {scan.source === "mobilenet_tfjs"
                                    ? s.crossCheckPrompt
                                    : isEn
                                      ? "Compare with local vision model on this device."
                                      : "Đối chiếu thêm với mô hình ảnh cục bộ trên máy."}
                                </span>
                                <button
                                  type="button"
                                  data-testid="compare-two-ai-btn"
                                  disabled={isCrossCheckingThis}
                                  onClick={() => onCrossCheckScan(msg.id, scan)}
                                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#24613A] bg-white px-3 text-xs font-semibold text-[#24613A] hover:bg-[#E7F1EA] disabled:opacity-60"
                                >
                                  {isCrossCheckingThis ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      <span>{s.crossCheckRunning}</span>
                                    </>
                                  ) : (
                                    <span>
                                      {isEn
                                        ? "Verify locally"
                                        : "Đối chiếu cục bộ"}
                                    </span>
                                  )}
                                </button>
                              </div>
                            )}
                            {crossCheckErr ? (
                              <p className="mt-1.5 text-xs text-[#A63A2B]">
                                {crossCheckErr}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        {devModeActive ? (
                          <div className="space-y-1.5 rounded-xl border border-[#C6D8CB] bg-[#F5F7F5] p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1B4B2C]">
                              <span>
                                {isEn
                                  ? "Developer diagnostics"
                                  : "Chi tiết kỹ thuật (Dev)"}
                              </span>
                              <span className="font-mono text-[11px] text-[#525B50]">
                                {scan.source} · thr=
                                {Math.round(threshold * 100)}%
                              </span>
                            </div>
                            {scan.top3.length > 0 ? (
                              <div className="space-y-0.5">
                                {scan.top3.map((item) => (
                                  <div
                                    key={item.label}
                                    className="flex items-center justify-between font-mono text-[11px] text-[#1F241E]"
                                  >
                                    <span>{item.label}</span>
                                    <span className="font-semibold tabular-nums">
                                      {formatPercent(item.probability)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {msg.uploadState?.status === "uploading" ? (
                          <div className="flex items-center gap-1.5 text-xs text-[#525B50]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#24613A]" />
                            <span>{c.uploadUploading}</span>
                          </div>
                        ) : msg.uploadState?.status === "sent" ? (
                          <div className="flex items-center gap-1.5 text-xs font-medium text-[#24613A]">
                            <CloudCheck className="h-3.5 w-3.5" />
                            <span>{c.uploadSent}</span>
                          </div>
                        ) : msg.uploadState?.status === "skipped_sample" ? (
                          <div className="flex items-center gap-1.5 text-xs text-[#525B50]">
                            <CloudOff className="h-3.5 w-3.5" />
                            <span>{s.uploadSkippedSample}</span>
                          </div>
                        ) : msg.uploadState?.status === "skipped_opt_out" ? (
                          <div className="flex items-center gap-1.5 text-xs text-[#525B50]">
                            <CloudOff className="h-3.5 w-3.5" />
                            <span>{c.uploadSkippedOptOut}</span>
                          </div>
                        ) : msg.uploadState?.status === "error" ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FBEAE7] px-3 py-2 text-xs text-[#7A271C]">
                            <span>{msg.uploadState.message}</span>
                            <button
                              type="button"
                              onClick={() => onRetryScanUpload(msg.id)}
                              className="font-semibold underline"
                            >
                              {c.uploadRetry}
                            </button>
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() =>
                            toggleFollowUpForMsg(msg.id, isFollowOpen)
                          }
                          className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#DCE2DB] bg-[#F5F7F5] px-3.5 text-left text-xs font-semibold text-[#1F241E] transition-colors hover:bg-[#E7F1EA] sm:text-sm"
                        >
                          <span className="truncate">{c.followUpToggle}</span>
                          {isFollowOpen ? (
                            <ChevronUp className="h-4 w-4 shrink-0" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0" />
                          )}
                        </button>

                        {isFollowOpen ? (
                          <div className="space-y-2.5 rounded-xl bg-[#F5F7F5] p-3">
                            {FOLLOWUP_QUESTIONS.map((q, idx) => {
                              const selected = scan.followUpAnswers?.[q.id];
                              const localQ = t.followUpQuestions[q.id];
                              return (
                                <div key={q.id} className="space-y-1.5">
                                  <div className="text-xs font-semibold text-[#1F241E] sm:text-sm">
                                    {idx + 1}. {localQ.prompt}
                                  </div>
                                  <div className="followup-options-grid">
                                    {answerOptions.map((opt) => {
                                      const active = selected === opt.value;
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          onClick={() =>
                                            onUpdateScanFollowUp(scan.id, {
                                              ...(scan.followUpAnswers || {}),
                                              [q.id]:
                                                selected === opt.value
                                                  ? undefined
                                                  : opt.value,
                                            })
                                          }
                                          className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors ${
                                            active
                                              ? "border-[#24613A] bg-[#24613A] text-white"
                                              : "border-[#CFD6CE] bg-white text-[#1F241E] hover:bg-[#E7F1EA]"
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                            {scan.followUpSummary ? (
                              <div className="rounded-lg bg-white p-2.5 text-xs sm:text-sm">
                                <div className="font-semibold text-[#24613A]">
                                  {isEn
                                    ? getLocalizedClassName(
                                        language,
                                        scan.followUpSummary.topLabel,
                                        scan.followUpSummary.actionTitle
                                      )
                                    : scan.followUpSummary.actionTitle}
                                </div>
                                <p className="mt-0.5 text-[#525B50]">
                                  {isEn
                                    ? t.statusDefaultAdvice[
                                        scan.followUpSummary.topLabel
                                      ] || scan.followUpSummary.actionSummary
                                    : scan.followUpSummary.actionSummary}
                                </p>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {scan.citations && scan.citations.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-[#525B50]">
                            <span>{isEn ? "Sources:" : "Nguồn:"}</span>
                            {scan.citations.map((cit, idx) => (
                              <span
                                key={cit.id}
                                className="inline-flex items-center gap-1.5"
                              >
                                {idx > 0 ? (
                                  <span aria-hidden="true">·</span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => onSelectCitation(cit)}
                                  className="text-left underline decoration-[#B7C3B7] underline-offset-2 transition-colors hover:text-[#1B4B2C] hover:decoration-[#24613A]"
                                >
                                  {cit.title}
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {onSaveScanForTraining ? (
                          <div className="space-y-1.5 border-t border-[#EFF2EE] pt-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const fallbackLabel: ActiveClassKey =
                                    isActiveClassKey(scan.label)
                                      ? scan.label
                                      : "choi_rong";
                                  setRelabelChoice((prev) => ({
                                    ...prev,
                                    [msg.id]: prev[msg.id] ?? fallbackLabel,
                                  }));
                                  setRelabelOpenMsgId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  );
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] px-2.5 text-[11px] font-semibold text-[#1B4B2C] transition-colors hover:border-[#24613A] hover:bg-[#E7F1EA]"
                              >
                                <BookmarkPlus className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                                <span>
                                  {isEn
                                    ? "Save to image trainer"
                                    : "Lưu luyện ảnh"}
                                </span>
                              </button>
                              {onOpenTrainingCenter ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenTrainingCenter("vision")}
                                  className="text-[11px] font-medium text-[#525B50] underline decoration-[#B7C3B7] underline-offset-2 hover:text-[#1B4B2C]"
                                >
                                  {isEn ? "Open trainer" : "Mở phòng luyện"}
                                </button>
                              ) : null}
                            </div>

                            {relabelOpenMsgId === msg.id ? (
                              <div className="space-y-2 rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] p-2.5 text-xs">
                                <p className="font-medium text-[#1F241E]">
                                  {isEn
                                    ? "Choose the correct label (saved locally in this browser):"
                                    : "Chọn đúng nhãn ảnh (chỉ lưu trên trình duyệt này):"}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {(
                                    [
                                      {
                                        key: "choi_rong" as ActiveClassKey,
                                        labelVi: "Chổi rồng",
                                        labelEn: "Witches' broom",
                                      },
                                      {
                                        key: "healthy" as ActiveClassKey,
                                        labelVi: "Khỏe mạnh",
                                        labelEn: "Healthy",
                                      },
                                      {
                                        key: "khong_phai_la_nhan" as ActiveClassKey,
                                        labelVi: "Không phải lá nhãn",
                                        labelEn: "Not longan leaf",
                                      },
                                    ]
                                  ).map((opt) => {
                                    const active =
                                      (relabelChoice[msg.id] ?? scan.label) ===
                                      opt.key;
                                    return (
                                      <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() =>
                                          setRelabelChoice((prev) => ({
                                            ...prev,
                                            [msg.id]: opt.key,
                                          }))
                                        }
                                        className={`min-h-[34px] rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                                          active
                                            ? "border-[#24613A] bg-[#24613A] text-white"
                                            : "border-[#DDD5C5] bg-white text-[#1F241E] hover:bg-[#E7F1EA]"
                                        }`}
                                      >
                                        {isEn ? opt.labelEn : opt.labelVi}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="flex items-center gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    disabled={relabelBusyMsgId === msg.id}
                                    onClick={() =>
                                      void handleConfirmSaveScan(msg.id, scan)
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#24613A] px-3 text-[11px] font-semibold text-white hover:bg-[#1B4B2C] disabled:opacity-60"
                                  >
                                    {relabelBusyMsgId === msg.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      {isEn ? "Save photo" : "Lưu ảnh này"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRelabelOpenMsgId(null)}
                                    className="min-h-[34px] rounded-md border border-[#DDD5C5] bg-white px-2.5 text-[11px] font-medium text-[#525B50] hover:bg-[#F3EDE0]"
                                  >
                                    {isEn ? "Cancel" : "Hủy"}
                                  </button>
                                </div>
                              </div>
                            ) : null}

                            {relabelFeedback[msg.id] ? (
                              <p
                                className={`text-[11px] font-medium ${
                                  relabelFeedback[msg.id]?.ok
                                    ? "text-[#1B4B2C]"
                                    : "text-[#9A3412]"
                                }`}
                              >
                                {relabelFeedback[msg.id]?.text}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        <p className="text-[11px] leading-relaxed text-[#6B756A]">
                          {s.disclaimer}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`nx-msg-in flex items-end gap-2 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser ? (
                      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DDD5C5] bg-white text-[#24613A] sm:flex">
                        <Leaf className="h-4 w-4" />
                      </span>
                    ) : null}

                    <div
                      className={`max-w-[88%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[76%] sm:px-4 sm:py-2.5 sm:text-[15px] ${
                        isUser
                          ? "rounded-br-sm border border-[#C6D8CB] bg-[#E7F1EA] text-[#15241A]"
                          : "rounded-bl-sm border border-[#DDD5C5] bg-white text-[#1F241E]"
                      }`}
                    >
                      {msg.text ? (
                        <>
                          {!isUser && (msg.contextBridgeNote || msg.fromOfflineFaq) ? (
                            <div className="mb-1 text-[11px] font-medium text-[#24613A]">
                              {msg.contextBridgeNote
                                ? msg.contextBridgeNote
                                : isEn
                                  ? "Question combos (offline)"
                                  : "Tổ hợp câu hỏi (offline)"}
                            </div>
                          ) : null}
                          {!isUser && msg.webResults && msg.webResults.length > 0 ? (
                            <p className="mb-1 text-[11px] font-semibold text-[#1B4B2C]">
                              {isEn ? "AI Overview" : "Tổng quan AI"}
                            </p>
                          ) : null}
                          <div className="whitespace-pre-wrap">{msg.text}</div>
                          {!isUser && msg.webResults && msg.webResults.length > 0 ? (
                            <div
                              data-testid="google-web-results"
                              className="mt-2.5 space-y-2 border-t border-[#E5EAE2] pt-2.5"
                            >
                              <p className="text-[11px] font-semibold text-[#525B50]">
                                {isEn
                                  ? `Web results (${msg.webResults.length})`
                                  : `Kết quả tìm kiếm (${msg.webResults.length})`}
                              </p>
                              <div className="space-y-2">
                                {msg.webResults.map((res) => (
                                  <div
                                    key={res.id}
                                    className="rounded-xl border border-[#E4DCCB] bg-[#FBF8F1]/65 px-3 py-2 transition-colors hover:border-[#24613A]"
                                  >
                                    <div className="flex items-center gap-1.5 text-[11px] text-[#525B50]">
                                      <Globe className="h-3 w-3 shrink-0 text-[#24613A]" />
                                      <span className="truncate">{res.displayDomain}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSelectCitation({
                                          kind: "web",
                                          id: res.id,
                                          title: res.title,
                                          org: res.displayDomain,
                                          detail:
                                            res.provider === "wikipedia"
                                              ? "Wikipedia"
                                              : res.provider === "google_search"
                                                ? "Google Search"
                                                : "Web Search",
                                          excerpt: res.snippet,
                                          url: res.url,
                                        })
                                      }
                                      className="mt-0.5 block text-left text-sm font-semibold leading-snug text-[#1B4B2C] hover:underline"
                                    >
                                      {res.title}
                                    </button>
                                    {res.snippet ? (
                                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#3D463C]">
                                        {res.snippet}
                                      </p>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {!isUser &&
                          msg.agentTrace &&
                          (msg.agentTrace.truthLabel ||
                            msg.agentTrace.stepsSummary.length > 0) ? (
                            <details className="mt-2 rounded-lg border border-[#E5EAE2] bg-[#FAFBF9] px-2.5 py-1.5 text-[11px] text-[#455044]">
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium select-none">
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                  {msg.agentTrace.truthVerdict === "false" ? (
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                                  ) : (
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                                  )}
                                  <span
                                    className={`truncate ${
                                      msg.agentTrace.truthVerdict === "false"
                                        ? "text-[#9A3412]"
                                        : msg.agentTrace.truthVerdict === "true"
                                          ? "text-[#1B4B2C]"
                                          : "text-[#3B463A]"
                                    }`}
                                  >
                                    {msg.agentTrace.truthLabel
                                      ? `${isEn ? "Verify:" : "Kiểm chứng:"} ${msg.agentTrace.truthLabel}`
                                      : isEn
                                        ? `Agent checks (${msg.agentTrace.stepsSummary.length})`
                                        : `Các bước đối chiếu (${msg.agentTrace.stepsSummary.length})`}
                                  </span>
                                </span>
                                <span className="shrink-0 text-[10px] text-[#6B756A]">
                                  {isEn ? "Details" : "Chi tiết"}
                                </span>
                              </summary>
                              <div className="mt-1.5 space-y-1 border-t border-[#EAEFEA] pt-1.5 leading-snug text-[#4E594D]">
                                {msg.agentTrace.stepsSummary.map((step, sIdx) => (
                                  <div key={sIdx}>• {step}</div>
                                ))}
                                {msg.agentTrace.followUpTask ? (
                                  <div className="font-medium text-[#1B4B2C]">
                                    → {msg.agentTrace.followUpTask}
                                  </div>
                                ) : null}
                              </div>
                            </details>
                          ) : null}
                          {!isUser &&
                          msg.citations &&
                          msg.citations.length > 0 ? (
                            <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t border-[#EFF2EE] pt-1.5 text-[11px] leading-snug text-[#525B50]">
                              <span>{isEn ? "Sources:" : "Nguồn:"}</span>
                              {msg.citations.map((cit, idx) => (
                                <span
                                  key={cit.id}
                                  className="inline-flex items-center gap-1"
                                >
                                  {idx > 0 ? (
                                    <span aria-hidden="true">·</span>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => onSelectCitation(cit)}
                                    className="inline-flex items-center gap-1 text-left underline decoration-[#B7C3B7] underline-offset-2 transition-colors hover:text-[#1B4B2C] hover:decoration-[#24613A]"
                                  >
                                    {cit.kind === "web" ? (
                                      <Globe className="h-3 w-3 shrink-0 text-[#24613A]" />
                                    ) : null}
                                    <span>{cit.title}</span>
                                  </button>
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {!isUser && onTeachMessage ? (
                            <div className="mt-2 border-t border-[#EFF2EE] pt-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  data-testid={`teach-msg-btn-${msg.id}`}
                                  onClick={() =>
                                    handleOpenTeachEditor(
                                      msg.id,
                                      msgIdx,
                                      msg.text || ""
                                    )
                                  }
                                  className="inline-flex min-h-[28px] items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#525B50] transition-colors hover:bg-[#E7F1EA] hover:text-[#1B4B2C]"
                                >
                                  <PencilLine className="h-3 w-3 shrink-0" />
                                  <span>
                                    {isEn ? "Fix / Teach AI" : "Sửa / Dạy lại"}
                                  </span>
                                </button>
                                {msgTime ? (
                                  <span className="text-[10px] leading-none text-[#6B756A] tabular-nums">
                                    {msgTime}
                                  </span>
                                ) : null}
                              </div>

                              {teachingMsgId === msg.id ? (
                                <div
                                  ref={teachEditorRef}
                                  className="mt-2 space-y-2 rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] p-2.5 text-xs"
                                >
                                  <label className="block space-y-1">
                                    <span className="font-semibold text-[#1F241E]">
                                      {isEn
                                        ? "Question prompt"
                                        : "Câu hỏi mẫu"}
                                    </span>
                                    <input
                                      type="text"
                                      value={teachQuestionDraft}
                                      onChange={(e) =>
                                        setTeachQuestionDraft(e.target.value)
                                      }
                                      placeholder={
                                        isEn
                                          ? "Example: What are early broom signs?"
                                          : "Ví dụ: Dấu hiệu sớm của chổi rồng?"
                                      }
                                      className="min-h-[34px] w-full rounded-md border border-[#DDD5C5] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="font-semibold text-[#1F241E]">
                                      {isEn
                                        ? "Improved Vietnamese answer"
                                        : "Câu trả lời đã sửa (Tiếng Việt)"}
                                    </span>
                                    <textarea
                                      rows={3}
                                      value={teachAnswerVi}
                                      onChange={(e) =>
                                        setTeachAnswerVi(e.target.value)
                                      }
                                      placeholder={
                                        isEn
                                          ? "Concise screening guidance, no pesticide dosages…"
                                          : "Viết ngắn gọn, an toàn, không kê liều thuốc hóa học…"
                                      }
                                      className="w-full rounded-md border border-[#DDD5C5] bg-white p-2 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                                    />
                                  </label>
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <label className="block space-y-1">
                                      <span className="text-[11px] font-medium text-[#525B50]">
                                        {isEn
                                          ? "English answer (optional)"
                                          : "Bản tiếng Anh (tùy chọn)"}
                                      </span>
                                      <input
                                        type="text"
                                        value={teachAnswerEn}
                                        onChange={(e) =>
                                          setTeachAnswerEn(e.target.value)
                                        }
                                        className="min-h-[34px] w-full rounded-md border border-[#DDD5C5] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                                      />
                                    </label>
                                    <label className="block space-y-1">
                                      <span className="text-[11px] font-medium text-[#525B50]">
                                        {isEn
                                          ? "Keywords (comma separated)"
                                          : "Từ khóa (cách bằng dấu phẩy)"}
                                      </span>
                                      <input
                                        type="text"
                                        value={teachSynonyms}
                                        onChange={(e) =>
                                          setTeachSynonyms(e.target.value)
                                        }
                                        placeholder={
                                          isEn
                                            ? "witches broom, shoot cluster"
                                            : "choi rong, don non xoan"
                                        }
                                        className="min-h-[34px] w-full rounded-md border border-[#DDD5C5] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                                      />
                                    </label>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      disabled={teachBusy}
                                      onClick={() =>
                                        void handleSubmitTeachEditor(
                                          msg.id,
                                          false
                                        )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#24613A] bg-white px-2.5 text-[11px] font-semibold text-[#1B4B2C] hover:bg-[#E7F1EA] disabled:opacity-60"
                                    >
                                      {isEn
                                        ? "Save for review"
                                        : "Lưu chờ duyệt"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={teachBusy}
                                      onClick={() =>
                                        void handleSubmitTeachEditor(
                                          msg.id,
                                          true
                                        )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#24613A] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1B4B2C] disabled:opacity-60"
                                    >
                                      {teachBusy ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : null}
                                      {isEn
                                        ? "Approve & teach now"
                                        : "Duyệt & dạy ngay"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setTeachingMsgId(null)}
                                      className="min-h-[34px] rounded-md border border-[#DDD5C5] bg-white px-2.5 text-[11px] font-medium text-[#525B50] hover:bg-[#F3EDE0]"
                                    >
                                      {isEn ? "Close" : "Đóng"}
                                    </button>
                                  </div>
                                </div>
                              ) : null}

                              {teachFeedback[msg.id] ? (
                                <p
                                  className={`mt-1 text-[11px] font-medium ${
                                    teachFeedback[msg.id]?.ok
                                      ? "text-[#1B4B2C]"
                                      : "text-[#9A3412]"
                                  }`}
                                >
                                  {teachFeedback[msg.id]?.text}
                                </p>
                              ) : null}
                            </div>
                          ) : msgTime ? (
                            <div
                              className={`mt-1 text-right text-[10px] leading-none tabular-nums ${
                                isUser ? "text-[#355440]" : "text-[#6B756A]"
                              }`}
                            >
                              {msgTime}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <div className="flex flex-col items-start py-0.5">
                          <span className="inline-flex items-center gap-2 text-[#525B50]">
                            <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                            <span className="tabular-nums">
                              {pacingSecondsLeft > 0
                                ? isEn
                                  ? `${c.typingLabel} (${pacingSecondsLeft}s)`
                                  : `${c.typingLabel} (${pacingSecondsLeft} giây)`
                                : c.typingLabel}
                            </span>
                          </span>
                          <AnsweringTipTicker
                            language={language}
                            active={isStreaming}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {serverOfflineMode ? (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  bridgeState.status === "failed"
                    ? "border-[#E5C996] bg-[#FBF0DF] text-[#783808]"
                    : "border-[#D4E3D8] bg-[#E7F1EA] text-[#1B4B2C]"
                }`}
              >
                {bridgeState.status === "active" ? (
                  <CloudSun className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
                ) : bridgeState.status === "connecting" ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#24613A]" />
                ) : bridgeState.status === "failed" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                ) : (
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-medium">
                    {bridgeState.status === "active"
                      ? isEn
                        ? "Google AI bridge is active"
                        : "Cầu nối Google AI đang bật"
                      : bridgeState.status === "connecting"
                        ? isEn
                          ? "Activating Google AI bridge…"
                          : "Đang kích hoạt cầu nối Google AI…"
                        : bridgeState.status === "failed"
                          ? isEn
                            ? "Bridge unavailable — using offline question combos"
                            : "Chưa kết nối được cầu nối — đang dùng tổ hợp câu hỏi trên máy"
                          : isEn
                            ? "Bridge off — ready offline with question combos"
                            : "Cầu nối đang tắt — dùng ngay tổ hợp câu hỏi trên máy"}
                  </div>
                  <div className="text-[11px] opacity-90">
                    {bridgeState.status === "active"
                      ? isEn
                        ? "Replies use Google AI with Search and URL Context (clickable citations when returned)."
                        : "Câu trả lời sẽ qua Google AI kèm Google Search và URL Context với nguồn bấm xem trực tiếp."
                      : bridgeState.status === "failed"
                        ? bridgeState.message
                        : isEn
                          ? "Tap 'Google AI' in the toolbar anytime to connect live Google Search and URL Context."
                          : "Khi muốn tra cứu trực tuyến bằng Google Search và đọc liên kết, bạn nhấn nút 'Google AI' bên dưới nhé."}
                  </div>
                </div>
              </div>
            ) : null}

            {chatError ? (
              <div className="flex items-start gap-2 rounded-xl border border-[#E2B9B2] bg-[#FBEAE7] px-3.5 py-2.5 text-sm text-[#7A271C]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A63A2B]" />
                <span>{chatError}</span>
              </div>
            ) : null}

            <div ref={endRef} />
          </div>
        </div>

        {/* Pinned bottom composer — Option B + Classic top bar with left '+' collapse toggle */}
        <div className="pb-safe shrink-0 border-t border-[#DDD5C5] bg-white">
          <div className="mx-auto max-w-4xl">
            {/* Voice status banner */}
            {isListening ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE8DF] bg-[#E7F1EA] px-3 py-2 text-xs font-medium text-[#1B4B2C] sm:px-4 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="h-4 w-4 shrink-0" />
                  <span>{c.listeningBanner}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSwitchVoiceLanguage(language === "vi" ? "en" : "vi")
                    }
                    className="rounded-md border border-[#C6D8CB] bg-white px-2 py-1 text-xs font-semibold text-[#1B4B2C]"
                  >
                    {language.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={stopListening}
                    className="rounded-md bg-[#24613A] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    {c.stopListening}
                  </button>
                </div>
              </div>
            ) : voiceNotice ? (
              <div className="flex items-center justify-between gap-2 border-b border-[#F2DEC0] bg-[#FBF0DF] px-3 py-2 text-xs text-[#8A3F06] sm:px-4 sm:text-sm">
                <span>{voiceNotice}</span>
                <button
                  type="button"
                  onClick={() => setVoiceNotice(null)}
                  aria-label={c.dismissNotice}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {pendingClearChatConfirm ? (
              <div
                role="region"
                aria-label={
                  isEn ? "Confirm clearing chat" : "Xác nhận xóa cuộc trò chuyện"
                }
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EED2C9] bg-[#FDF1ED] px-3 py-2 text-xs text-[#8A2F20] sm:px-4 sm:text-sm"
              >
                <span className="font-medium">
                  {isEn
                    ? "Start a fresh empty chat and clear this thread?"
                    : "Bạn muốn xóa cuộc trò chuyện hiện tại và mở đoạn mới?"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onCancelClearChat}
                    className="rounded-lg border border-[#D8BFB7] bg-white px-2.5 py-1 text-xs font-medium text-[#4A3C38] hover:bg-[#F7F1EE]"
                  >
                    {isEn ? "Cancel" : "Hủy"}
                  </button>
                  <button
                    type="button"
                    onClick={onConfirmClearChat}
                    className="rounded-lg bg-[#A63A2B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#8E2F22]"
                  >
                    {isEn ? "Clear" : "Xóa"}
                  </button>
                </div>
              </div>
            ) : null}

            {!pendingClearChatConfirm && pendingAgentTask ? (
              <div
                role="region"
                aria-label={isEn ? "Pending orchard task" : "Việc theo dõi vườn"}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE8DF] bg-[#F3F8F4] px-3 py-1.5 text-xs text-[#1B4B2C] sm:px-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <ListChecks className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                  <span className="truncate font-medium">
                    {isEn ? pendingAgentTask.titleEn : pendingAgentTask.titleVi}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {pendingAgentTask.actionType === "retake_photo" &&
                  onActionAgentTask ? (
                    <button
                      type="button"
                      onClick={() => onActionAgentTask(pendingAgentTask)}
                      className="rounded-md bg-[#24613A] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#1B4B2C]"
                    >
                      {isEn ? "Camera" : "Chụp lại"}
                    </button>
                  ) : null}
                  {onCompleteAgentTask ? (
                    <button
                      type="button"
                      onClick={() => onCompleteAgentTask(pendingAgentTask.id)}
                      className="rounded-md border border-[#C6D8CB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1B4B2C] hover:bg-[#E7F1EA]"
                    >
                      {isEn ? "Done" : "Xong"}
                    </button>
                  ) : null}
                  {onDismissAgentTask ? (
                    <button
                      type="button"
                      onClick={() => onDismissAgentTask(pendingAgentTask.id)}
                      aria-label={isEn ? "Dismiss task" : "Bỏ qua nhắc việc"}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#526053] hover:bg-black/5"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Classic action toolbar: Camera, From files, Sources, and Google AI bridge (collapsible via '+' button) */}
            {toolbarExpanded ? (
              <div className="flex items-center justify-between gap-2 border-b border-[#EFE8DA] bg-[#FBF8F1]/60 px-2.5 py-1.5 sm:px-4">
                <div
                  data-tour="media"
                  className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar sm:gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceNotice(null);
                      onRequestCameraOpen();
                    }}
                    title={isEn ? "Open live camera" : "Bật camera chụp ảnh"}
                    aria-label={
                      isEn ? "Open live camera" : "Bật camera chụp ảnh"
                    }
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg bg-[#E7F1EA] px-2 text-xs font-semibold text-[#1B4B2C] transition-colors hover:bg-[#DCECE1] sm:gap-1.5 sm:px-3"
                  >
                    <Camera className="h-[16px] w-[16px] shrink-0 sm:h-[17px] sm:w-[17px]" />
                    <span className="whitespace-nowrap">
                      {isEn ? "Camera" : "Camera"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceNotice(null);
                      onRequestFileOpen();
                    }}
                    title={isEn ? "Pick image from files" : "Lấy ảnh từ tệp"}
                    aria-label={
                      isEn ? "Pick image from files" : "Lấy ảnh từ tệp"
                    }
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 text-xs font-medium text-[#1F241E] transition-colors hover:border-[#DDD5C5] hover:bg-white hover:text-[#24613A] sm:gap-1.5 sm:px-3"
                  >
                    <ImagePlus className="h-[16px] w-[16px] shrink-0 text-[#24613A] sm:h-[17px] sm:w-[17px]" />
                    <span className="whitespace-nowrap sm:hidden">
                      {isEn ? "Files" : "Tệp"}
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">
                      {isEn ? "From files" : "Ảnh từ tệp"}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="open-sources-btn"
                    onClick={onOpenSources}
                    title={
                      isEn
                        ? "Reference guides & regional weather"
                        : "Nguồn tham khảo & thời tiết vùng"
                    }
                    aria-label={
                      isEn
                        ? "Open sources and weather context"
                        : "Mở nguồn tham khảo và thời tiết vùng"
                    }
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 text-xs font-medium text-[#1F241E] transition-colors hover:border-[#DDD5C5] hover:bg-white hover:text-[#24613A] sm:gap-1.5 sm:px-3"
                  >
                    <BookOpen className="h-[15px] w-[15px] shrink-0 text-[#24613A] sm:h-[16px] sm:w-[16px]" />
                    <span className="whitespace-nowrap">
                      {isEn ? "Sources" : "Nguồn"}
                      {activeSourceCount > 0 || hasWeatherContext
                        ? ` (${activeSourceCount}${hasWeatherContext ? "+" : ""})`
                        : ""}
                    </span>
                  </button>

                  {onOpenTrainingCenter ? (
                    <button
                      type="button"
                      data-testid="open-training-center-btn"
                      onClick={() => onOpenTrainingCenter("selfplay")}
                      title={
                        isEn
                          ? "Open AI Training Center (Self-Play, Teach & Leaf TF.js)"
                          : "Mở Trung tâm luyện AI (Tự luyện, Dạy lại & Ảnh lá TF.js)"
                      }
                      aria-label={
                        isEn
                          ? "Open AI Training Center"
                          : "Mở Trung tâm luyện AI"
                      }
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 text-xs font-medium text-[#1F241E] transition-colors hover:border-[#DDD5C5] hover:bg-white hover:text-[#24613A] sm:gap-1.5 sm:px-3"
                    >
                      <GraduationCap className="h-[15px] w-[15px] shrink-0 text-[#24613A] sm:h-[16px] sm:w-[16px]" />
                      <span className="whitespace-nowrap">
                        {isEn ? "Train AI" : "Luyện AI"}
                        {pendingReviewCount > 0 ? (
                          <span className="ml-1 font-semibold text-[#9A3412] tabular-nums">
                            · {pendingReviewCount}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    data-testid="manual-bridge-toggle"
                    aria-pressed={bridgeState.status === "active"}
                    disabled={bridgeState.status === "connecting"}
                    onClick={onToggleBridge}
                    title={
                      bridgeState.status === "active"
                        ? isEn
                          ? "Google AI bridge active — tap to disconnect and use offline question combos"
                          : "Cầu nối Google AI đang bật — nhấn để ngắt về tổ hợp câu hỏi trên máy"
                        : bridgeState.status === "failed"
                          ? isEn
                            ? "Bridge failed — tap to retry connecting Google AI"
                            : "Cầu nối tạm ngắt — nhấn để thử kết nối lại Google AI"
                          : isEn
                            ? "Activate Google AI bridge (Google Search + URL Context)"
                            : "Kích hoạt cầu nối Google AI (Google Search + URL Context)"
                    }
                    className={`ml-auto inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-70 ${
                      bridgeState.status === "active"
                        ? "border-[#24613A] bg-[#24613A] text-white hover:bg-[#1B4B2C]"
                        : bridgeState.status === "failed"
                          ? "border-[#D9A760] bg-[#FBF0DF] text-[#783808] hover:bg-[#F5E3C6]"
                          : "border-[#DDD5C5] bg-white text-[#2F372E] hover:border-[#24613A]"
                    }`}
                  >
                    {bridgeState.status === "connecting" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : bridgeState.status === "active" ? (
                      networkEligible ? (
                        <Wifi className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Globe className="h-3.5 w-3.5 shrink-0" />
                      )
                    ) : bridgeState.status === "failed" ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    ) : !autoBridgeEnabled ? (
                      <CloudOff className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <WifiOff className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="whitespace-nowrap sm:hidden">
                      {bridgeState.status === "connecting"
                        ? "…"
                        : bridgeState.status === "active"
                          ? isEn
                            ? "AI · On"
                            : "AI · Bật"
                          : bridgeState.status === "failed"
                            ? isEn
                              ? "Retry"
                              : "Thử lại"
                            : !autoBridgeEnabled
                              ? isEn
                                ? "AI · Off"
                                : "AI · Tắt"
                              : "AI"}
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">
                      {bridgeState.status === "connecting"
                        ? isEn
                          ? "Connecting…"
                          : "Đang nối…"
                        : bridgeState.status === "active"
                          ? networkLabel
                            ? `Google AI · ${networkLabel}`
                            : isEn
                              ? "Google AI · On"
                              : "Google AI · Bật"
                          : bridgeState.status === "failed"
                            ? isEn
                              ? "Retry Bridge"
                              : "Thử lại"
                            : !autoBridgeEnabled
                              ? isEn
                                ? "Google AI · Paused"
                                : "Google AI · Tạm tắt"
                              : networkLabel
                                ? networkLabel
                                : isEn
                                  ? "Google AI · Off"
                                  : "Google AI · Tắt"}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Clean message input row with left '+' toolbar collapse toggle */}
            <form
              data-tour="composer"
              onSubmit={handleSubmit}
              className="flex items-end gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5"
            >
              <button
                type="button"
                data-testid="toggle-composer-toolbar"
                {...(!toolbarExpanded ? { "data-tour": "media" } : {})}
                aria-expanded={toolbarExpanded}
                title={
                  toolbarExpanded
                    ? isEn
                      ? "Collapse camera, files & sources bar"
                      : "Thu gọn thanh chữ Camera, Ảnh & Nguồn"
                    : isEn
                      ? "Show camera, files & sources bar"
                      : "Mở thanh Camera, Ảnh từ tệp & Nguồn"
                }
                aria-label={
                  toolbarExpanded
                    ? isEn
                      ? "Collapse camera, files & sources bar"
                      : "Thu gọn thanh chữ Camera, Ảnh & Nguồn"
                    : isEn
                      ? "Show camera, files & sources bar"
                      : "Mở thanh Camera, Ảnh từ tệp & Nguồn"
                }
                onClick={() => setToolbarExpanded((prev) => !prev)}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  toolbarExpanded
                    ? "border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C] hover:bg-[#DCECE1]"
                    : bridgeState.status === "active"
                      ? "border-[#24613A] bg-[#E7F1EA] text-[#1B4B2C]"
                      : "border-[#DDD5C5] bg-[#FBF8F1] text-[#525B50] hover:bg-[#E7F1EA] hover:text-[#24613A]"
                }`}
              >
                <Plus
                  className={`h-5 w-5 transition-transform duration-150 motion-reduce:transition-none ${
                    toolbarExpanded ? "rotate-45" : ""
                  }`}
                />
              </button>

              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder={
                  isEn
                    ? "Enter message for Nhãn Xanh..."
                    : "Nhập tin nhắn cho Nhãn Xanh..."
                }
                className="max-h-28 min-h-[38px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base leading-snug text-[#1F241E] placeholder:text-[#7A8478] focus:outline-none"
              />

              {hasDraft ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  {onSearchWeb ? (
                    <button
                      type="button"
                      data-testid="composer-google-search-btn"
                      disabled={isStreaming}
                      onClick={() => submitText(draft, true)}
                      title={
                        isEn
                          ? "Search Google for this query"
                          : "Tìm kiếm Google cho câu này"
                      }
                      aria-label={
                        isEn
                          ? "Search Google for this query"
                          : "Tìm kiếm Google cho câu này"
                      }
                      className="inline-flex h-10 items-center gap-1 rounded-xl border border-[#C6D8CB] bg-[#FBF8F1] px-2.5 text-xs font-semibold text-[#1B4B2C] whitespace-nowrap transition-colors hover:bg-[#E7F1EA] disabled:opacity-60"
                    >
                      <Search className="h-4 w-4 shrink-0" />
                      <span className="hidden sm:inline">
                        {isEn ? "Google" : "Tìm web"}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isStreaming}
                    aria-label={c.sendAria}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#24613A] text-white transition-colors hover:bg-[#1B4B2C] disabled:bg-[#DDD5C5] disabled:text-[#6B756A]"
                  >
                    {isStreaming ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <SendHorizontal className="h-5 w-5" />
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleMicClick}
                  aria-label={isListening ? c.micStopAria : c.micStartAria}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    isListening
                      ? "border-[#A63A2B] bg-[#A63A2B] text-white"
                      : "border-[#DDD5C5] bg-[#FBF8F1] text-[#525B50] hover:bg-[#E7F1EA] hover:text-[#24613A]"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="h-5 w-5" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </button>
              )}
            </form>
          </div>
        </div>
      </section>
    );
  }
);
