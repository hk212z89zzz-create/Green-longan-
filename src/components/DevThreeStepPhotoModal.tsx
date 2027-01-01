import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import {
  getNextThreeStepStt,
  saveThreeStepDatasetBatch,
  type ThreeStepBatchInputItem,
} from "@/src/lib/trainingDb";
import {
  STEM_VARIETY_TRACKS,
  suggestStemBucket,
  type StemBucketKey,
  type StemVarietyCode,
} from "@/src/shared/stem";
import {
  formatThreeStepFilename,
  mapThreeStepConditionToClass,
  parseThreeStepInput,
  type ThreeStepConditionCode,
  type ThreeStepPartCode,
} from "@/src/shared/threeStepParser";

export interface DevThreeStepPhotoItem {
  imageDataUrl: string;
  originalFileName: string;
  sizeBytes?: number;
}

export interface DevThreeStepCompleteSummary {
  varietyCode: StemVarietyCode;
  conditionCode: ThreeStepConditionCode;
  partCode: ThreeStepPartCode;
  leafAge: "la_non" | "la_banh_te" | "khong_ap_dung" | "khong_ro";
  savedCount: number;
  duplicateUpdated: number;
  totalTrainingCount: number;
  startStt: number;
  endStt: number;
  firstFileName: string;
  lastFileName: string;
  canonicalPrefix: string;
  stemBucket: StemBucketKey | null;
  updateStemTracker: boolean;
}

interface DevThreeStepPhotoModalProps {
  open: boolean;
  language: AppLanguage;
  items: DevThreeStepPhotoItem[];
  origin: "chat" | "devtools";
  onCompleted: (summary: DevThreeStepCompleteSummary) => void;
  onSkipToQuickScan?: () => void;
  onClose: () => void;
}

const CONDITION_OPTIONS: ReadonlyArray<{
  code: ThreeStepConditionCode;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  classTag: string;
}> = [
  {
    code: "K",
    labelVi: "Khỏe mạnh",
    labelEn: "Healthy",
    descVi: "Phiến lá xanh đều, không xoăn chụm hay biến dạng chồi.",
    descEn: "Even green blade, no curling clusters or deformed shoots.",
    classTag: "healthy",
  },
  {
    code: "CR",
    labelVi: "Bệnh chổi rồng",
    labelEn: "Witches' broom",
    descVi: "Lá non xoăn nhỏ, tụ chùm dày hoặc đầu chồi biến dạng.",
    descEn: "Small curled young leaves, dense clusters, or distorted tips.",
    classTag: "choi_rong",
  },
  {
    code: "LOAI",
    labelVi: "Không phải lá nhãn",
    labelEn: "Not a longan leaf",
    descVi: "Ảnh mờ, quả, bàn tay, vật dụng hoặc loài cây khác.",
    descEn: "Blurry frame, fruit, hands, objects, or other plant species.",
    classTag: "khong_phai_la_nhan",
  },
];

const PART_OPTIONS: ReadonlyArray<{
  code: ThreeStepPartCode;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}> = [
  {
    code: "LA",
    labelVi: "Lá",
    labelEn: "Leaf",
    descVi: "Dùng trực tiếp để huấn luyện mô hình phân loại lá.",
    descEn: "Used directly to train the leaf classifier.",
  },
  {
    code: "CH",
    labelVi: "Chồi / ngọn",
    labelEn: "Shoot / tip",
    descVi: "Đọt non, chồi đỉnh hoặc cụm chồi ở đầu cành.",
    descEn: "Young flush, apical tip, or clustered shoot growth.",
  },
  {
    code: "HO",
    labelVi: "Chùm hoa",
    labelEn: "Flower cluster",
    descVi: "Cành hoa hoặc chùm nụ trên tán nhãn.",
    descEn: "Panicle or flowering cluster in the canopy.",
  },
  {
    code: "TO",
    labelVi: "Toàn cây",
    labelEn: "Whole tree",
    descVi: "Góc rộng nhìn cả tán cây và mức độ phân bố.",
    descEn: "Wide shot showing the full canopy and distribution.",
  },
];

