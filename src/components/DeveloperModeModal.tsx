import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RotateCcw,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getLocalAiDiagnostics } from "@/src/lib/localAiEngine";
import type { AppLanguage } from "@/src/lib/storage";
import type { DevPasscodeStrength } from "@/src/shared/webCommands";
import { LearnedKnowledgeBridgePanel } from "@/src/components/LearnedKnowledgeBridgePanel";

interface DevStatusData {
  version: string;
  service: string;
  nodeVersion: string;
  uptimeSeconds: number;
  aiMode?: string;
  cloudAiRemoved?: boolean;
  geminiConsultConfigured?: boolean;
  bridgeEnabled?: boolean;
  bridgeTokenConfigured?: boolean;
  pendingBridgeDrafts?: number;
  gapQuestionsCount?: number;
  offlineMode?: boolean;
  envPasscodeConfigured: boolean;
  passcodeStrength?: DevPasscodeStrength;
  activeSessions: number;
  timestamp: string;
}

const CLEAN_SERVER_V41_TEMPLATE = [
  "NODE_ENV=production",
  "APP_URL=https://your-host.example",
  "TRUST_PROXY_HOPS=1",
  "WEATHER_RATE_LIMIT_PER_10_MIN=60",
  "# Dat mat khau manh moi (>=12 ky tu, co chu va so/ky hieu):",
  "# DEV_MODE_PASSCODE=",
  "# Tuy chon: token dong bo cho script Gemini chay ngoai web (npm run bridge:gemini):",
  "# BRIDGE_SYNC_TOKEN=",
].join("\n");

interface DeveloperModeModalProps {
  open: boolean;
  language: AppLanguage;
  devToken: string | null;
  threshold: number;
  localModelName: string | null;
  testerImageCount?: number;
  onChangeThreshold: (next: number) => void;
  onOpenWorkbench?: () => void;
  onUnlock: (token: string) => void;
  onLock: () => void;
  onClose: () => void;
}

function formatUptime(seconds: number, isEn: boolean): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return isEn ? `${hrs}h ${mins}m` : `${hrs} giờ ${mins} phút`;
  if (mins > 0) return isEn ? `${mins}m ${secs}s` : `${mins} phút ${secs} giây`;
  return isEn ? `${secs}s` : `${secs} giây`;
}

