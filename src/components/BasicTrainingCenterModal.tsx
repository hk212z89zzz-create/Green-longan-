import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  FlaskConical,
  ImagePlus,
  Loader2,
  Pencil,
  Play,
  Square,
  ThumbsUp,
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
  voteLearnedEntry,
  type StoredTrainingRun,
} from "@/src/lib/learnedKnowledgeDb";
import {
  runSelfPlayTrainingBatch,
  type BridgeConnectionState,
  type TrainingStage,
} from "@/src/lib/geminiBridgeClient";
import {
  listTrainingImages,
  listTrainingRounds,
  saveTrainingImagesBatch,
  saveTrainingRound,
  type TrainingImageRecord,
} from "@/src/lib/trainingDb";
import {
  loadSavedModelMeta,
  trainLocalClassifier,
  type SavedTrainingModelMeta,
} from "@/src/lib/trainingEngine";
import { importDatasetFromFiles } from "@/src/lib/trainingZip";
import type { AppLanguage } from "@/src/lib/storage";
import type { KnowledgeCategory } from "@/src/shared/knowledgeCore";
import {
  ACTIVE_CLASSES,
  formatPercent,
  type ActiveClassKey,
} from "@/src/shared/longan";
import {
  AUTO_APPROVE_SCORE_THRESHOLD,
  type AutoBridgeNetworkState,
} from "@/src/shared/selfPlayTrainer";
import {
  computeConfusionAndMetrics,
  type TrainingEpochPoint,
  type TrainingRoundSnapshot,
} from "@/src/shared/training";
import type {
  BridgeGapQuestion,
  LearnedKnowledgeRecord,
} from "@/src/shared/trainableKnowledge";

export type BasicTrainingTab = "selfplay" | "teach" | "vision";

interface BasicTrainingCenterModalProps {
  open: boolean;
  initialTab?: BasicTrainingTab;
  language: AppLanguage;
  devModeActive: boolean;
  devToken: string | null;
  threshold: number;
  bridgeState: BridgeConnectionState;
  autoBridgeEnabled: boolean;
  networkState: AutoBridgeNetworkState;
  backgroundTraining: boolean;
  lastBackgroundNotice: string | null;
  onClose: () => void;
  onToggleAutoBridge: (next: boolean) => void;
  onKnowledgeChanged: () => void;
  onTrainedModelActivated?: (modelName: string) => void;
  onOpenDevTrainingHub?: () => void;
  onOpenDevSelfPlayStudio?: () => void;
}

const TOPIC_OPTIONS: Array<{ id: KnowledgeCategory | "all"; vi: string; en: string }> = [
  { id: "all", vi: "Tất cả chủ đề", en: "All topics" },
  { id: "disease", vi: "Bệnh chổi rồng", en: "Witches' broom" },
  { id: "vector", vi: "Nhện lông nhung", en: "Gall mites" },
  { id: "identification", vi: "Nhận diện lá", en: "Leaf ID" },
  { id: "variety", vi: "Giống nhãn", en: "Varieties" },
  { id: "weather", vi: "Thời tiết vùng", en: "Weather" },
  { id: "hygiene", vi: "Vệ sinh & tỉa cành", en: "Sanitation" },
  { id: "guidance", vi: "Hướng dẫn an toàn", en: "Safe guidance" },
  { id: "photo", vi: "Chụp ảnh sàng lọc", en: "Photo tips" },
];

const STAGE_LABELS: Record<TrainingStage, { vi: string; en: string }> = {
  idle: { vi: "Sẵn sàng", en: "Ready" },
  selecting: { vi: "Đang chọn câu hỏi hụt & tình huống thực tế…", en: "Picking gap questions & scenarios…" },
  generating: { vi: "Google AI đang soạn câu hỏi đáp tự nhiên…", en: "Google AI is drafting Q&A pairs…" },
  scoring: { vi: "Đang chấm điểm an toàn & lọc trùng…", en: "Scoring safety & checking duplicates…" },
  saving: { vi: "Đang lưu vào hàng chờ duyệt nhanh…", en: "Saving to quick review queue…" },
  done: { vi: "Hoàn tất lượt tự luyện", en: "Training batch complete" },
  error: { vi: "Chưa hoàn tất lượt này", en: "Batch did not complete" },
};

const CLASS_LABEL_VI: Record<ActiveClassKey, string> = {
  choi_rong: "Chổi rồng",
  healthy: "Khỏe mạnh",
  khong_phai_la_nhan: "Không phải lá nhãn",
};

const CLASS_LABEL_EN: Record<ActiveClassKey, string> = {
  choi_rong: "Witches' broom",
  healthy: "Healthy",
  khong_phai_la_nhan: "Not longan leaf",
};

