import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CloudOff,
  Flag,
  Loader2,
  Send,
  Star,
  X,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import { submitUserReport } from "@/src/lib/userReports";
import {
  MAX_REPORT_CONTEXT_LEN,
  MAX_REPORT_MESSAGE_LEN,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
  type LocalUserReportRecord,
  type ReportCategory,
} from "@/src/shared/userReports";

interface ReportRatingModalProps {
  open: boolean;
  language: AppLanguage;
  contextSummary?: string;
  onReportsChanged?: () => void;
  onClose: () => void;
}

const STAR_LABELS_VI = [
  "",
  "Rất chưa hài lòng",
  "Chưa hài lòng",
  "Bình thường",
  "Hài lòng",
  "Rất hài lòng",
];

const STAR_LABELS_EN = [
  "",
  "Very unsatisfied",
  "Unsatisfied",
  "Okay",
  "Satisfied",
  "Very satisfied",
];

export function ReportRatingModal({
  open,
  language,
  contextSummary,
  onReportsChanged,
  onClose,
}: ReportRatingModalProps) {
  const isEn = language === "en";

  const [category, setCategory] = useState<ReportCategory>("bug");
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [includeContext, setIncludeContext] = useState<boolean>(
    Boolean(contextSummary)
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<LocalUserReportRecord | null>(null);

  useEffect(() => {
    if (!open) return;
    setIncludeContext(Boolean(contextSummary));
    setErrorMsg(null);
    setSubmitted(null);
    setMessage("");
  }, [open, contextSummary]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const activeStar = hoverRating || rating;
  const starText = isEn
    ? STAR_LABELS_EN[activeStar] || ""
    : STAR_LABELS_VI[activeStar] || "";
  const sanitizedContextPreview = contextSummary
    ? contextSummary.slice(0, MAX_REPORT_CONTEXT_LEN)
    : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await submitUserReport({
        category,
        rating,
        message,
        language,
        includeContext: Boolean(includeContext && sanitizedContextPreview),
        contextSummary: sanitizedContextPreview || undefined,
      });
      if (!res.ok || !res.record) {
        setErrorMsg(
          res.error ||
            (isEn
              ? "Could not send feedback. Please try again."
              : "Chưa gửi được phản hồi. Bạn thử lại nhé.")
        );
        return;
      }
      setSubmitted(res.record);
      onReportsChanged?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleStarKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    value: number
  ) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      setRating(Math.min(5, value + 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      setRating(Math.max(1, value - 1));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Report issue & feedback" : "Báo lỗi & góp ý"}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F241E]/45 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="pb-safe flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#DCE2DB] bg-[#F5F7F5] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#DCE2DB] bg-white px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E7F1EA] text-[#24613A]">
              <Flag className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-serif text-base font-semibold text-[#1F241E]">
                {isEn ? "Report & feedback" : "Báo lỗi & góp ý"}
              </h2>
              <p className="truncate text-[11px] text-[#525B50]">
                {isEn
                  ? "Anonymous · no sign-in needed"
                  : "Ẩn danh · không cần đăng nhập"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Đóng"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#525B50] transition hover:bg-[#E7F1EA] hover:text-[#1F241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {submitted ? (
            <div className="space-y-4 py-4 text-center">
              <div
                className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                  submitted.syncStatus === "synced"
                    ? "bg-[#E7F1EA] text-[#24613A]"
                    : "bg-[#FBF4E7] text-[#5F4112]"
                }`}
              >
                {submitted.syncStatus === "synced" ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : (
                  <CloudOff className="h-6 w-6" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-semibold text-[#1F241E]">
                  {submitted.syncStatus === "synced"
                    ? isEn
                      ? "Thanks for your feedback!"
                      : "Cảm ơn bạn đã góp ý!"
                    : isEn
                      ? "Saved on this device"
                      : "Đã lưu trên máy bạn"}
                </h3>
                <p className="mx-auto max-w-xs text-xs leading-relaxed text-[#525B50]">
                  {submitted.syncStatus === "synced"
                    ? isEn
                      ? `We received your ${submitted.rating}/5 rating anonymously.`
                      : `Phản hồi ${submitted.rating}/5 sao đã được gửi ẩn danh.`
                    : isEn
                      ? "No connection right now, so your feedback was saved locally."
                      : "Hiện chưa gửi được lên máy chủ nên phản hồi đã được lưu tạm trên máy."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#24613A] px-4 text-sm font-semibold text-white transition hover:bg-[#1B4B2C]"
              >
                {isEn ? "Done" : "Đóng"}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Star Rating */}
              <div className="rounded-2xl border border-[#DCE2DB] bg-white p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <label className="text-xs font-semibold text-[#1F241E]">
                    {isEn ? "Rating" : "Đánh giá"}
                  </label>
                  <span className="text-xs font-medium text-[#24613A] tabular-nums">
                    {activeStar}/5 · {starText}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label={isEn ? "Star rating" : "Đánh giá sao"}
                  className="flex items-center justify-between gap-1.5"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((value) => {
                    const filled = value <= activeStar;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={rating === value}
                        aria-label={isEn ? `${value} stars` : `${value} sao`}
                        onMouseEnter={() => setHoverRating(value)}
                        onClick={() => setRating(value)}
                        onKeyDown={(e) => handleStarKeyDown(e, value)}
                        className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border transition ${
                          filled
                            ? "border-[#C6D8CB] bg-[#E7F1EA] text-[#24613A]"
                            : "border-[#E3E7E2] bg-[#F5F7F5] text-[#8E988C] hover:border-[#C6D8CB]"
                        }`}
                      >
                        <Star
                          className={`h-5 w-5 ${
                            filled ? "fill-[#24613A] text-[#24613A]" : ""
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category */}
              <div className="rounded-2xl border border-[#DCE2DB] bg-white p-3.5">
                <div className="mb-2 text-xs font-semibold text-[#1F241E]">
                  {isEn ? "Topic" : "Nội dung"}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {REPORT_CATEGORIES.map((cat) => {
                    const selected = category === cat;
                    const label = REPORT_CATEGORY_LABELS[cat][isEn ? "en" : "vi"];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`flex min-h-[40px] items-center rounded-xl border px-3 text-left text-xs font-semibold transition ${
                          selected
                            ? "border-[#24613A] bg-[#24613A] text-white"
                            : "border-[#DCE2DB] bg-[#F5F7F5] text-[#1F241E] hover:border-[#24613A]/40 hover:bg-[#E7F1EA]"
                        }`}
                      >
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Message */}
              <div className="rounded-2xl border border-[#DCE2DB] bg-white p-3.5">
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="nx-report-message"
                    className="text-xs font-semibold text-[#1F241E]"
                  >
                    {isEn ? "Details (optional)" : "Mô tả ngắn (không bắt buộc)"}
                  </label>
                  <span className="text-[11px] text-[#525B50] tabular-nums">
                    {message.length}/{MAX_REPORT_MESSAGE_LEN}
                  </span>
                </div>
                <textarea
                  id="nx-report-message"
                  value={message}
                  maxLength={MAX_REPORT_MESSAGE_LEN}
                  rows={3}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    isEn
                      ? "Tell us what happened..."
                      : "Ví dụ: Nút nào bị lỗi hoặc câu trả lời chưa đúng..."
                  }
                  className="w-full resize-none rounded-xl border border-[#DCE2DB] bg-[#F5F7F5] px-3 py-2 text-sm leading-relaxed text-[#1F241E] placeholder:text-[#768074] focus:border-[#24613A] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Optional technical summary */}
              {sanitizedContextPreview ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE2DB] bg-white px-3 py-2.5 text-xs text-[#525B50]">
                  <input
                    type="checkbox"
                    checked={includeContext}
                    onChange={(e) => setIncludeContext(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#24613A]"
                  />
                  <span className="truncate">
                    {isEn
                      ? "Include technical info (language & last scan)"
                      : "Đính kèm thông tin kỹ thuật (ngôn ngữ & lần quét gần nhất)"}
                  </span>
                </label>
              ) : null}

              {errorMsg ? (
                <p
                  role="alert"
                  className="rounded-xl bg-[#FBEAE7] px-3 py-2 text-xs font-medium text-[#7A271C]"
                >
                  {errorMsg}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#24613A] px-4 text-sm font-semibold text-white transition hover:bg-[#1B4B2C] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? isEn
                      ? "Sending..."
                      : "Đang gửi..."
                    : isEn
                      ? "Send feedback"
                      : "Gửi phản hồi"}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}