export function DeveloperModeModal({
  open,
  language,
  devToken,
  threshold,
  localModelName,
  testerImageCount = 0,
  onChangeThreshold,
  onOpenWorkbench,
  onUnlock,
  onLock,
  onClose,
}: DeveloperModeModalProps) {
  const [setupRequired, setSetupRequired] = useState(false);
  const [canResetBeta, setCanResetBeta] = useState(false);
  const [productionPasscodeMissing, setProductionPasscodeMissing] = useState(false);
  const [showPasscode, setShowPasscode] = useState(false);
  const [resettingBeta, setResettingBeta] = useState(false);
  const [checkingConfig, setCheckingConfig] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<DevStatusData | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [templateCopied, setTemplateCopied] = useState(false);
  const [diagVersion, setDiagVersion] = useState(0);

  const isEn = language === "en";
  void diagVersion;
  const localDiag = open ? getLocalAiDiagnostics() : null;

  const handleCopyServerTemplate = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(CLEAN_SERVER_V41_TEMPLATE);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = CLEAN_SERVER_V41_TEMPLATE;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setTemplateCopied(true);
      window.setTimeout(() => setTemplateCopied(false), 2200);
    }
  };

  useEffect(() => {
    if (!open) {
      setPasscode("");
      setShowPasscode(false);
      setError(null);
      return;
    }

    let active = true;

    if (devToken) {
      setLoadingStatus(true);
      setError(null);
      void fetch("/api/dev/status", {
        headers: { Authorization: `Bearer ${devToken}` },
      })
        .then(async (res) => {
          if (!active) return;
          if (res.status === 401) {
            onLock();
            return;
          }
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = (await res.json()) as DevStatusData;
          if (active) setStatusData(data);
        })
        .catch(() => {
          if (!active) return;
          setError(
            isEn
              ? "Could not load server status right now."
              : "Chưa đọc được trạng thái máy chủ lúc này."
          );
        })
        .finally(() => {
          if (active) setLoadingStatus(false);
        });
      return () => {
        active = false;
      };
    }

    setCheckingConfig(true);
    setError(null);
    void fetch("/api/dev/config")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const cfg = (await res.json()) as {
          envConfigured?: boolean;
          setupRequired?: boolean;
          canResetBeta?: boolean;
          productionPasscodeMissing?: boolean;
        };
        if (active) {
          setSetupRequired(Boolean(cfg.setupRequired));
          setCanResetBeta(Boolean(cfg.canResetBeta));
          setProductionPasscodeMissing(Boolean(cfg.productionPasscodeMissing));
        }
      })
      .catch(() => {
        if (active) {
          setSetupRequired(false);
          setCanResetBeta(false);
          setProductionPasscodeMissing(false);
        }
      })
      .finally(() => {
        if (active) setCheckingConfig(false);
      });

    return () => {
      active = false;
    };
  }, [open, devToken, isEn, onLock]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleResetBetaPasscode = async () => {
    if (resettingBeta || submitting) return;
    setResettingBeta(true);
    setError(null);
    try {
      const res = await fetch("/api/dev/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        setupRequired?: boolean;
      };
      if (!res.ok || !payload.ok) {
        setError(
          payload.error ||
            (isEn
              ? "Could not reset the beta passcode right now."
              : "Không đặt lại được mật khẩu beta lúc này.")
        );
        return;
      }
      setPasscode("");
      setSetupRequired(true);
      setCanResetBeta(false);
    } catch {
      setError(
        isEn
          ? "Could not reach the server. Please retry."
          : "Không kết nối được máy chủ. Vui lòng thử lại."
      );
    } finally {
      setResettingBeta(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = passcode.trim();
    if (!clean || submitting || productionPasscodeMissing) return;

    setSubmitting(true);
    setError(null);
    const endpoint = setupRequired ? "/api/dev/setup" : "/api/dev/verify";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: clean, language }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
        setupRequired?: boolean;
        canResetBeta?: boolean;
        productionPasscodeMissing?: boolean;
      };
      if (payload.productionPasscodeMissing) {
        setProductionPasscodeMissing(true);
      }
      if (payload.setupRequired) {
        setSetupRequired(true);
        setCanResetBeta(false);
      }
      if (typeof payload.canResetBeta === "boolean") {
        setCanResetBeta(payload.canResetBeta);
      }
      if (!res.ok || !payload.token) {
        setError(
          payload.error ||
            (isEn
              ? "Could not verify passcode."
              : "Chưa xác minh được mật khẩu.")
        );
        return;
      }
      setPasscode("");
      setShowPasscode(false);
      setSetupRequired(false);
      setCanResetBeta(false);
      onUnlock(payload.token);
    } catch {
      setError(
        isEn
          ? "Could not reach the server. Please retry."
          : "Không kết nối được máy chủ. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F241E]/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Developer Mode" : "Chế độ nhà phát triển"}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="pb-safe max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#E4DCCB] bg-[#FBF8F1] p-4 shadow-2xl min-[361px]:p-5 sm:rounded-3xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5 min-[361px]:gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#24613A] text-white min-[361px]:h-11 min-[361px]:w-11 min-[361px]:rounded-2xl">
              {devToken ? (
                <Cpu className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-semibold leading-tight text-[#1F241E] min-[361px]:text-xl">
                {isEn ? "Developer Mode" : "Chế độ nhà phát triển"}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-[#525B50]">
                {devToken
                  ? isEn
                    ? "Active for this browser session"
                    : "Đang bật cho phiên làm việc hiện tại"
                  : isEn
                    ? "Beta developer tools — passcode protected"
                    : "Công cụ kỹ thuật bản beta — cần mật khẩu"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Đóng"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4DCCB] bg-white text-[#1F241E] hover:bg-[#F3EDE0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {devToken ? (
          <div className="mt-4 space-y-3.5 min-[361px]:mt-5 min-[361px]:space-y-4">
            {/* Server diagnostics */}
            <div className="space-y-2.5 rounded-2xl border border-[#E4DCCB] bg-white p-3.5 min-[361px]:p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                <Server className="h-4 w-4 text-[#24613A]" />
                <span>{isEn ? "Server status" : "Trạng thái máy chủ"}</span>
              </div>

              {loadingStatus ? (
                <div className="flex items-center gap-2 py-2 text-sm text-[#525B50]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                  <span>{isEn ? "Checking..." : "Đang kiểm tra…"}</span>
                </div>
              ) : statusData ? (
                <dl className="grid grid-cols-1 gap-2 text-xs min-[321px]:grid-cols-2 min-[321px]:gap-2.5">
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Version" : "Phiên bản"}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#1F241E]">
                      v{statusData.version}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">Node.js</dt>
                    <dd className="mt-0.5 font-semibold text-[#1F241E]">
                      {statusData.nodeVersion}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Uptime" : "Thời gian chạy"}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#1F241E]">
                      {formatUptime(statusData.uptimeSeconds, isEn)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "AI mode" : "Chế độ AI"}
                    </dt>
                    <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#1B4B2C]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                      <span>
                        {statusData.geminiConsultConfigured
                          ? isEn
                            ? "Gemini + Search & Local"
                            : "Gemini + Search & Cục bộ"
                          : isEn
                            ? "Local unified (0 keys)"
                            : "AI cục bộ (0 key)"}
                      </span>
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5 min-[321px]:col-span-2">
                    <dt className="text-[#525B50]">
                      {isEn ? "Local vision model" : "Mô hình ảnh cục bộ"}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#1F241E]">
                      {localModelName
                        ? localModelName
                        : isEn
                          ? "Not loaded (using 4-question checklist)"
                          : "Chưa nạp (đang dùng 4 câu hỏi triệu chứng)"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5 min-[321px]:col-span-2">
                    <dt className="text-[#525B50]">
                      {isEn
                        ? "Tester image library (IndexedDB)"
                        : "Thư viện ảnh tester (IndexedDB)"}
                    </dt>
                    <dd className="mt-0.5 flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1F241E]">
                      <span className="tabular-nums">
                        {testerImageCount}{" "}
                        {isEn ? "saved offline" : "ảnh lưu trên máy"}
                      </span>
                      {onOpenWorkbench ? (
                        <button
                          type="button"
                          onClick={onOpenWorkbench}
                          className="min-h-[34px] rounded-lg border border-[#24613A] bg-white px-2.5 text-xs font-semibold text-[#24613A] transition hover:bg-[#E7F1EA]"
                        >
                          {isEn ? "Open workbench" : "Mở bàn kiểm thử"}
                        </button>
                      ) : null}
                    </dd>
                  </div>
                </dl>
              ) : null}

              {error ? (
                <p className="text-xs font-medium text-[#A63A2B]">{error}</p>
              ) : null}

              {statusData && !statusData.envPasscodeConfigured ? (
                <p className="rounded-xl bg-[#FBF0DF] px-3 py-2 text-xs leading-relaxed text-[#8A3F06]">
                  {isEn
                    ? "Tip: Set DEV_MODE_PASSCODE in server Secrets/Env so the passcode persists across restarts."
                    : "Mẹo: Đặt biến DEV_MODE_PASSCODE trong mục Secrets / biến môi trường máy chủ để giữ cố định mật khẩu sau khi khởi động lại."}
                </p>
              ) : null}
            </div>

            {/* Local AI core & inverted index diagnostics */}
            {localDiag ? (
              <div className="space-y-3 rounded-2xl border border-[#E4DCCB] bg-white p-3.5 min-[361px]:p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                  <Cpu className="h-4 w-4 text-[#24613A]" />
                  <span>
                    {isEn
                      ? "Local AI core & search index"
                      : "Chẩn đoán lõi AI cục bộ & chỉ mục"}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Verified docs" : "Tài liệu chuẩn"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1F241E]">
                      {localDiag.referenceDocCount}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Safety rules" : "Quy tắc chặn thuốc"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1B4B2C]">
                      {localDiag.safetyRuleCount}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Indexed tokens" : "Từ khóa chỉ mục"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1F241E]">
                      {localDiag.uniqueTokenCount.toLocaleString(
                        isEn ? "en-US" : "vi-VN"
                      )}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "FAQ shards loaded" : "Gói 10k đã nạp"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1F241E]">
                      {localDiag.indexedFaqShards}/10
                      {localDiag.lastQueryLatencyMs !== null
                        ? ` · ${localDiag.lastQueryLatencyMs} ms`
                        : ""}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Learned Q&As" : "Tri thức tự học"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1B4B2C]">
                      {localDiag.learnedEntryCount}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FBF8F1] p-2.5">
                    <dt className="text-[#525B50]">
                      {isEn ? "Learned synonyms" : "Từ đồng nghĩa mới"}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[#1F241E]">
                      {localDiag.learnedSynonymCount}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}

            {/* Clean v0.4.1 server setup & passcode guide */}
            {statusData ? (
              <div className="space-y-3 rounded-2xl border border-[#E4DCCB] bg-white p-3.5 min-[361px]:p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                  <KeyRound className="h-4 w-4 text-[#24613A]" />
                  <span>
                    {isEn
                      ? "Server environment (zero client API keys)"
                      : "Biến môi trường máy chủ (0 API key client)"}
                  </span>
                </div>

                <dl className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FBF8F1] px-3 py-2">
                    <dt className="font-mono text-[11px] font-medium text-[#525B50]">
                      CLOUD_AI
                    </dt>
                    <dd className="font-semibold text-[#1B4B2C]">
                      {isEn
                        ? "Removed in v0.4 (0 keys needed)"
                        : "Đã gỡ bỏ ở v0.4 (không cần key)"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FBF8F1] px-3 py-2">
                    <dt className="font-mono text-[11px] font-medium text-[#525B50]">
                      DEV_MODE_PASSCODE
                    </dt>
                    <dd
                      className={`font-semibold ${
                        statusData.passcodeStrength === "ok"
                          ? "text-[#1B4B2C]"
                          : "text-[#8A3F06]"
                      }`}
                    >
                      {statusData.passcodeStrength === "ok"
                        ? isEn
                          ? "Strong"
                          : "Đủ mạnh"
                        : statusData.passcodeStrength === "missing"
                          ? isEn
                            ? "Not set"
                            : "Chưa đặt"
                          : isEn
                            ? "Weak — please rotate"
                            : "Nên đổi mạnh hơn"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FBF8F1] px-3 py-2">
                    <dt className="font-mono text-[11px] font-medium text-[#525B50]">
                      BRIDGE_SYNC_TOKEN
                    </dt>
                    <dd
                      className={`font-semibold ${
                        statusData.bridgeTokenConfigured
                          ? "text-[#1B4B2C]"
                          : "text-[#525B50]"
                      }`}
                    >
                      {statusData.bridgeTokenConfigured
                        ? isEn
                          ? "Configured (external push enabled)"
                          : "Đã bật (đồng bộ ngoài web)"
                        : isEn
                          ? "Optional (JSON pack ready)"
                          : "Tùy chọn (có thể nạp tệp JSON)"}
                    </dd>
                  </div>
                </dl>

                {statusData.passcodeStrength !== "ok" ? (
                  <p className="rounded-xl bg-[#FBF0DF] px-3 py-2 text-xs leading-relaxed text-[#8A3F06]">
                    {isEn
                      ? "Security reminder: Rotate DEV_MODE_PASSCODE to a stronger passphrase (12+ characters with letters plus digits/symbols) in your server environment."
                      : "Nhắc bảo mật: Bạn nên đổi DEV_MODE_PASSCODE sang mật khẩu mới mạnh hơn (tối thiểu 12 ký tự gồm chữ kèm số/ký hiệu) trong biến môi trường máy chủ."}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleCopyServerTemplate()}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#24613A] bg-white px-3 text-xs font-semibold text-[#24613A] transition hover:bg-[#E7F1EA]"
                >
                  {templateCopied ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>
                        {isEn
                          ? "Copied v0.4.1 env template"
                          : "Đã sao chép mẫu biến môi trường v0.4.1"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>
                        {isEn
                          ? "Copy clean v0.4.1 env template"
                          : "Sao chép mẫu biến môi trường v0.4.1"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            ) : null}

            {/* Threshold tuning */}
            <div className="space-y-2 rounded-2xl border border-[#E4DCCB] bg-white p-4">
              <div className="flex items-center justify-between text-sm font-semibold text-[#1F241E]">
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#24613A]" />
                  <span>
                    {isEn
                      ? "Confidence threshold"
                      : "Ngưỡng độ tin cậy sàng lọc"}
                  </span>
                </span>
                <span className="tabular-nums text-[#24613A]">
                  {Math.round(threshold * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.01}
                value={threshold}
                onChange={(e) => onChangeThreshold(Number(e.target.value))}
                className="w-full accent-[#24613A]"
              />
              <p className="text-xs leading-relaxed text-[#525B50]">
                {isEn
                  ? "Results below this score prompt the 4 symptom confirmation questions."
                  : "Kết quả thấp hơn ngưỡng này sẽ yêu cầu trả lời 4 câu hỏi xác nhận triệu chứng."}
              </p>
            </div>

            <LearnedKnowledgeBridgePanel
              language={language}
              devToken={devToken}
              onKnowledgeChanged={() => setDiagVersion((v) => v + 1)}
              onAuthExpired={onLock}
            />

            {/* Unlocked tools summary */}
            <div className="rounded-2xl border border-[#D4E3D8] bg-[#E7F1EA] p-3.5 text-xs leading-relaxed text-[#1B4B2C]">
              {isEn
                ? "Unlocked: Tester image library (batch upload + labels), CNN training + direct screening activation, trainable local Q&As, secured Gemini bridge review, and JSON export."
                : "Đã mở khóa: thư viện ảnh tester, tự huấn luyện CNN & bật thẳng vào sàng lọc, dạy AI chữ cục bộ, duyệt gói từ cầu nối Gemini ngoài web và xuất JSON."}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onLock}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#D4A49B] bg-white px-4 text-sm font-semibold text-[#A63A2B] transition hover:bg-[#FBEAE7]"
              >
                <LogOut className="h-4 w-4" />
                <span>
                  {isEn ? "Exit dev mode" : "Thoát chế độ dev"}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] flex-1 rounded-xl bg-[#24613A] px-4 text-sm font-semibold text-white transition hover:bg-[#1B4B2C]"
              >
                {isEn ? "Done" : "Xong"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {checkingConfig ? (
              <div className="flex items-center gap-2 py-4 text-sm text-[#525B50]">
                <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                <span>{isEn ? "Checking configuration..." : "Đang kiểm tra…"}</span>
              </div>
            ) : (
              <>
                {productionPasscodeMissing ? (
                  <div className="rounded-2xl border border-[#E2B9B2] bg-[#FBEAE7] p-3.5 text-sm leading-relaxed text-[#7A271C]">
                    {isEn
                      ? "Developer Mode is locked in production because DEV_MODE_PASSCODE has not been configured on the server yet."
                      : "Chế độ nhà phát triển đang khóa trên bản chạy thật vì máy chủ chưa cấu hình biến DEV_MODE_PASSCODE."}
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border border-[#E4DCCB] bg-[#F3EDE0]/80 p-3.5 text-sm leading-relaxed text-[#525B50]">
                      {setupRequired
                        ? isEn
                          ? "First-time setup: DEV_MODE_PASSCODE is not set on this server yet. Enter your chosen beta passcode (6+ characters) to lock and unlock Developer Mode."
                          : "Thiết lập lần đầu: máy chủ chưa đặt biến DEV_MODE_PASSCODE. Nhập mật khẩu beta bạn muốn dùng (tối thiểu 6 ký tự) để kích hoạt và mở khóa chế độ nhà phát triển."
                        : isEn
                          ? "Enter the developer passcode to reveal diagnostics, threshold tuning, local TF.js model upload, and JSON export."
                          : "Nhập mật khẩu nhà phát triển để mở bảng trạng thái máy chủ, chỉnh ngưỡng tin cậy, nạp mô hình riêng và xuất JSON."}
                    </div>

                    <label className="block space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F241E]">
                        <KeyRound className="h-4 w-4 text-[#24613A]" />
                        <span>
                          {setupRequired
                            ? isEn
                              ? "Create beta passcode"
                              : "Đặt mật khẩu beta"
                            : isEn
                              ? "Developer passcode"
                              : "Mật khẩu nhà phát triển"}
                        </span>
                      </span>
                      <div className="relative">
                        <input
                          type={showPasscode ? "text" : "password"}
                          autoFocus
                          autoComplete="off"
                          value={passcode}
                          onChange={(e) => setPasscode(e.target.value)}
                          placeholder={isEn ? "Enter passcode…" : "Nhập mật khẩu…"}
                          className="min-h-[48px] w-full rounded-xl border border-[#CFC4AE] bg-white pl-4 pr-12 text-base text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasscode((prev) => !prev)}
                          aria-label={
                            showPasscode
                              ? isEn
                                ? "Hide passcode"
                                : "Ẩn mật khẩu"
                              : isEn
                                ? "Show passcode"
                                : "Hiện mật khẩu"
                          }
                          className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#525B50] transition hover:bg-[#F3EDE0] hover:text-[#1F241E]"
                        >
                          {showPasscode ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </label>
                  </>
                )}

                {error ? (
                  <div className="flex items-start gap-2 rounded-xl border border-[#E2B9B2] bg-[#FBEAE7] px-3.5 py-2.5 text-sm text-[#7A271C]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#A63A2B]" />
                    <span>{error}</span>
                  </div>
                ) : null}

                {canResetBeta && !setupRequired && !productionPasscodeMissing ? (
                  <button
                    type="button"
                    disabled={resettingBeta || submitting}
                    onClick={() => void handleResetBetaPasscode()}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4E3D8] bg-[#E7F1EA]/70 px-3 text-xs font-semibold text-[#1B4B2C] transition hover:bg-[#E7F1EA] disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {resettingBeta
                        ? isEn
                          ? "Resetting…"
                          : "Đang đặt lại…"
                        : isEn
                          ? "Forgot beta passcode? Reset & create new"
                          : "Quên mật khẩu beta? Đặt lại mật khẩu mới"}
                    </span>
                  </button>
                ) : null}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[46px] flex-1 rounded-xl border border-[#CFC4AE] bg-white text-sm font-semibold text-[#1F241E] hover:bg-[#F3EDE0]"
                  >
                    {productionPasscodeMissing
                      ? isEn
                        ? "Close"
                        : "Đóng"
                      : isEn
                        ? "Cancel"
                        : "Hủy"}
                  </button>
                  {!productionPasscodeMissing ? (
                    <button
                      type="submit"
                      disabled={submitting || !passcode.trim()}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#24613A] text-sm font-semibold text-white transition hover:bg-[#1B4B2C] disabled:bg-[#CFC4AE]"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : null}
                      <span>
                        {setupRequired
                          ? isEn
                            ? "Save & unlock"
                            : "Lưu & mở khóa"
                          : isEn
                            ? "Unlock"
                            : "Mở khóa"}
                      </span>
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}