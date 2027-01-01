import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Play,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  approveMultipleLearnedEntries,
  deleteLearnedEntry,
  listGapQuestions,
  listLearnedEntries,
  listTrainingRuns,
  saveLearnedEntry,
  type StoredTrainingRun,
} from "@/src/lib/learnedKnowledgeDb";
import {
  runSelfPlayTrainingBatch,
  type TrainingStage,
} from "@/src/lib/geminiBridgeClient";
import type { AppLanguage } from "@/src/lib/storage";
import type { KnowledgeCategory } from "@/src/shared/knowledgeCore";
import {
  AUTO_APPROVE_SCORE_THRESHOLD,
  type AutoBridgeNetworkState,
} from "@/src/shared/selfPlayTrainer";
import type { LearnedKnowledgeRecord } from "@/src/shared/trainableKnowledge";

interface TrainingStudioModalProps {
  open: boolean;
  language: AppLanguage;
  devToken: string;
  autoBridgeEnabled: boolean;
  networkState: AutoBridgeNetworkState;
  backgroundTraining: boolean;
  lastBackgroundNotice: string | null;
  onClose: () => void;
  onToggleAutoBridge: (next: boolean) => void;
  onKnowledgeChanged: () => void;
}

const TOPIC_OPTIONS: Array<{ id: KnowledgeCategory | "all"; vi: string; en: string }> = [
  { id: "all", vi: "Tất cả chủ đề", en: "All topics" },
  { id: "disease", vi: "Bệnh chổi rồng", en: "Witches' broom" },
  { id: "vector", vi: "Nhện lông nhung", en: "Gall mites" },
  { id: "identification", vi: "Nhận diện lá", en: "Leaf identification" },
  { id: "variety", vi: "Giống nhãn", en: "Varieties" },
  { id: "weather", vi: "Thời tiết trồng nhãn", en: "Planting weather" },
  { id: "hygiene", vi: "Vệ sinh & tỉa cành", en: "Sanitation & pruning" },
  { id: "guidance", vi: "Quy trình an toàn", en: "Safe guidance" },
  { id: "photo", vi: "Chụp ảnh sàng lọc", en: "Photo tips" },
];

const STAGE_LABELS: Record<TrainingStage, { vi: string; en: string }> = {
  idle: { vi: "Sẵn sàng", en: "Ready" },
  selecting: { vi: "Đang chọn hạt giống từ câu hỏi trống & 8 chiều…", en: "Selecting chat gaps & 8D seeds…" },
  generating: { vi: "Google AI đang tạo câu hỏi và câu trả lời tự nhiên…", en: "Google AI is generating natural Q&As…" },
  scoring: { vi: "Đang chấm điểm tự nhiên, mới lạ và kiểm tra an toàn…", en: "Scoring naturalness, novelty & safety…" },
  saving: { vi: "Đang lưu vào bộ nhớ trên máy…", en: "Saving candidates locally…" },
  done: { vi: "Đã hoàn tất lô luyện tập", en: "Training batch complete" },
  error: { vi: "Chưa hoàn tất lượt này", en: "Batch did not complete" },
};