function MiniAccuracyChart({
  history,
  isEn,
}: {
  history: TrainingEpochPoint[];
  isEn: boolean;
}) {
  if (history.length === 0) return null;
  const w = 340;
  const h = 112;
  const pad = 20;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const maxEpoch = Math.max(2, history[history.length - 1]?.epoch ?? 2);

  const toX = (epoch: number) =>
    pad + ((epoch - 1) / Math.max(1, maxEpoch - 1)) * innerW;
  const toY = (val: number) =>
    pad + (1 - Math.max(0, Math.min(1, val))) * innerH;

  const trainPath = history
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.epoch).toFixed(1)},${toY(p.acc).toFixed(1)}`)
    .join(" ");
  const valPoints = history.filter((p) => p.valAcc !== undefined);
  const valPath = valPoints
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.epoch).toFixed(1)},${toY(p.valAcc ?? 0).toFixed(1)}`)
    .join(" ");

  return (
    <div className="rounded-xl border border-[#DDD5C5] bg-white p-3">
      <div className="mb-1.5 flex items-center justify-between text-xs text-[#525B50]">
        <span>{isEn ? "Training accuracy curve" : "Tiến trình độ chính xác"}</span>
        <span className="tabular-nums">
          {isEn ? "Train" : "Học"} {valPoints.length > 0 ? "· Val" : ""}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[112px] w-full overflow-visible"
        role="img"
        aria-label={isEn ? "TF.js training accuracy chart" : "Biểu đồ huấn luyện TF.js"}
      >
        {[0, 0.5, 1].map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={pad}
                x2={w - pad}
                y1={y}
                y2={y}
                stroke="#E4DCCB"
                strokeDasharray={tick === 0.5 ? "3 3" : undefined}
              />
              <text
                x={pad - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-[#6B756A] text-[9px]"
              >
                {Math.round(tick * 100)}%
              </text>
            </g>
          );
        })}
        <path
          d={trainPath}
          fill="none"
          stroke="#24613A"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {valPath ? (
          <path
            d={valPath}
            fill="none"
            stroke="#B45309"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </svg>
    </div>
  );
}