function formatKb(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DevThreeStepPhotoModal({
  open,
  language,
  items,
  origin,
  onCompleted,
  onSkipToQuickScan,
  onClose,
}: DevThreeStepPhotoModalProps) {
  const isEn = language === "en";

  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [varietyCode, setVarietyCode] = useState<StemVarietyCode>("T1");
  const [conditionCode, setConditionCode] =
    useState<ThreeStepConditionCode>("K");
  const [partCode, setPartCode] = useState<ThreeStepPartCode>("LA");
  const [leafAge, setLeafAge] = useState<
    "la_non" | "la_banh_te" | "khong_ap_dung" | "khong_ro"
  >("la_non");
  const [note, setNote] = useState("");
  const [updateStemTracker, setUpdateStemTracker] = useState(true);

  // Explicit 3-save progress committed into the same single record ID.
  const [draftId, setDraftId] = useState("");
  const [stepSaved, setStepSaved] = useState<{
    1: boolean;
    2: boolean;
    3: boolean;
  }>({ 1: false, 2: false, 3: false });
  const [autoDetectedHint, setAutoDetectedHint] = useState<string | null>(null);
  const [nextStt, setNextStt] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const firstItem = items[0] ?? null;

  // Initialize fresh draft and smartly pre-fill from filename when opened.
  useEffect(() => {
    if (!open || items.length === 0) return;
    const first = items[0];
    setDraftId(`ts_${Date.now().toString(36).slice(-5)}`);
    setActiveStep(1);
    setStepSaved({ 1: false, 2: false, 3: false });
    setSaveError(null);
    setSaving(false);
    setNote("");
    setUpdateStemTracker(true);

    const parsed = first ? parseThreeStepInput(first.originalFileName) : null;
    if (parsed && parsed.resolvedCount > 0) {
      if (parsed.variety.stemCode) setVarietyCode(parsed.variety.stemCode);
      if (
        parsed.condition.code === "K" ||
        parsed.condition.code === "CR" ||
        parsed.condition.code === "LOAI"
      ) {
        setConditionCode(parsed.condition.code);
      }
      if (parsed.position.code) setPartCode(parsed.position.code);
      if (parsed.canonicalCode) {
        setAutoDetectedHint(
          isEn
            ? `Suggested from filename: ${parsed.canonicalCode}. Confirm each step to save as one record.`
            : `Đã gợi ý từ tên tệp: ${parsed.canonicalCode}. Bạn kiểm tra và bấm lưu từng bước nhé.`
        );
      } else {
        setAutoDetectedHint(null);
      }
    } else {
      setVarietyCode("T1");
      setConditionCode("K");
      setPartCode("LA");
      setAutoDetectedHint(null);
    }
    setLeafAge("la_non");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, firstItem?.originalFileName, items.length]);

  // Keep live next sequential STT synced when variety or condition changes.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getNextThreeStepStt(varietyCode, conditionCode).then((stt) => {
      if (!cancelled) setNextStt(stt);
    });
    return () => {
      cancelled = true;
    };
  }, [open, varietyCode, conditionCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  const draftCodePreview = useMemo(() => {
    const s1 = stepSaved[1] || activeStep >= 1 ? varietyCode : "?";
    const s2 = stepSaved[2] || activeStep >= 2 ? conditionCode : "?";
    const s3 = stepSaved[3] || activeStep >= 3 ? partCode : "?";
    return `${s1}_${s2}_${s3}`;
  }, [stepSaved, activeStep, varietyCode, conditionCode, partCode]);

  const previewFirstName = useMemo(
    () =>
      formatThreeStepFilename({
        varietyCode,
        conditionCode,
        partCode,
        stt: nextStt,
        originalFileName: firstItem?.originalFileName,
      }),
    [varietyCode, conditionCode, partCode, nextStt, firstItem?.originalFileName]
  );

  const previewLastName = useMemo(
    () =>
      formatThreeStepFilename({
        varietyCode,
        conditionCode,
        partCode,
        stt: nextStt + Math.max(0, items.length - 1),
        originalFileName: items[items.length - 1]?.originalFileName,
      }),
    [varietyCode, conditionCode, partCode, nextStt, items]
  );

  const mappedClass = mapThreeStepConditionToClass(conditionCode);
  const selectedVarietyMeta =
    STEM_VARIETY_TRACKS.find((v) => v.code === varietyCode) ??
    STEM_VARIETY_TRACKS[0]!;
  const suggestedBucket =
    conditionCode === "K" || conditionCode === "CR"
      ? suggestStemBucket(
          conditionCode,
          partCode,
          partCode === "LA" ? leafAge : "khong_ap_dung"
        )
      : null;

  if (!open || items.length === 0) return null;

  const handleSaveStep1 = () => {
    setStepSaved((prev) => ({ ...prev, 1: true }));
    setActiveStep(2);
  };

  const handleSaveStep2 = () => {
    setStepSaved((prev) => ({ ...prev, 1: true, 2: true }));
    setActiveStep(3);
  };

  const handleCompleteStep3 = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const effectiveLeafAge =
        partCode === "LA" ? leafAge : ("khong_ap_dung" as const);
      const batchInputs: ThreeStepBatchInputItem[] = items.map((it, idx) => ({
        id: items.length === 1 && draftId ? draftId : undefined,
        imageDataUrl: it.imageDataUrl,
        originalFileName: it.originalFileName,
        sizeBytes: it.sizeBytes,
      }));
      const saved = await saveThreeStepDatasetBatch({
        items: batchInputs,
        varietyCode,
        conditionCode,
        partCode,
        leafAge: effectiveLeafAge,
        note,
      });
      setStepSaved({ 1: true, 2: true, 3: true });
      const firstSavedName = saved.records[0]?.fileName ?? previewFirstName;
      const lastSavedName =
        saved.records[saved.records.length - 1]?.fileName ?? previewLastName;
      onCompleted({
        varietyCode,
        conditionCode,
        partCode,
        leafAge: effectiveLeafAge,
        savedCount: saved.records.length,
        duplicateUpdated: saved.duplicateUpdated,
        totalTrainingCount: saved.totalCount,
        startStt: saved.startStt,
        endStt: saved.endStt,
        firstFileName: firstSavedName,
        lastFileName: lastSavedName,
        canonicalPrefix: saved.canonicalPrefix,
        stemBucket: suggestedBucket,
        updateStemTracker:
          updateStemTracker &&
          (conditionCode === "K" || conditionCode === "CR") &&
          Boolean(suggestedBucket),
      });
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not save the 3-step record locally."
            : "Chưa lưu được bản ghi 3 bước vào bộ nhớ máy."
      );
      setSaving(false);
    }
  };

  const completedCount =
    (stepSaved[1] ? 1 : 0) + (stepSaved[2] ? 1 : 0) + (stepSaved[3] ? 1 : 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isEn ? "3-step photo setup (Dev)" : "Thiết lập ảnh theo 3 bước (Dev)"
      }
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#1F241E]/50 p-0 sm:items-center sm:p-4"
    >
      <div className="pb-safe flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#DCE2DB] bg-[#F5F7F5] shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE2DB] bg-white px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-semibold leading-tight text-[#1F241E] sm:text-xl">
              {isEn
                ? "3-step photo setup"
                : "Thiết lập ảnh theo 3 bước"}
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-[#525B50]">
              {isEn
                ? `${items.length} photo${items.length > 1 ? "s" : ""} · Saved across 3 steps as one record`
                : `${items.length} ảnh · Lưu qua 3 bước thành 1 dữ liệu chuẩn`}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={isEn ? "Close" : "Đóng"}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DCE2DB] bg-[#F5F7F5] text-[#1F241E] transition hover:bg-[#E7F1EA] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Preview strip */}
          <div className="flex items-center gap-3 rounded-xl border border-[#DCE2DB] bg-white p-3">
            <div className="flex shrink-0 items-center gap-1.5">
              {items.slice(0, items.length > 1 ? 3 : 1).map((it, idx) => (
                <div
                  key={`${it.originalFileName}_${idx}`}
                  className={`overflow-hidden rounded-lg bg-[#E7F1EA] ${
                    items.length === 1 ? "h-16 w-20" : "h-12 w-12"
                  }`}
                >
                  <img
                    src={it.imageDataUrl}
                    alt={it.originalFileName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
              {items.length > 3 ? (
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#F0F2F0] text-xs font-semibold tabular-nums text-[#525B50]">
                  +{items.length - 3}
                </div>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[#1F241E] sm:text-sm">
                {items.length === 1
                  ? firstItem?.originalFileName
                  : isEn
                    ? `${items.length} selected photos`
                    : `${items.length} ảnh đã chọn`}
              </div>
              <div className="mt-0.5 text-xs tabular-nums text-[#525B50]">
                {items.length === 1 && firstItem?.sizeBytes
                  ? `${formatKb(firstItem.sizeBytes)} · `
                  : ""}
                <span className="font-mono font-medium text-[#24613A]">
                  {draftCodePreview}
                </span>
                {" · "}
                {isEn
                  ? `${completedCount}/3 steps saved`
                  : `Đã ghi ${completedCount}/3 bước`}
              </div>
              {autoDetectedHint ? (
                <p className="mt-1 text-[11px] leading-snug text-[#24613A]">
                  {autoDetectedHint}
                </p>
              ) : null}
            </div>
          </div>

          {/* 3-Step horizontal segmented rail (clickable interactive controls) */}
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#E9EDE9] p-1"
            role="tablist"
            aria-label={isEn ? "3-step setup" : "Tiến trình 3 bước"}
          >
            {(
              [
                {
                  num: 1 as const,
                  titleVi: "1. Giống",
                  titleEn: "1. Variety",
                  val: stepSaved[1] ? varietyCode : "—",
                },
                {
                  num: 2 as const,
                  titleVi: "2. Tình trạng",
                  titleEn: "2. Status",
                  val: stepSaved[2] ? conditionCode : "—",
                },
                {
                  num: 3 as const,
                  titleVi: "3. Vị trí",
                  titleEn: "3. Position",
                  val: stepSaved[3] ? partCode : "—",
                },
              ]
            ).map((s) => {
              const active = activeStep === s.num;
              const done = stepSaved[s.num];
              return (
                <button
                  key={s.num}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveStep(s.num)}
                  className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-center transition ${
                    active
                      ? "bg-white text-[#1F241E] shadow-xs"
                      : "text-[#525B50] hover:text-[#1F241E]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold sm:text-xs">
                    {done ? (
                      <Check className="h-3 w-3 shrink-0 text-[#24613A]" />
                    ) : null}
                    <span>{isEn ? s.titleEn : s.titleVi}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#24613A]">
                    {s.val}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Step Body — Single focused surface */}
          <div className="rounded-xl border border-[#DCE2DB] bg-white p-4">
            {activeStep === 1 ? (
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F241E] sm:text-base">
                    {isEn
                      ? "Step 1: Choose longan variety"
                      : "Bước 1: Chọn giống nhãn"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#525B50]">
                    {isEn
                      ? "Stored into the first segment of the canonical code."
                      : "Thông tin này được ghi vào phần đầu của mã dữ liệu."}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {STEM_VARIETY_TRACKS.map((track) => {
                    const selected = varietyCode === track.code;
                    return (
                      <button
                        key={track.code}
                        type="button"
                        onClick={() => {
                          setVarietyCode(track.code);
                          setStepSaved((prev) => ({ ...prev, 1: false }));
                        }}
                        className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition ${
                          selected
                            ? "border-[#24613A] bg-[#E7F1EA]/70 text-[#1B4B2C]"
                            : "border-[#DCE2DB] bg-[#F5F7F5]/60 text-[#1F241E] hover:border-[#B6C7B9]"
                        }`}
                      >
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {track.code}
                        </span>
                        <span className="mt-0.5 truncate text-xs text-[#525B50]">
                          {track.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : activeStep === 2 ? (
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F241E] sm:text-base">
                    {isEn
                      ? "Step 2: Choose condition"
                      : "Bước 2: Chọn tình trạng"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#525B50]">
                    {isEn
                      ? `Attaching condition to ${varietyCode} (${selectedVarietyMeta.name}).`
                      : `Gắn tình trạng vào giống ${varietyCode} (${selectedVarietyMeta.name}) trong cùng bản ghi.`}
                  </p>
                </div>

                <div className="space-y-2">
                  {CONDITION_OPTIONS.map((opt) => {
                    const selected = conditionCode === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          setConditionCode(opt.code);
                          setStepSaved((prev) => ({ ...prev, 2: false }));
                        }}
                        className={`flex min-h-[56px] w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                          selected
                            ? "border-[#24613A] bg-[#E7F1EA]/70 text-[#1B4B2C]"
                            : "border-[#DCE2DB] bg-[#F5F7F5]/60 text-[#1F241E] hover:border-[#B6C7B9]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">
                            <span className="font-mono">{opt.code}</span>
                            {" · "}
                            {isEn ? opt.labelEn : opt.labelVi}
                          </div>
                          <div className="mt-0.5 text-xs text-[#525B50]">
                            {isEn ? opt.descEn : opt.descVi}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[#525B50]">
                          {opt.classTag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-[#1F241E] sm:text-base">
                    {isEn
                      ? "Step 3: Position on the tree"
                      : "Bước 3: Vị trí trên cây"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#525B50]">
                    {isEn
                      ? "Completes the 3-step combination and merges into one saved record."
                      : "Hoàn tất đủ 3 bước và gộp thành một dữ liệu hoàn chỉnh trên máy."}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PART_OPTIONS.map((opt) => {
                    const selected = partCode === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          setPartCode(opt.code);
                          setStepSaved((prev) => ({ ...prev, 3: false }));
                        }}
                        className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition ${
                          selected
                            ? "border-[#24613A] bg-[#E7F1EA]/70 text-[#1B4B2C]"
                            : "border-[#DCE2DB] bg-[#F5F7F5]/60 text-[#1F241E] hover:border-[#B6C7B9]"
                        }`}
                      >
                        <div className="text-sm font-semibold">
                          <span className="font-mono">{opt.code}</span>
                          {" · "}
                          {isEn ? opt.labelEn : opt.labelVi}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#525B50]">
                          {isEn ? opt.descEn : opt.descVi}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {partCode === "LA" &&
                (conditionCode === "K" || conditionCode === "CR") ? (
                  <div className="space-y-1.5 border-t border-[#F0F2F0] pt-3">
                    <div className="text-xs font-semibold text-[#525B50]">
                      {isEn
                        ? "Leaf stage (optional, for STEM tracker)"
                        : "Tuổi lá (tùy chọn, dùng cho bảng tiến độ STEM)"}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#F0F2F0] p-1">
                      {(
                        [
                          { id: "la_non" as const, vi: "Lá non", en: "Young" },
                          {
                            id: "la_banh_te" as const,
                            vi: "Bánh tẻ",
                            en: "Mature",
                          },
                          {
                            id: "khong_ro" as const,
                            vi: "Không rõ",
                            en: "Unspecified",
                          },
                        ]
                      ).map((age) => (
                        <button
                          key={age.id}
                          type="button"
                          onClick={() => setLeafAge(age.id)}
                          className={`min-h-[38px] whitespace-nowrap rounded-md px-2 text-xs font-semibold transition ${
                            leafAge === age.id
                              ? "bg-white text-[#1B4B2C] shadow-xs"
                              : "text-[#525B50] hover:text-[#1F241E]"
                          }`}
                        >
                          {isEn ? age.en : age.vi}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <label className="block space-y-1 text-xs font-semibold text-[#525B50]">
                  <span>
                    {isEn
                      ? "Short note (optional, no personal info)"
                      : "Ghi chú ngắn (tùy chọn, không ghi thông tin cá nhân)"}
                  </span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={180}
                    placeholder={
                      isEn
                        ? "e.g., shaded lower branch, natural morning light"
                        : "VD: cành dưới râm mát, chụp sáng tự nhiên"
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#CFD6CE] bg-[#F5F7F5] px-3 text-sm font-normal text-[#1F241E] focus:border-[#24613A] focus:bg-white focus:outline-none"
                  />
                </label>

                {suggestedBucket ? (
                  <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs text-[#525B50]">
                    <input
                      type="checkbox"
                      checked={updateStemTracker}
                      onChange={(e) => setUpdateStemTracker(e.target.checked)}
                      className="h-4 w-4 accent-[#24613A]"
                    />
                    <span>
                      {isEn
                        ? `Add +${items.length} to STEM progress counter`
                        : `Cộng +${items.length} vào bảng tiến độ STEM`}
                    </span>
                  </label>
                ) : null}

                {/* Merged record preview */}
                <div className="border-t border-[#DCE2DB] pt-3 text-xs leading-relaxed text-[#525B50]">
                  <div className="font-semibold text-[#1F241E]">
                    {isEn ? "Merged record summary" : "Tóm tắt dữ liệu sẽ lưu"}
                  </div>
                  <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#24613A]">
                    <div>
                      {varietyCode}_{conditionCode}_{partCode} · class:{" "}
                      {mappedClass}
                    </div>
                    <div className="text-[#1F241E]">
                      {items.length === 1
                        ? previewFirstName
                        : `${previewFirstName} → ${previewLastName}`}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {saveError ? (
            <div className="rounded-xl border border-[#E2B9B2] bg-[#FBEAE7] px-3.5 py-2.5 text-xs text-[#7A271C]">
              {saveError}
            </div>
          ) : null}

          {/* Quiet inline trail of the 3 step commits */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] tabular-nums text-[#525B50]">
            <span>
              {isEn ? "Draft" : "Bản ghi"}:{" "}
              <strong className="font-mono text-[#1F241E]">
                {draftId || "—"}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className={stepSaved[1] ? "font-medium text-[#24613A]" : ""}>
              {isEn ? "Step 1" : "Bước 1"}{" "}
              {stepSaved[1] ? `✓ ${varietyCode}` : "…"}
            </span>
            <span aria-hidden="true">·</span>
            <span className={stepSaved[2] ? "font-medium text-[#24613A]" : ""}>
              {isEn ? "Step 2" : "Bước 2"}{" "}
              {stepSaved[2] ? `✓ ${conditionCode}` : "…"}
            </span>
            <span aria-hidden="true">·</span>
            <span className={stepSaved[3] ? "font-medium text-[#24613A]" : ""}>
              {isEn ? "Step 3" : "Bước 3"} {stepSaved[3] ? `✓ ${partCode}` : "…"}
            </span>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-col gap-2 border-t border-[#DCE2DB] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            {activeStep > 1 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  setActiveStep((prev) => (prev === 3 ? 2 : 1))
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CFD6CE] bg-[#F5F7F5] px-4 text-sm font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA] disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>{isEn ? "Back" : "Quay lại"}</span>
              </button>
            ) : origin === "chat" && onSkipToQuickScan ? (
              <button
                type="button"
                disabled={saving}
                onClick={onSkipToQuickScan}
                className="min-h-[44px] whitespace-nowrap rounded-xl px-2 text-xs font-semibold text-[#525B50] underline-offset-4 hover:text-[#1F241E] hover:underline disabled:opacity-50"
              >
                {isEn
                  ? "Skip setup, quick check"
                  : "Bỏ qua, chỉ kiểm tra nhanh"}
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="min-h-[44px] whitespace-nowrap rounded-xl border border-[#CFD6CE] bg-[#F5F7F5] px-4 text-sm font-semibold text-[#525B50] transition hover:bg-[#E7F1EA] disabled:opacity-50"
              >
                {isEn ? "Cancel" : "Hủy"}
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            {activeStep === 1 ? (
              <button
                type="button"
                onClick={handleSaveStep1}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#24613A] px-5 text-sm font-semibold text-white transition hover:bg-[#1B4B2C] sm:w-auto"
              >
                <span>
                  {isEn ? "Save step 1 & next" : "Lưu bước 1 & tiếp tục"}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            ) : activeStep === 2 ? (
              <button
                type="button"
                onClick={handleSaveStep2}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#24613A] px-5 text-sm font-semibold text-white transition hover:bg-[#1B4B2C] sm:w-auto"
              >
                <span>
                  {isEn ? "Save step 2 & next" : "Lưu bước 2 & tiếp tục"}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCompleteStep3()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#24613A] px-5 text-sm font-semibold text-white transition hover:bg-[#1B4B2C] disabled:opacity-60 sm:w-auto"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span>{isEn ? "Saving…" : "Đang lưu…"}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {items.length === 1
                        ? isEn
                          ? "Save as 1 record"
                          : "Hoàn tất & lưu 1 dữ liệu"
                        : isEn
                          ? `Save ${items.length} records`
                          : `Hoàn tất & lưu ${items.length} dữ liệu`}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}