export function TrainingStudioModal({
  open,
  language,
  devToken,
  autoBridgeEnabled,
  networkState,
  backgroundTraining,
  lastBackgroundNotice,
  onClose,
  onToggleAutoBridge,
  onKnowledgeChanged,
}: TrainingStudioModalProps) {
  const isEn = language === "en";

  const [entries, setEntries] = useState<LearnedKnowledgeRecord[]>([]);
  const [gapCount, setGapCount] = useState(0);
  const [runs, setRuns] = useState<StoredTrainingRun[]>([]);
  const [batchSize, setBatchSize] = useState<3 | 5 | 8>(5);
  const [topicFilter, setTopicFilter] = useState<KnowledgeCategory | "all">("all");
  const [stage, setStage] = useState<TrainingStage>("idle");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRuns, setShowRuns] = useState(false);
  const [previewLang, setPreviewLang] = useState<"vi" | "en">(language);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQ, setEditQ] = useState("");
  const [editA, setEditA] = useState("");

  useEffect(() => {
    setPreviewLang(language);
  }, [language]);

  const reload = useCallback(async () => {
    const [allEntries, allGaps] = await Promise.all([
      listLearnedEntries(),
      listGapQuestions(),
    ]);
    setEntries(allEntries);
    setGapCount(allGaps.length);
    setRuns(listTrainingRuns());
  }, []);

  useEffect(() => {
    if (!open) return;
    void reload();
  }, [open, reload, backgroundTraining]);

  const approvedCount = useMemo(
    () => entries.filter((e) => e.status === "approved").length,
    [entries]
  );
  const pendingEntries = useMemo(
    () =>
      entries
        .filter((e) => e.status === "pending")
        .sort((a, b) => (b.rubricScore?.total ?? 0) - (a.rubricScore?.total ?? 0)),
    [entries]
  );
  const highScoreIds = useMemo(
    () =>
      pendingEntries
        .filter((e) => (e.rubricScore?.total ?? 0) >= AUTO_APPROVE_SCORE_THRESHOLD)
        .map((e) => e.id),
    [pendingEntries]
  );
  const lastRun = runs[0] ?? null;

  if (!open) return null;

  const handleRunBatch = async () => {
    if (busy || backgroundTraining) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await runSelfPlayTrainingBatch({
        language,
        count: batchSize,
        devToken,
        topicFilter,
        trigger: "manual",
        onStage: setStage,
      });
      await reload();
      if (!result.ok || !result.run) {
        setError(
          result.error ||
            (isEn
              ? "Could not generate a training batch right now."
              : "Chưa tạo được lô luyện tập lúc này.")
        );
        return;
      }
      setNotice(
        isEn
          ? `Added ${result.run.accepted} natural draft(s) (avg score ${result.run.avgScore}/100 · safety filtered ${result.run.rejectedSafety} · duplicates skipped ${result.run.rejectedDuplicate}).`
          : `Đã thêm ${result.run.accepted} cặp hỏi đáp tự nhiên (điểm TB ${result.run.avgScore}/100 · lọc an toàn ${result.run.rejectedSafety} · bỏ trùng ${result.run.rejectedDuplicate}).`
      );
      onKnowledgeChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleApproveOne = async (rec: LearnedKnowledgeRecord) => {
    setError(null);
    const res = await saveLearnedEntry(rec, { approveImmediately: true });
    if (!res.ok) {
      setError(
        res.reason ||
          (isEn
            ? "Could not approve this item due to safety rules."
            : "Mục này chưa đạt kiểm tra an toàn nên chưa duyệt được.")
      );
      return;
    }
    await reload();
    onKnowledgeChanged();
  };

  const handleApproveHighScore = async () => {
    if (highScoreIds.length === 0) return;
    setError(null);
    const count = await approveMultipleLearnedEntries(highScoreIds);
    setNotice(
      isEn
        ? `Promoted ${count} high-scoring Q&A pair(s) into the live offline bank.`
        : `Đã đưa ${count} cặp điểm cao vào kho hỏi đáp chạy ngay trên máy.`
    );
    await reload();
    onKnowledgeChanged();
  };

  const handleDiscard = async (id: string) => {
    await deleteLearnedEntry(id);
    if (editingId === id) setEditingId(null);
    await reload();
    onKnowledgeChanged();
  };

  const startEdit = (rec: LearnedKnowledgeRecord) => {
    setEditingId(rec.id);
    setEditQ(previewLang === "en" ? rec.qEn : rec.qVi);
    setEditA(previewLang === "en" ? rec.aEn : rec.aVi);
  };

  const saveEdit = async (rec: LearnedKnowledgeRecord) => {
    setError(null);
    const updated =
      previewLang === "en"
        ? { ...rec, qEn: editQ.trim(), aEn: editA.trim() }
        : { ...rec, qVi: editQ.trim(), aVi: editA.trim() };
    const res = await saveLearnedEntry(updated, { approveImmediately: false });
    if (!res.ok) {
      setError(
        res.reason ||
          (isEn ? "Edit did not pass safety check." : "Nội dung chỉnh sửa chưa đạt kiểm tra an toàn.")
      );
      return;
    }
    setEditingId(null);
    await reload();
  };

  const networkLabel = isEn ? networkState.labelEn : networkState.labelVi;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Self-Play Training Studio" : "Phòng tự luyện hỏi đáp AI"}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[#FFFFFF] text-[#1F241E] shadow-xl sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E1E6E0] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#1F241E] sm:text-lg">
              {isEn ? "Self-Play Q&A Training" : "Tự huấn luyện hỏi đáp"}
            </h2>
            <p className="truncate text-xs text-[#525B50]">
              {isEn
                ? `${networkLabel} · ${approvedCount} approved · ${pendingEntries.length} pending · ${gapCount} gaps`
                : `${networkLabel} · ${approvedCount} đã duyệt · ${pendingEntries.length} chờ duyệt · ${gapCount} câu hỏi trống`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Đóng"}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#525B50] transition hover:bg-[#F0F2F0] hover:text-[#1F241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Wi-Fi auto-connect row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7ECE6] pb-4">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 text-[#24613A]">
                {networkState.eligible ? (
                  <Wifi className="h-4 w-4" />
                ) : (
                  <WifiOff className="h-4 w-4 text-[#525B50]" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#1F241E]">
                  {isEn
                    ? "Auto-connect & gentle background cycle on Wi-Fi"
                    : "Tự kết nối và luyện nhẹ khi có Wi-Fi"}
                </div>
                <p className="text-xs leading-relaxed text-[#525B50]">
                  {isEn
                    ? "Runs on Wi-Fi/Ethernet (falls back to online check on Safari), skips cellular/Data Saver, and generates at most 3 scored pairs every 20 minutes."
                    : "Tự bật trên Wi-Fi (Safari kiểm tra trực tuyến), bỏ qua 4G/tiết kiệm dữ liệu, và tạo tối đa 3 cặp tự nhiên mỗi 20 phút."}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoBridgeEnabled}
              onClick={() => onToggleAutoBridge(!autoBridgeEnabled)}
              className={`min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-semibold transition ${
                autoBridgeEnabled
                  ? "bg-[#24613A] text-white hover:bg-[#1B4B2C]"
                  : "border border-[#CFD7CE] bg-[#F0F2F0] text-[#1F241E] hover:bg-[#E7F1EA]"
              }`}
            >
              {autoBridgeEnabled
                ? isEn
                  ? "Auto: On"
                  : "Tự động: Bật"
                : isEn
                  ? "Auto: Paused"
                  : "Tự động: Tạm dừng"}
            </button>
          </div>

          {/* Batch controls */}
          <div className="flex flex-col gap-3 border-b border-[#E7ECE6] py-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-1 flex-wrap items-end gap-3">
              <div>
                <div className="mb-1.5 text-xs font-medium text-[#525B50]">
                  {isEn ? "Pairs per batch" : "Số cặp mỗi lượt"}
                </div>
                <div className="inline-flex rounded-xl bg-[#F0F2F0] p-1">
                  {([3, 5, 8] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBatchSize(n)}
                      className={`min-h-[38px] min-w-[44px] rounded-lg px-3 text-xs font-semibold tabular-nums transition ${
                        batchSize === n
                          ? "bg-white text-[#1F241E] shadow-xs"
                          : "text-[#525B50] hover:text-[#1F241E]"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-[160px] flex-1">
                <label
                  htmlFor="train-topic-select"
                  className="mb-1.5 block text-xs font-medium text-[#525B50]"
                >
                  {isEn ? "Topic focus" : "Chủ đề ưu tiên"}
                </label>
                <select
                  id="train-topic-select"
                  value={topicFilter}
                  onChange={(e) =>
                    setTopicFilter(e.target.value as KnowledgeCategory | "all")
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#CFD7CE] bg-white px-3 text-sm text-[#1F241E] outline-none focus:border-[#24613A]"
                >
                  {TOPIC_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isEn ? t.en : t.vi}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={busy || backgroundTraining}
              onClick={() => void handleRunBatch()}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#24613A] px-5 text-sm font-semibold text-white transition hover:bg-[#1B4B2C] disabled:opacity-60"
            >
              {busy || backgroundTraining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {busy || backgroundTraining
                ? isEn
                  ? "Training…"
                  : "Đang luyện…"
                : isEn
                  ? "Run Training Batch"
                  : "Chạy lượt luyện tập"}
            </button>
          </div>

          {/* Stage progress / notices */}
          {(busy || backgroundTraining || notice || error || lastBackgroundNotice) && (
            <div className="space-y-2 py-3 text-xs leading-relaxed">
              {(busy || backgroundTraining) && (
                <div className="text-[#24613A]">
                  {isEn
                    ? STAGE_LABELS[busy ? stage : "generating"].en
                    : STAGE_LABELS[busy ? stage : "generating"].vi}
                </div>
              )}
              {notice && <div className="text-[#24613A]">{notice}</div>}
              {!notice && lastBackgroundNotice && (
                <div className="text-[#525B50]">{lastBackgroundNotice}</div>
              )}
              {error && <div className="text-[#9B2C2C]">{error}</div>}
            </div>
          )}

          {/* Review list header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-2">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-[#1F241E]">
                {isEn
                  ? `Drafts to review (${pendingEntries.length})`
                  : `Cặp chờ duyệt (${pendingEntries.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewLang((p) => (p === "vi" ? "en" : "vi"))}
                className="min-h-[36px] text-xs font-medium text-[#24613A] underline-offset-2 hover:underline"
              >
                {previewLang === "vi" ? "VI · Xem EN" : "EN · View VI"}
              </button>
            </div>
            {highScoreIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleApproveHighScore()}
                className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E7F1EA] px-3 text-xs font-semibold text-[#24613A] transition hover:bg-[#D5E7DA]"
              >
                <CheckCheck className="h-4 w-4" />
                {isEn
                  ? `Approve score ≥ ${AUTO_APPROVE_SCORE_THRESHOLD} (${highScoreIds.length})`
                  : `Duyệt nhanh điểm ≥ ${AUTO_APPROVE_SCORE_THRESHOLD} (${highScoreIds.length})`}
              </button>
            )}
          </div>

          {pendingEntries.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#525B50]">
              {isEn
                ? "No drafts waiting right now. Run a batch above or keep Wi-Fi auto-connect on."
                : "Hiện chưa có cặp nào chờ duyệt. Bạn bấm Chạy lượt luyện tập hoặc để chế độ tự bật trên Wi-Fi nhé."}
            </div>
          ) : (
            <div className="divide-y divide-[#E7ECE6]">
              {pendingEntries.map((rec) => {
                const score = rec.rubricScore;
                const isEditing = editingId === rec.id;
                return (
                  <article key={rec.id} className="py-4">
                    <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525B50] tabular-nums">
                      <span>
                        {rec.seedOrigin === "gap"
                          ? isEn
                            ? "From chat gap"
                            : "Từ câu hỏi trống"
                          : isEn
                            ? "From 8D scenario"
                            : "Từ tình huống 8 chiều"}
                      </span>
                      {score && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#24613A]">
                            {score.total}/100
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isEn
                              ? `Natural ${score.naturalness}/35`
                              : `Tự nhiên ${score.naturalness}/35`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isEn
                              ? `Novelty ${score.novelty}/35`
                              : `Mới lạ ${score.novelty}/35`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isEn
                              ? `Grounding ${score.grounding}/30`
                              : `Đủ ý ${score.grounding}/30`}
                          </span>
                        </>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5 pt-1">
                        <input
                          type="text"
                          value={editQ}
                          onChange={(e) => setEditQ(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#CFD7CE] px-3 text-sm text-[#1F241E] outline-none focus:border-[#24613A]"
                        />
                        <textarea
                          rows={3}
                          value={editA}
                          onChange={(e) => setEditA(e.target.value)}
                          className="w-full rounded-xl border border-[#CFD7CE] p-3 text-sm leading-relaxed text-[#1F241E] outline-none focus:border-[#24613A]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void saveEdit(rec)}
                            className="min-h-[40px] rounded-lg bg-[#24613A] px-4 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                          >
                            {isEn ? "Save" : "Lưu"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-[#525B50] hover:bg-[#F0F2F0]"
                          >
                            {isEn ? "Cancel" : "Hủy"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h4 className="text-sm font-semibold leading-snug text-[#1F241E]">
                          {previewLang === "en" ? rec.qEn : rec.qVi}
                        </h4>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#374036]">
                          {previewLang === "en" ? rec.aEn : rec.aVi}
                        </p>
                        {score && score.styleNotes.length > 0 && (
                          <p className="mt-1.5 text-xs text-[#7B5A12]">
                            {score.styleNotes.join(" · ")}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleApproveOne(rec)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#24613A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1B4B2C]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {isEn ? "Approve" : "Duyệt dùng"}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(rec)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F0F2F0] px-3 text-xs font-medium text-[#1F241E] transition hover:bg-[#E7F1EA]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {isEn ? "Edit" : "Sửa"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDiscard(rec.id)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#9B2C2C] transition hover:bg-[#FDF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {isEn ? "Discard" : "Bỏ qua"}
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Collapsible recent training history */}
          {runs.length > 0 && (
            <div className="mt-4 border-t border-[#E1E6E0] pt-3">
              <button
                type="button"
                onClick={() => setShowRuns((prev) => !prev)}
                className="flex min-h-[44px] w-full items-center justify-between text-left text-xs font-semibold text-[#525B50] hover:text-[#1F241E]"
              >
                <span className="tabular-nums">
                  {isEn
                    ? `Recent runs (${runs.length})${lastRun ? ` · last avg ${lastRun.avgScore}/100` : ""}`
                    : `Lịch sử luyện tập (${runs.length})${lastRun ? ` · gần nhất ${lastRun.avgScore}/100` : ""}`}
                </span>
                {showRuns ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showRuns && (
                <div className="divide-y divide-[#EEF2EE] pb-2 text-xs text-[#525B50] tabular-nums">
                  {runs.slice(0, 8).map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        {r.trigger === "auto_wifi"
                          ? isEn
                            ? "Auto Wi-Fi"
                            : "Tự động Wi-Fi"
                          : isEn
                            ? "Manual"
                            : "Thủ công"}
                        {" · "}
                        {new Date(r.ranAt).toLocaleString(
                          isEn ? "en-US" : "vi-VN",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "2-digit",
                            month: "2-digit",
                          }
                        )}
                      </span>
                      <span>
                        {isEn
                          ? `+${r.accepted}/${r.requested} · avg ${r.avgScore} · dup ${r.rejectedDuplicate} · safe-skip ${r.rejectedSafety}`
                          : `+${r.accepted}/${r.requested} · TB ${r.avgScore} · trùng ${r.rejectedDuplicate} · lọc ${r.rejectedSafety}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}