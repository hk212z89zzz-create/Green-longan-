import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookPlus,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Send,
  ThumbsUp,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  clearGapQuestions,
  deleteLearnedEntry,
  listGapQuestions,
  listLearnedEntries,
  saveLearnedEntry,
  voteLearnedEntry,
} from "@/src/lib/learnedKnowledgeDb";
import type { AppLanguage } from "@/src/lib/storage";
import type { KnowledgeCategory } from "@/src/shared/knowledgeCore";
import {
  validateBridgeImportPayload,
  type BridgeGapQuestion,
  type BridgeSyncDraft,
  type LearnedKnowledgeRecord,
} from "@/src/shared/trainableKnowledge";

interface LearnedKnowledgeBridgePanelProps {
  language: AppLanguage;
  devToken: string;
  onKnowledgeChanged?: () => void;
  onAuthExpired?: () => void;
}

const CATEGORIES: Array<{ id: KnowledgeCategory; vi: string; en: string }> = [
  { id: "disease", vi: "Bệnh chổi rồng", en: "Witches' broom" },
  { id: "vector", vi: "Nhện lông nhung / Môi giới", en: "Gall mites / Vectors" },
  { id: "identification", vi: "Nhận diện & Giống nhãn", en: "Leaf ID & Varieties" },
  { id: "hygiene", vi: "Vệ sinh vườn & Tỉa cành", en: "Orchard sanitation" },
  { id: "weather", vi: "Thời tiết vùng", en: "Regional weather" },
  { id: "photo", vi: "Chụp ảnh sàng lọc", en: "Screening photos" },
  { id: "guidance", vi: "Hướng dẫn quy trình", en: "Process guidance" },
  { id: "app_help", vi: "Cách dùng ứng dụng", en: "App usage" },
];