export function BasicTrainingCenterModal({
  open,
  initialTab = "selfplay",
  language,
  devModeActive,
  devToken,
  threshold,
  bridgeState,
  autoBridgeEnabled,
  networkState,
  backgroundTraining,
  lastBackgroundNotice,
  onClose,
  onToggleAutoBridge,
  onKnowledgeChanged,
  onTrainedModelActivated,
  onOpenDevTrainingHub,
  onOpenDevSelfPlayStudio,
}: BasicTrainingCenterModalProps) {
  const isEn = language === "en";
  const [tab, setTab] = useState<BasicTrainingTab>(initialTab);

  // Knowledge & Self-Play state
  const [entries, setEntries] = useState<LearnedKnowledgeRecord[]>([]);
  const [gaps, setGaps] = useState<BridgeGapQuestion[]>([]);
  const [runs, setRuns] = useState<StoredTrainingRun[]>([]);
  const [batchSize, setBatchSize] = useState<3 | 5 | 8>(3);
  const [topicFilter, setTopicFilter] = useState<KnowledgeCategory | "all">("all");
  const [stage, setStage] = useState<TrainingStage>("idle");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQ, setEditQ] = useState("");
  const [editA, setEditA] = useState("");

  // Direct teach form state
  const [teachCategory, setTeachCategory] = useState<KnowledgeCategory>("disease");
  const [teachQVi, setTeachQVi] = useState("");
  const [teachQEn, setTeachQEn] = useState("");
  const [teachAVi, setTeachAVi] = useState("");
  const [teachAEn, setTeachAEn] = useState("");
  const [teachSynonyms, setTeachSynonyms] = useState("");

  // Vision TF.js state
  const [visionImages, setVisionImages] = useState<TrainingImageRecord[]>([]);
  const [visionRounds, setVisionRounds] = useState<TrainingRoundSnapshot[]>([]);
  const [savedModelMeta, setSavedModelMeta] = useState<SavedTrainingModelMeta | null>(null);
  const [uploadLabel, setUploadLabel] = useState<ActiveClassKey>("healthy");
  const [epochs, setEpochs] = useState<8 | 12 | 20>(12);
  const [isTrainingVision, setIsTrainingVision] = useState(false);
  const [visionHistory, setVisionHistory] = useState<TrainingEpochPoint[]>([]);
  const [visionStatus, setVisionStatus] = useState<string | null>(null);
  const stopVisionRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNotice(null);
      setError(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!devModeActive && batchSize === 8) {
      setBatchSize(5);
    }
  }, [devModeActive, batchSize]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const reloadKnowledge = useCallback(async () => {
    const [allEntries, allGaps] = await Promise.all([
      listLearnedEntries(),
      listGapQuestions(),
    ]);
    setEntries(allEntries);
    setGaps(allGaps);
    setRuns(listTrainingRuns());
  }, []);

  const reloadVision = useCallback(async () => {
    const [imgs, rds] = await Promise.all([
      listTrainingImages(),
      listTrainingRounds(),
    ]);
    setVisionImages(imgs);
    setVisionRounds(rds);
    setSavedModelMeta(loadSavedModelMeta());
  }, []);

  useEffect(() => {
    if (!open) return;
    void reloadKnowledge();
    void reloadVision();
  }, [open, reloadKnowledge, reloadVision, backgroundTraining]);

  const pendingEntries = useMemo(
    () =>
      entries
        .filter((e) => e.status === "pending")
        .sort((a, b) => (b.rubricScore?.total ?? 0) - (a.rubricScore?.total ?? 0)),
    [entries]
  );
  const approvedEntries = useMemo(
    () => entries.filter((e) => e.status === "approved"),
    [entries]
  );
  const highScoreIds = useMemo(
    () =>
      pendingEntries
        .filter((e) => (e.rubricScore?.total ?? 0) >= AUTO_APPROVE_SCORE_THRESHOLD)
        .map((e) => e.id),
    [pendingEntries]
  );

  const classCounts = useMemo(() => {
    const out: Record<ActiveClassKey, number> = {
      choi_rong: 0,
      healthy: 0,
      khong_phai_la_nhan: 0,
    };
    for (const img of visionImages) {
      if (img.reviewStatus === "excluded") continue;
      out[img.label] = (out[img.label] ?? 0) + 1;
    }
    return out;
  }, [visionImages]);

  const totalActivePhotos =
    classCounts.choi_rong + classCounts.healthy + classCounts.khong_phai_la_nhan;
  const lastRun = runs[0] ?? null;

  if (!open) return null;

  const handleRunSelfPlay = async () => {
    if (busy || backgroundTraining) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await runSelfPlayTrainingBatch({
        language,
        count: batchSize,
        devToken: devToken ?? undefined,
        topicFilter,
        trigger: "manual",
        onStage: setStage,
      });
      await reloadKnowledge();
      onKnowledgeChanged();
      if (!result.ok || !result.run) {
        setError(
          result.error ||
            (isEn
              ? "Could not generate a training batch right now."
              : "Chưa tạo được lượt tự luyện lúc này.")
        );
        return;
      }
      setNotice(
        isEn
          ? `Added ${result.run.accepted} scored draft(s) to quick review (avg ${result.run.avgScore}/100 · safety filtered ${result.run.rejectedSafety} · duplicates skipped ${result.run.rejectedDuplicate}).`
          : `Đã thêm ${result.run.accepted} mục chờ duyệt nhanh (điểm TB ${result.run.avgScore}/100 · lọc an toàn ${result.run.rejectedSafety} · bỏ trùng ${result.run.rejectedDuplicate}).`
      );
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
            ? "Could not approve because safety check failed."
            : "Mục này chưa đạt kiểm tra an toàn nên chưa duyệt được.")
      );
      return;
    }
    await reloadKnowledge();
    onKnowledgeChanged();
  };

  const handleApproveHighScore = async () => {
    if (highScoreIds.length === 0) return;
    setError(null);
    const count = await approveMultipleLearnedEntries(highScoreIds);
    setNotice(
      isEn
        ? `Approved ${count} high-scoring item(s) into the local AI.`
        : `Đã duyệt nhanh ${count} mục điểm cao vào kho AI cục bộ.`
    );
    await reloadKnowledge();
    onKnowledgeChanged();
  };

  const handleDiscard = async (id: string) => {
    await deleteLearnedEntry(id);
    if (editingId === id) setEditingId(null);
    await reloadKnowledge();
    onKnowledgeChanged();
  };

  const startEdit = (rec: LearnedKnowledgeRecord) => {
    setEditingId(rec.id);
    setEditQ(isEn ? rec.qEn : rec.qVi);
    setEditA(isEn ? rec.aEn : rec.aVi);
  };

  const saveEditAndApprove = async (rec: LearnedKnowledgeRecord, approveNow: boolean) => {
    setError(null);
    const nextQ = editQ.trim();
    const nextA = editA.trim();
    if (nextQ.length < 4 || nextA.length < 12) {
      setError(
        isEn
          ? "Please enter a clear question and answer."
          : "Bạn nhập câu hỏi và câu trả lời rõ hơn một chút nhé."
      );
      return;
    }
    const updated = isEn
      ? { ...rec, qEn: nextQ, aEn: nextA, titleEn: nextQ.slice(0, 90) }
      : { ...rec, qVi: nextQ, aVi: nextA, titleVi: nextQ.slice(0, 90) };
    const res = await saveLearnedEntry(updated, { approveImmediately: approveNow });
    if (!res.ok) {
      setError(
        res.reason ||
          (isEn
            ? "Edited content did not pass safety check."
            : "Nội dung chỉnh sửa chưa đạt kiểm tra an toàn hoặc chính tả.")
      );
      return;
    }
    setEditingId(null);
    await reloadKnowledge();
    onKnowledgeChanged();
  };

  const handleTeachSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const synonyms = teachSynonyms
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      const qViClean = teachQVi.trim();
      const aViClean = teachAVi.trim();
      const res = await saveLearnedEntry(
        {
          category: teachCategory,
          qVi: qViClean,
          qEn: teachQEn.trim() || qViClean,
          aVi: aViClean,
          aEn: teachAEn.trim() || aViClean,
          titleVi: qViClean.slice(0, 88),
          titleEn: (teachQEn.trim() || qViClean).slice(0, 88),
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
              ? "Blocked by agricultural safety or wording policy."
              : "Chưa lưu được do quy tắc an toàn hoặc chính tả khuyến nông.")
        );
        return;
      }
      setTeachQVi("");
      setTeachQEn("");
      setTeachAVi("");
      setTeachAEn("");
      setTeachSynonyms("");
      setNotice(
        isEn
          ? "Saved and indexed into the local AI."
          : "Đã lưu và nạp thẳng vào AI cục bộ trên máy."
      );
      await reloadKnowledge();
      onKnowledgeChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAddPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const existingHashes = new Set(visionImages.map((i) => i.contentHash));
      const summary = await importDatasetFromFiles({
        files: Array.from(fileList),
        defaultLabel: uploadLabel,
        valRatio: 0.2,
        existingHashes,
        language,
      });
      if (summary.records.length > 0) {
        await saveTrainingImagesBatch(summary.records);
      }
      await reloadVision();
      setNotice(
        isEn
          ? `Added ${summary.records.length} photo(s) as "${CLASS_LABEL_EN[uploadLabel]}"${summary.duplicatesSkipped > 0 ? ` · ${summary.duplicatesSkipped} duplicate(s) skipped` : ""}.`
          : `Đã thêm ${summary.records.length} ảnh nhãn "${CLASS_LABEL_VI[uploadLabel]}"${summary.duplicatesSkipped > 0 ? ` · bỏ qua ${summary.duplicatesSkipped} ảnh trùng` : ""}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not import those photos."
            : "Tôi chưa nạp được các ảnh này."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTrainVision = async () => {
    if (isTrainingVision) return;
    setError(null);
    setNotice(null);
    setVisionHistory([]);
    stopVisionRef.current = false;
    setIsTrainingVision(true);
    const nextRoundNum = (visionRounds[0]?.roundNumber ?? 0) + 1;
    try {
      const outcome = await trainLocalClassifier({
        images: visionImages,
        epochs,
        imgSize: 96,
        roundNumber: nextRoundNum,
        onStatus: setVisionStatus,
        onEpochEnd: (pt) => {
          setVisionHistory((prev) => [...prev, pt]);
          setVisionStatus(
            isEn
              ? `Epoch ${pt.epoch}/${epochs} · Train ${formatPercent(pt.acc)}${pt.valAcc !== undefined ? ` · Val ${formatPercent(pt.valAcc)}` : ""}`
              : `Vòng ${pt.epoch}/${epochs} · Học ${formatPercent(pt.acc)}${pt.valAcc !== undefined ? ` · Kiểm ${formatPercent(pt.valAcc)}` : ""}`
          );
        },
        shouldStop: () => stopVisionRef.current,
      });
      setSavedModelMeta(loadSavedModelMeta());
      const snapshot: TrainingRoundSnapshot = {
        id: `basic_round_${nextRoundNum}_${Date.now()}`,
        roundNumber: nextRoundNum,
        createdAt: new Date().toISOString(),
        imgSize: outcome.imgSize,
        epochs: outcome.epochsRun,
        valRatio: 0.2,
        threshold,
        trainCount: outcome.trainCount,
        valCount: outcome.valCount,
        finalTrainAcc: outcome.finalTrainAcc,
        finalValAcc: outcome.finalValAcc,
        finalTrainLoss: outcome.finalTrainLoss,
        finalValLoss: outcome.finalValLoss,
        history: outcome.history,
        confusion: computeConfusionAndMetrics([]),
        flaggedCount: 0,
        resolvedCount: 0,
        deltaVsPrevAcc: null,
      };
      await saveTrainingRound(snapshot);
      await reloadVision();
      setNotice(
        isEn
          ? `Round ${nextRoundNum} complete! Accuracy ${formatPercent(outcome.finalValAcc)}. Tap "Use model for leaf check" to apply it.`
          : `Đã xong vòng ${nextRoundNum}! Độ chính xác ${formatPercent(outcome.finalValAcc)}. Bạn có thể bấm "Bật mô hình vừa luyện" để dùng ngay.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not complete TF.js training."
            : "Chưa hoàn tất được lượt huấn luyện ảnh lá."
      );
    } finally {
      setIsTrainingVision(false);
      stopVisionRef.current = false;
    }
  };

  const handleActivateVisionModel = async () => {
    setError(null);
    setBusy(true);
    try {
      const tfjs = await import("@/src/lib/tfjsClassifier");
      const activated = await tfjs.tryActivateTrainedModel();
      if (!activated) {
        setError(
          isEn
            ? "No saved TF.js model found on this device yet."
            : "Chưa có mô hình ảnh lá đã luyện trên thiết bị này."
        );
        return;
      }
      onTrainedModelActivated?.(activated.sourceName);
      setNotice(
        isEn
          ? `Activated "${activated.sourceName}" in the main leaf scanner.`
          : `Đã bật mô hình "${activated.sourceName}" cho mục chụp soi lá chính.`
      );
    } finally {
      setBusy(false);
    }
  };

  const networkText = isEn ? networkState.labelEn : networkState.labelVi;
  const bridgeStatusText =
    bridgeState.status === "active"
      ? isEn
        ? "Google AI connected"
        : "Google AI đã kết nối"
      : bridgeState.status === "connecting"
        ? isEn
          ? "Connecting…"
          : "Đang kết nối…"
        : bridgeState.status === "failed"
          ? isEn
            ? "Google AI paused · Using local AI"
            : "Google AI tạm gián đoạn · Đang dùng cục bộ"
          : isEn
            ? "Local AI active"
            : "Đang dùng AI cục bộ";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F241E]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        isEn
          ? "AI Training Center"
          : "Trung tâm luyện AI"
      }
      onClick={onClose}
    >
      <div
        className="pb-safe flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-[#FBF8F1] text-[#1F241E] shadow-xl sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#DDD5C5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4DCCB] bg-white px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-serif text-lg font-semibold text-[#1F241E]">
              {isEn ? "AI Training Center" : "Trung tâm luyện AI"}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#525B50] tabular-nums">
              <span>{networkText}</span>
              <span aria-hidden="true">·</span>
              <span>{bridgeStatusText}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isEn
                  ? `${pendingEntries.length} pending review`
                  : `${pendingEntries.length} chờ duyệt`}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close training center" : "Đóng trung tâm luyện AI"}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Underline tab navigation */}
        <div
          role="tablist"
          aria-label={isEn ? "Training center sections" : "Các mục luyện AI"}
          className="flex shrink-0 items-center overflow-x-auto border-b border-[#E4DCCB] bg-white px-4 sm:px-5"
        >
          {(
            [
              {
                id: "selfplay" as const,
                label: isEn
                  ? `01. Self-Play (${pendingEntries.length})`
                  : `01. Tự luyện Q&A (${pendingEntries.length})`,
              },
              {
                id: "teach" as const,
                label: isEn
                  ? `02. Teach & Gaps (${approvedEntries.length})`
                  : `02. Dạy lại (${approvedEntries.length})`,
              },
              {
                id: "vision" as const,
                label: isEn
                  ? `03. Leaf TF.js (${totalActivePhotos})`
                  : `03. Ảnh lá TF.js (${totalActivePhotos})`,
              },
            ]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative mr-5 min-h-[44px] whitespace-nowrap shrink-0 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "text-[#24613A]"
                    : "text-[#525B50] hover:text-[#1F241E]"
                }`}
              >
                {item.label}
                {active ? (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#24613A]" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="nx-scroll-touch min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {notice ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#C6D8CB] bg-[#E7F1EA] px-3 py-2.5 text-xs leading-relaxed text-[#1B4B2C]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
              <span>{notice}</span>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#E2B9B2] bg-[#FBEAE7] px-3 py-2.5 text-xs leading-relaxed text-[#7A271C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A63A2B]" />
              <span>{error}</span>
            </div>
          ) : null}

          {tab === "selfplay" ? (
            <div className="space-y-4">
              {/* Auto Wi-Fi Bridge Control */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#DDD5C5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                    {autoBridgeEnabled && networkState.eligible ? (
                      <Wifi className="h-4 w-4 shrink-0 text-[#24613A]" />
                    ) : (
                      <WifiOff className="h-4 w-4 shrink-0 text-[#525B50]" />
                    )}
                    <span>
                      {isEn
                        ? "Auto-enable Google AI on Wi-Fi"
                        : "Tự bật Google AI khi có Wi-Fi"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#525B50]">
                    {isEn
                      ? "Automatically switches to Google AI on Wi-Fi/Ethernet and falls back to offline AI on cellular, Data Saver, or no signal."
                      : "Tự kết nối Google AI khi có Wi-Fi/mạng dây; khi dùng 4G/5G, Tiết kiệm dữ liệu hoặc mất sóng sẽ tự chuyển về AI cục bộ."}
                  </p>
                  {lastBackgroundNotice ? (
                    <p className="mt-1 text-xs font-medium text-[#24613A]">
                      {lastBackgroundNotice}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoBridgeEnabled}
                  onClick={() => onToggleAutoBridge(!autoBridgeEnabled)}
                  className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-4 text-xs font-semibold transition-colors ${
                    autoBridgeEnabled
                      ? "border-[#24613A] bg-[#24613A] text-white hover:bg-[#1B4B2C]"
                      : "border-[#DDD5C5] bg-[#FBF8F1] text-[#1F241E] hover:bg-[#F3EDE0]"
                  }`}
                >
                  {autoBridgeEnabled
                    ? isEn
                      ? "Auto: On"
                      : "Đang bật tự động"
                    : isEn
                      ? "Auto: Paused"
                      : "Đang tạm dừng"}
                </button>
              </div>

              {/* Manual quick self-play batch */}
              <div className="space-y-3 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#1F241E]">
                    {isEn
                      ? "Run a Google AI → Local Q&A round"
                      : "Luyện hỏi đáp Google AI cho AI cục bộ"}
                  </h3>
                  <span className="text-xs text-[#525B50] tabular-nums">
                    {devModeActive
                      ? isEn
                        ? "Dev tier · max 8"
                        : "Chế độ Dev · tối đa 8 cặp"
                      : isEn
                        ? "Basic tier · max 5"
                        : "Mức cơ bản · tối đa 5 cặp"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-[#525B50]">
                    <span>{isEn ? "Topic focus" : "Chủ đề ưu tiên"}</span>
                    <select
                      value={topicFilter}
                      onChange={(e) => setTopicFilter(e.target.value as KnowledgeCategory | "all")}
                      className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs font-medium text-[#1F241E]"
                    >
                      {TOPIC_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isEn ? t.en : t.vi}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs text-[#525B50]">
                    <span>{isEn ? "Batch size" : "Số cặp hỏi đáp"}</span>
                    <select
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value) as 3 | 5 | 8)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs font-medium text-[#1F241E] tabular-nums"
                    >
                      <option value={3}>
                        {isEn ? "3 pairs (quick)" : "3 cặp (nhanh)"}
                      </option>
                      <option value={5}>
                        {isEn ? "5 pairs (recommended)" : "5 cặp (khuyến nghị)"}
                      </option>
                      {devModeActive ? (
                        <option value={8}>
                          {isEn ? "8 pairs (Dev)" : "8 cặp (Dev Mode)"}
                        </option>
                      ) : null}
                    </select>
                  </label>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-[#525B50]">
                    {backgroundTraining
                      ? isEn
                        ? "Gentle Wi-Fi round running in background…"
                        : "Đang tự luyện nhẹ nền trên Wi-Fi…"
                      : isEn
                        ? STAGE_LABELS[stage].en
                        : STAGE_LABELS[stage].vi}
                  </span>
                  <button
                    type="button"
                    disabled={busy || backgroundTraining}
                    onClick={() => void handleRunSelfPlay()}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#24613A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B2C] disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span>{isEn ? "Train now" : "Luyện nhanh ngay"}</span>
                  </button>
                </div>

                {lastRun ? (
                  <p className="border-t border-[#E4DCCB] pt-2.5 text-xs text-[#525B50] tabular-nums">
                    {isEn
                      ? `Last round: ${lastRun.accepted}/${lastRun.requested} accepted · avg ${lastRun.avgScore}/100 · safety filtered ${lastRun.rejectedSafety}`
                      : `Lượt gần nhất: nhận ${lastRun.accepted}/${lastRun.requested} mục · điểm TB ${lastRun.avgScore}/100 · lọc an toàn ${lastRun.rejectedSafety}`}
                  </p>
                ) : null}
              </div>

              {/* Quick Approval Queue */}
              <div className="space-y-3 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1F241E]">
                      {isEn
                        ? `Quick approval queue (${pendingEntries.length})`
                        : `Hàng chờ duyệt nhanh (${pendingEntries.length})`}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#525B50]">
                      {isEn
                        ? "Every draft is safety-screened and scored first. Nothing enters the live local AI until you approve."
                        : "Mọi bản nháp đều được kiểm tra an toàn và chấm điểm trước. Chỉ nạp vào AI cục bộ khi bạn duyệt."}
                    </p>
                  </div>
                  {highScoreIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleApproveHighScore()}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#24613A] bg-[#E7F1EA] px-3 text-xs font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
                    >
                      <CheckCheck className="h-4 w-4" />
                      <span>
                        {isEn
                          ? `Approve ≥${AUTO_APPROVE_SCORE_THRESHOLD} (${highScoreIds.length})`
                          : `Duyệt nhanh ≥${AUTO_APPROVE_SCORE_THRESHOLD}đ (${highScoreIds.length})`}
                      </span>
                    </button>
                  ) : null}
                </div>

                {pendingEntries.length === 0 ? (
                  <p className="rounded-lg bg-[#FBF8F1] px-3 py-4 text-center text-xs text-[#525B50]">
                    {isEn
                      ? "Queue is empty. Run a quick round above or click Teach / Fix under any chat reply."
                      : "Chưa có mục nào chờ duyệt. Bạn chạy một lượt tự luyện ở trên hoặc bấm Sửa / Dạy lại trong khung chat nhé."}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DCCB]">
                    {pendingEntries.map((rec) => {
                      const isEditing = editingId === rec.id;
                      const score = rec.rubricScore?.total ?? 0;
                      const sourceLabel =
                        rec.source === "gemini_bridge"
                          ? "Google AI"
                          : isEn
                            ? "Chat feedback"
                            : "Từ chat";

                      return (
                        <div key={rec.id} className="space-y-2 py-3 first:pt-1 last:pb-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-[#525B50] tabular-nums">
                            <span className="font-semibold text-[#24613A]">
                              {score > 0 ? `${score}/100` : isEn ? "Screened" : "Đã kiểm an toàn"}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{sourceLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.category}</span>
                          </div>

                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={editQ}
                                onChange={(e) => setEditQ(e.target.value)}
                                className="min-h-[42px] w-full rounded-lg border border-[#CFC4AE] bg-[#FBF8F1] px-3 text-xs text-[#1F241E]"
                              />
                              <textarea
                                rows={3}
                                value={editA}
                                onChange={(e) => setEditA(e.target.value)}
                                className="w-full rounded-lg border border-[#CFC4AE] bg-[#FBF8F1] px-3 py-2 text-xs text-[#1F241E]"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void saveEditAndApprove(rec, true)}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#24613A] px-3 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{isEn ? "Save & approve" : "Lưu & duyệt"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex min-h-[40px] items-center rounded-lg border border-[#DDD5C5] bg-white px-3 text-xs font-medium text-[#525B50] hover:bg-[#F3EDE0]"
                                >
                                  {isEn ? "Cancel" : "Hủy"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="text-sm font-semibold text-[#1F241E]">
                                {isEn ? rec.qEn : rec.qVi}
                              </div>
                              <p className="text-xs leading-relaxed text-[#3D463C]">
                                {isEn ? rec.aEn : rec.aVi}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => void handleApproveOne(rec)}
                                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#24613A] px-3 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{isEn ? "Approve" : "Duyệt"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEdit(rec)}
                                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs font-medium text-[#1F241E] hover:bg-[#F3EDE0]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>{isEn ? "Edit" : "Sửa"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDiscard(rec.id)}
                                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#E2B9B2] bg-white px-3 text-xs font-medium text-[#A63A2B] hover:bg-[#FBEAE7]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>{isEn ? "Discard" : "Bỏ qua"}</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {tab === "teach" ? (
            <div className="space-y-4">
              {/* Direct teach form */}
              <form
                onSubmit={(e) => void handleTeachSubmit(e)}
                className="space-y-2.5 rounded-xl border border-[#DDD5C5] bg-white p-4"
              >
                <h3 className="text-sm font-semibold text-[#1F241E]">
                  {isEn ? "Teach a new Q&A directly" : "Dạy trực tiếp câu hỏi & câu trả lời"}
                </h3>
                <select
                  value={teachCategory}
                  onChange={(e) => setTeachCategory(e.target.value as KnowledgeCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs font-medium text-[#1F241E]"
                >
                  {TOPIC_OPTIONS.filter((t) => t.id !== "all").map((c) => (
                    <option key={c.id} value={c.id}>
                      {isEn ? c.en : c.vi}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={teachQVi}
                  onChange={(e) => setTeachQVi(e.target.value)}
                  placeholder={isEn ? "Question in Vietnamese (required)" : "Câu hỏi tiếng Việt (bắt buộc)"}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                />
                <input
                  type="text"
                  value={teachQEn}
                  onChange={(e) => setTeachQEn(e.target.value)}
                  placeholder={isEn ? "Question in English (optional)" : "Câu hỏi tiếng Anh (tùy chọn)"}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                />
                <textarea
                  rows={3}
                  required
                  value={teachAVi}
                  onChange={(e) => setTeachAVi(e.target.value)}
                  placeholder={
                    isEn
                      ? "Safe Vietnamese answer (no chemical doses, use tôi – bạn, khuyến nghị / khuyến nông)"
                      : "Câu trả lời an toàn (không kê liều thuốc, dùng tôi – bạn, khuyến nghị / khuyến nông)"
                  }
                  className="w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 py-2 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={teachAEn}
                  onChange={(e) => setTeachAEn(e.target.value)}
                  placeholder={isEn ? "English answer (optional)" : "Câu trả lời tiếng Anh (tùy chọn)"}
                  className="w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 py-2 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                />
                <input
                  type="text"
                  value={teachSynonyms}
                  onChange={(e) => setTeachSynonyms(e.target.value)}
                  placeholder={
                    isEn
                      ? "Synonyms separated by commas"
                      : "Từ đồng nghĩa, cách nhau bằng dấu phẩy"
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !teachQVi.trim() || !teachAVi.trim()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#24613A] px-4 text-xs font-semibold text-white hover:bg-[#1B4B2C] disabled:opacity-50"
                >
                  <BookPlus className="h-4 w-4" />
                  <span>{isEn ? "Screen & teach local AI" : "Kiểm an toàn & dạy AI ngay"}</span>
                </button>
              </form>

              {/* Gap questions */}
              <div className="space-y-2 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#1F241E]">
                  {isEn
                    ? `Unanswered chat questions (${gaps.length})`
                    : `Câu hỏi chưa khớp rõ từ chat (${gaps.length})`}
                </h3>
                {gaps.length === 0 ? (
                  <p className="text-xs text-[#525B50]">
                    {isEn
                      ? "Questions the local AI could not match deeply will appear here."
                      : "Các câu AI cục bộ chưa khớp sâu sẽ tự lưu ở đây để bạn dạy bổ sung hoặc để Google AI luyện giúp."}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DCCB]">
                    {gaps.slice(0, 8).map((g) => (
                      <div key={g.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="min-w-0 flex-1 truncate text-xs text-[#1F241E]">
                          {g.query}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTeachQVi(g.query)}
                          className="inline-flex min-h-[36px] shrink-0 items-center rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] px-2.5 text-xs font-medium text-[#24613A] hover:bg-[#E7F1EA]"
                        >
                          {isEn ? "Prefill" : "Dạy câu này"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Approved local entries */}
              <div className="space-y-2 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#1F241E]">
                  {isEn
                    ? `Active learned entries (${approvedEntries.length})`
                    : `Tri thức đang chạy trên máy (${approvedEntries.length})`}
                </h3>
                {approvedEntries.length === 0 ? (
                  <p className="text-xs text-[#525B50]">
                    {isEn
                      ? "No approved custom entries yet."
                      : "Chưa có mục tri thức tự học nào được duyệt."}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DCCB]">
                    {approvedEntries.slice(0, 20).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#1F241E]">
                            {isEn ? item.titleEn : item.titleVi}
                          </div>
                          <div className="mt-0.5 text-xs text-[#525B50] tabular-nums">
                            {item.source === "gemini_bridge"
                              ? "Google AI"
                              : isEn
                                ? "Direct"
                                : "Tự dạy"}{" "}
                            · +{item.helpfulVotes}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              void voteLearnedEntry(item.id, 1).then(async () => {
                                await reloadKnowledge();
                                onKnowledgeChanged();
                              });
                            }}
                            aria-label={isEn ? "Boost priority" : "Tăng ưu tiên"}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] text-[#24613A] hover:bg-[#E7F1EA]"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDiscard(item.id)}
                            aria-label={isEn ? "Delete entry" : "Xóa mục"}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2B9B2] bg-white text-[#A63A2B] hover:bg-[#FBEAE7]"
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
          ) : null}

          {tab === "vision" ? (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F241E]">
                    {isEn
                      ? "Train leaf classifier on this device (TF.js)"
                      : "Huấn luyện nhận diện ảnh lá trên máy (TF.js)"}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#525B50]">
                    {isEn
                      ? "All photos stay strictly in your browser storage. Add at least 3 valid photos (or save scans from chat) to train the compact CNN."
                      : "Mọi ảnh đều lưu riêng trên trình duyệt của bạn. Thêm ít nhất 3 ảnh (hoặc bấm lưu từ kết quả quét trong chat) để luyện mô hình ngay."}
                  </p>
                </div>

                {/* 3 class counters */}
                <div className="grid grid-cols-3 gap-2">
                  {ACTIVE_CLASSES.map((cls) => (
                    <div
                      key={cls}
                      className="rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] p-2.5 text-center"
                    >
                      <div className="truncate text-[11px] text-[#525B50]">
                        {isEn ? CLASS_LABEL_EN[cls] : CLASS_LABEL_VI[cls]}
                      </div>
                      <div className="mt-0.5 text-lg font-semibold text-[#1F241E] tabular-nums">
                        {classCounts[cls]}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add photos controls */}
                <input
                  ref={photoInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  aria-label={isEn ? "Select leaf photos for TF.js training" : "Chọn ảnh lá để huấn luyện TF.js"}
                  className="sr-only"
                  onChange={(e) => {
                    void handleAddPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={uploadLabel}
                    onChange={(e) => setUploadLabel(e.target.value as ActiveClassKey)}
                    className="min-h-[44px] flex-1 rounded-xl border border-[#DDD5C5] bg-[#FBF8F1] px-3 text-xs font-medium text-[#1F241E]"
                  >
                    {ACTIVE_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {isEn ? CLASS_LABEL_EN[cls] : CLASS_LABEL_VI[cls]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || isTrainingVision}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#24613A] bg-white px-4 text-xs font-semibold text-[#24613A] hover:bg-[#E7F1EA] disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{isEn ? "Add photos" : "Thêm ảnh mẫu"}</span>
                  </button>
                </div>
              </div>

              {/* Train & activate controls */}
              <div className="space-y-3 rounded-xl border border-[#DDD5C5] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-[#525B50]">
                    <span>{isEn ? "Epochs" : "Số vòng học"}</span>
                    <select
                      value={epochs}
                      onChange={(e) => setEpochs(Number(e.target.value) as 8 | 12 | 20)}
                      disabled={isTrainingVision}
                      className="min-h-[40px] rounded-lg border border-[#DDD5C5] bg-[#FBF8F1] px-2.5 text-xs font-semibold text-[#1F241E] tabular-nums"
                    >
                      <option value={8}>8</option>
                      <option value={12}>12</option>
                      <option value={20}>20</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {isTrainingVision ? (
                      <button
                        type="button"
                        onClick={() => {
                          stopVisionRef.current = true;
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#A63A2B] px-4 text-xs font-semibold text-white hover:bg-[#8A2E21]"
                      >
                        <Square className="h-3.5 w-3.5" />
                        <span>{isEn ? "Stop" : "Dừng"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={totalActivePhotos < 3 || busy}
                        onClick={() => void handleTrainVision()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#24613A] px-4 text-xs font-semibold text-white hover:bg-[#1B4B2C] disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isEn ? "Start training" : "Bắt đầu luyện"}</span>
                      </button>
                    )}
                    {savedModelMeta ? (
                      <button
                        type="button"
                        disabled={isTrainingVision || busy}
                        onClick={() => void handleActivateVisionModel()}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#24613A] bg-[#E7F1EA] px-3.5 text-xs font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {isEn ? "Use model" : "Bật mô hình vừa luyện"}
                        </span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {visionStatus ? (
                  <p className="text-xs text-[#24613A] tabular-nums">{visionStatus}</p>
                ) : null}

                {savedModelMeta ? (
                  <p className="text-xs text-[#525B50] tabular-nums">
                    {isEn
                      ? `Saved model: round ${savedModelMeta.roundNumber} · Train ${formatPercent(savedModelMeta.trainAcc)} · Val ${formatPercent(savedModelMeta.valAcc)}`
                      : `Mô hình trên máy: vòng ${savedModelMeta.roundNumber} · Học ${formatPercent(savedModelMeta.trainAcc)} · Kiểm ${formatPercent(savedModelMeta.valAcc)}`}
                  </p>
                ) : null}

                <MiniAccuracyChart history={visionHistory} isEn={isEn} />
              </div>
            </div>
          ) : null}

          {/* Quiet Dev Mode deep-review handoff */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4DCCB] pt-3 text-xs text-[#525B50]">
            <span>
              {devModeActive
                ? isEn
                  ? "Need confusion matrix, ZIP packs, or bulk sync?"
                  : "Cần ma trận nhầm lẫn, gói ZIP hoặc duyệt sâu?"
                : isEn
                  ? "Deep dataset audits, ZIP export, and bulk review remain in Dev Mode."
                  : "Kiểm định sâu, ma trận nhầm lẫn, xuất/nhập ZIP và STEM nằm trong Dev Mode."}
            </span>
            {devModeActive && (onOpenDevSelfPlayStudio || onOpenDevTrainingHub) ? (
              <div className="flex flex-wrap gap-2">
                {onOpenDevSelfPlayStudio ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDevSelfPlayStudio();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#C6D8CB] bg-[#E7F1EA] px-2.5 font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>{isEn ? "Dev Self-Play" : "Phòng Dev Q&A"}</span>
                  </button>
                ) : null}
                {onOpenDevTrainingHub ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDevTrainingHub();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#C6D8CB] bg-[#E7F1EA] px-2.5 font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>{isEn ? "Dev Image Hub" : "Kho ảnh Dev"}</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