export function LearnedKnowledgeBridgePanel({
  language,
  devToken,
  onKnowledgeChanged,
  onAuthExpired,
}: LearnedKnowledgeBridgePanelProps) {
  const isEn = language === "en";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [entries, setEntries] = useState<LearnedKnowledgeRecord[]>([]);
  const [gaps, setGaps] = useState<BridgeGapQuestion[]>([]);
  const [pendingDrafts, setPendingDrafts] = useState<BridgeSyncDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Teach new Q&A form
  const [category, setCategory] = useState<KnowledgeCategory>("disease");
  const [qVi, setQVi] = useState("");
  const [qEn, setQEn] = useState("");
  const [aVi, setAVi] = useState("");
  const [aEn, setAEn] = useState("");
  const [synonymsInput, setSynonymsInput] = useState("");

  const loadLocalAndQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [localEntries, localGaps] = await Promise.all([
        listLearnedEntries(),
        listGapQuestions(),
      ]);
      setEntries(localEntries.filter((e) => e.status === "approved"));
      setGaps(localGaps);

      const res = await fetch("/api/bridge/queue", {
        headers: { Authorization: `Bearer ${devToken}` },
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { drafts?: BridgeSyncDraft[] };
        if (Array.isArray(data.drafts)) {
          setPendingDrafts(data.drafts);
        }
      }
    } catch {
      // Offline mode keeps local entries & gaps available.
    } finally {
      setLoading(false);
    }
  }, [devToken, onAuthExpired]);

  useEffect(() => {
    void loadLocalAndQueue();
  }, [loadLocalAndQueue]);

  const handleTeachSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyAction("teach");
    try {
      const synonyms = synonymsInput
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      const res = await saveLearnedEntry(
        {
          category,
          qVi: qVi.trim(),
          qEn: qEn.trim() || qVi.trim(),
          aVi: aVi.trim(),
          aEn: aEn.trim() || aVi.trim(),
          titleVi: qVi.trim().slice(0, 88),
          titleEn: (qEn.trim() || qVi.trim()).slice(0, 88),
          synonyms,
          keywords: synonyms,
          source: "user_taught",
        },
        { approveImmediately: true }
      );

      if (!res.ok) {
        setError(
          res.reason ||
            (isEn
              ? "Blocked by agricultural safety or wording check."
              : "Không thể lưu do chưa qua kiểm tra an toàn hoặc chính tả.")
        );
        return;
      }

      setQVi("");
      setQEn("");
      setAVi("");
      setAEn("");
      setSynonymsInput("");
      setNotice(
        isEn
          ? "Saved & indexed immediately into the local AI."
          : "Đã lưu và nạp thẳng vào chỉ mục AI cục bộ."
      );
      await loadLocalAndQueue();
      onKnowledgeChanged?.();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushGapsToServer = async () => {
    setError(null);
    setNotice(null);
    setBusyAction("push_gaps");
    try {
      const res = await fetch("/api/bridge/gap-questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({ questions: gaps }),
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { count?: number };
      setNotice(
        isEn
          ? `Sent ${data.count ?? gaps.length} gap question(s) to server bridge queue for your offline Gemini script.`
          : `Đã gửi ${data.count ?? gaps.length} câu chưa có đáp án lên cổng đồng bộ máy chủ để script Gemini ngoài web xử lý.`
      );
    } catch {
      setError(
        isEn
          ? "Could not push gap questions to server."
          : "Chưa đẩy được danh sách câu hỏi thiếu lên máy chủ."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadGapJson = () => {
    const payload = {
      version: "0.4.2",
      exportedAt: new Date().toISOString(),
      gapQuestions: gaps,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gemini-gap-export.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportPackFile = async (file: File) => {
    setError(null);
    setNotice(null);
    setBusyAction("import_file");
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const checked = validateBridgeImportPayload(parsed);
      if (!checked.ok) {
        setError(checked.error || "Tệp JSON đồng bộ chưa hợp lệ.");
        return;
      }

      setPendingDrafts((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const next = checked.accepted.filter((d) => !existingIds.has(d.id));
        return [...next, ...prev];
      });

      setNotice(
        isEn
          ? `Loaded ${checked.accepted.length} safe draft(s) for review (${checked.rejected.length} blocked by safety rules).`
          : `Đã nạp ${checked.accepted.length} bản nháp an toàn để bạn duyệt (${checked.rejected.length} bị lớp an toàn chặn).`
      );
    } catch {
      setError(
        isEn
          ? "Could not parse the selected JSON pack."
          : "Không đọc được tệp JSON gói tri thức này."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveDraft = async (draft: BridgeSyncDraft) => {
    setError(null);
    setNotice(null);
    setBusyAction(`approve_${draft.id}`);
    try {
      const saved = await saveLearnedEntry(
        { ...draft, source: "gemini_bridge" },
        { approveImmediately: true }
      );
      if (!saved.ok) {
        setError(saved.reason || "Mục này không đạt quy tắc an toàn.");
        return;
      }

      await fetch("/api/bridge/resolve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({ ids: [draft.id], decision: "approved" }),
      }).catch(() => {});

      setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      await loadLocalAndQueue();
      onKnowledgeChanged?.();
      setNotice(
        isEn
          ? `Approved "${draft.titleEn}" into local AI.`
          : `Đã duyệt "${draft.titleVi}" vào chỉ mục AI cục bộ.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDiscardDraft = async (draftId: string) => {
    setBusyAction(`discard_${draftId}`);
    try {
      await fetch("/api/bridge/resolve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({ ids: [draftId], decision: "discarded" }),
      }).catch(() => {});
      setPendingDrafts((prev) => prev.filter((d) => d.id !== draftId));
    } finally {
      setBusyAction(null);
    }
  };

  const handleVote = async (id: string) => {
    await voteLearnedEntry(id, 1);
    await loadLocalAndQueue();
    onKnowledgeChanged?.();
  };

  const handleDeleteEntry = async (id: string) => {
    await deleteLearnedEntry(id);
    await loadLocalAndQueue();
    onKnowledgeChanged?.();
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#E4DCCB] bg-white p-3.5 min-[361px]:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
          <BookPlus className="h-4 w-4 text-[#24613A]" />
          <span>
            {isEn
              ? "Trainable text AI & Gemini bridge"
              : "Dạy AI chữ cục bộ & Cầu nối Gemini"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadLocalAndQueue()}
          disabled={loading}
          aria-label={isEn ? "Refresh knowledge & bridge queue" : "Làm mới"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] text-[#24613A] hover:bg-[#E7F1EA]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <p className="text-xs leading-relaxed text-[#525B50]">
        {isEn
          ? "Teach new bilingual Q&As + synonyms directly on this device, or sync reviewed packs from the off-web Gemini companion script (the client still holds 0 secrets)."
          : "Bạn có thể dạy trực tiếp câu hỏi + từ đồng nghĩa trên máy, hoặc duyệt gói tri thức từ script Gemini chạy ngoài web (trình duyệt vẫn giữ 0 khóa bí mật)."}
      </p>

      {/* Alerts */}
      {notice ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#D4E3D8] bg-[#E7F1EA] px-3 py-2 text-xs text-[#1B4B2C]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
          <span>{notice}</span>
        </div>
      ) : null}
      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#E2B9B2] bg-[#FBEAE7] px-3 py-2 text-xs text-[#7A271C]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A63A2B]" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* 1. Direct Teach Form */}
      <form
        onSubmit={(e) => void handleTeachSubmit(e)}
        className="space-y-2 rounded-xl border border-[#E4DCCB] bg-[#FBF8F1] p-3"
      >
        <div className="text-xs font-semibold text-[#1F241E]">
          {isEn ? "Teach a new answer directly" : "Dạy trực tiếp tri thức mới"}
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
          className="min-h-[40px] w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 text-xs font-medium text-[#1F241E]"
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {isEn ? c.en : c.vi}
            </option>
          ))}
        </select>

        <input
          type="text"
          required
          value={qVi}
          onChange={(e) => setQVi(e.target.value)}
          placeholder={
            isEn ? "Question in Vietnamese (required)..." : "Câu hỏi tiếng Việt (bắt buộc)..."
          }
          className="min-h-[40px] w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
        />

        <input
          type="text"
          value={qEn}
          onChange={(e) => setQEn(e.target.value)}
          placeholder={
            isEn ? "Question in English (optional)..." : "Câu hỏi tiếng Anh (tùy chọn)..."
          }
          className="min-h-[40px] w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
        />

        <textarea
          required
          rows={2}
          value={aVi}
          onChange={(e) => setAVi(e.target.value)}
          placeholder={
            isEn
              ? "Safe Vietnamese guidance (no chemical doses, use tôi – bạn)..."
              : "Câu trả lời tiếng Việt an toàn (không kê liều thuốc, dùng tôi – bạn)..."
          }
          className="w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 py-2 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
        />

        <textarea
          rows={2}
          value={aEn}
          onChange={(e) => setAEn(e.target.value)}
          placeholder={
            isEn
              ? "English answer (optional)..."
              : "Câu trả lời tiếng Anh (tùy chọn)..."
          }
          className="w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 py-2 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
        />

        <input
          type="text"
          value={synonymsInput}
          onChange={(e) => setSynonymsInput(e.target.value)}
          placeholder={
            isEn
              ? "Synonyms comma-separated (e.g. gall mite, eriophyes)"
              : "Từ đồng nghĩa, cách bởi dấu phẩy (vd: nhện trắng, rệp lông)"
          }
          className="min-h-[40px] w-full rounded-lg border border-[#CFC4AE] bg-white px-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
        />

        <button
          type="submit"
          disabled={busyAction === "teach" || !qVi.trim() || !aVi.trim()}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#24613A] px-3 text-xs font-semibold text-white transition hover:bg-[#1B4B2C] disabled:bg-[#CFC4AE]"
        >
          {busyAction === "teach" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <BookPlus className="h-3.5 w-3.5" />
          )}
          <span>
            {isEn ? "Screen & add to local AI" : "Kiểm tra an toàn & dạy AI ngay"}
          </span>
        </button>
      </form>

      {/* 2. External Gemini Sync Bridge */}
      <div className="space-y-2.5 rounded-xl border border-[#E4DCCB] bg-[#FBF8F1] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#1F241E]">
            {isEn
              ? `Unresolved questions (${gaps.length})`
              : `Câu hỏi chưa khớp sâu (${gaps.length})`}
          </span>
          {gaps.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                void clearGapQuestions().then(() => setGaps([]));
              }}
              className="text-[11px] font-semibold text-[#A63A2B] hover:underline"
            >
              {isEn ? "Clear list" : "Xóa danh sách"}
            </button>
          ) : null}
        </div>

        {gaps.length > 0 ? (
          <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-[#525B50]">
            {gaps.slice(0, 6).map((g) => (
              <li key={g.id} className="truncate">
                · {g.query}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-[#525B50]">
            {isEn
              ? "No gap queries logged yet. Low-match chat questions appear here automatically."
              : "Chưa có câu hỏi hụt nào. Các câu hỏi mới mà AI cục bộ chưa khớp rõ sẽ tự lưu tại đây."}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void handleImportPackFile(f);
          }}
        />

        <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
          <button
            type="button"
            disabled={gaps.length === 0 || busyAction === "push_gaps"}
            onClick={() => void handlePushGapsToServer()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#24613A] bg-white px-2.5 text-[11px] font-semibold text-[#24613A] hover:bg-[#E7F1EA] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Push to server" : "Gửi lên cổng"}</span>
          </button>

          <button
            type="button"
            disabled={gaps.length === 0}
            onClick={handleDownloadGapJson}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#CFC4AE] bg-white px-2.5 text-[11px] font-semibold text-[#1F241E] hover:bg-[#F3EDE0] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Gap JSON" : "Tải câu hỏi"}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#24613A] bg-white px-2.5 text-[11px] font-semibold text-[#24613A] hover:bg-[#E7F1EA]"
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Import JSON" : "Nạp gói Gemini"}</span>
          </button>
        </div>

        {/* Pending Gemini Bridge Queue */}
        {pendingDrafts.length > 0 ? (
          <div className="space-y-2 border-t border-[#E4DCCB] pt-2.5">
            <div className="text-xs font-semibold text-[#1B4B2C]">
              {isEn
                ? `Pending Gemini drafts (${pendingDrafts.length})`
                : `Chờ duyệt từ Gemini ngoài web (${pendingDrafts.length})`}
            </div>
            {pendingDrafts.map((draft) => (
              <div
                key={draft.id}
                className="space-y-1.5 rounded-lg border border-[#D4E3D8] bg-white p-2.5 text-xs"
              >
                <div className="font-semibold text-[#1F241E]">
                  {isEn ? draft.titleEn : draft.titleVi}
                </div>
                <div className="text-[11px] leading-relaxed text-[#525B50]">
                  {isEn ? draft.aEn : draft.aVi}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleApproveDraft(draft)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#24613A] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1B4B2C]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{isEn ? "Approve & index" : "Duyệt & nạp AI"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDiscardDraft(draft.id)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4A49B] bg-white px-2.5 text-[11px] font-semibold text-[#A63A2B] hover:bg-[#FBEAE7]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{isEn ? "Discard" : "Bỏ qua"}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* 3. Approved Local Learned Entries */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#1F241E]">
          {isEn
            ? `Approved local entries (${entries.length})`
            : `Tri thức đã học trên máy (${entries.length})`}
        </div>
        {entries.length === 0 ? (
          <p className="text-[11px] text-[#525B50]">
            {isEn
              ? "No custom learned entries yet."
              : "Chưa có mục tự học nào được lưu."}
          </p>
        ) : (
          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {entries.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E4DCCB] bg-[#FBF8F1] p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#1F241E]">
                    {isEn ? item.titleEn : item.titleVi}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#525B50]">
                    {item.source === "gemini_bridge" ? "Gemini bridge" : isEn ? "Direct" : "Dạy tay"}{" "}
                    · {isEn ? "Boost" : "Ưu tiên"} ×{item.priorityBoost} · +{item.helpfulVotes}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleVote(item.id)}
                    aria-label={isEn ? "Boost priority" : "Tăng ưu tiên"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4E3D8] bg-white text-[#24613A] hover:bg-[#E7F1EA]"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteEntry(item.id)}
                    aria-label={isEn ? "Delete entry" : "Xóa mục"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2B9B2] bg-white text-[#A63A2B] hover:bg-[#FBEAE7]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}