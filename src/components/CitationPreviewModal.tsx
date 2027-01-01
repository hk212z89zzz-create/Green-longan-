import { useEffect } from "react";
import { BookOpen, CloudSun, ExternalLink, Globe, ShieldCheck, X } from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import { sanitizeSafeExternalUrl, type SourceCitation } from "@/src/shared/references";

interface CitationPreviewModalProps {
  citation: SourceCitation | null;
  language: AppLanguage;
  onClose: () => void;
}

export function CitationPreviewModal({
  citation,
  language,
  onClose,
}: CitationPreviewModalProps) {
  useEffect(() => {
    if (!citation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [citation, onClose]);

  if (!citation) return null;
  const isEn = language === "en";
  const Icon =
    citation.kind === "weather"
      ? CloudSun
      : citation.kind === "web"
        ? Globe
        : BookOpen;
  const safeExternalUrl =
    citation.kind === "web" ? sanitizeSafeExternalUrl(citation.url) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F241E]/45 p-3 backdrop-blur-[2px] sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-preview-title"
      onClick={onClose}
    >
      <div
        className="card-elevated pb-safe w-full max-w-md rounded-3xl border border-[#DCE2DB] bg-[#FBF8F1] p-5 text-[#1F241E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E7F1EA] text-[#24613A]">
            <Icon className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close citation" : "Đóng trích dẫn nguồn"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#525B50] transition-colors hover:bg-[#EFE8D8] hover:text-[#1F241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 space-y-2">
          <h2
            id="citation-preview-title"
            className="font-serif text-lg font-semibold leading-snug text-[#1F241E]"
          >
            {citation.title}
          </h2>
          <div className="text-xs text-[#525B50]">
            <span>{citation.org}</span>
            {citation.detail ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{citation.detail}</span>
              </>
            ) : null}
          </div>
          {citation.excerpt ? (
            <div className="rounded-2xl border border-[#E4DCCB] bg-white p-3.5 text-sm leading-relaxed text-[#2D352C]">
              {citation.excerpt}
            </div>
          ) : null}
          <div className="flex items-start gap-2 pt-1 text-xs leading-relaxed text-[#525B50]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
            <span>
              {citation.kind === "web"
                ? citation.detail.toLowerCase().includes("url")
                  ? isEn
                    ? "Public web link read via Google URL Context. Always confirm orchard decisions with local extension staff."
                    : "Nội dung liên kết công khai được đọc qua Google URL Context. Luôn đối chiếu thêm với cán bộ khuyến nông địa phương trước khi xử lý vườn."
                  : isEn
                    ? "External web source found via Google Search. Always confirm chemical or orchard decisions with local extension staff."
                    : "Nguồn tham khảo trực tuyến từ Google Search. Luôn đối chiếu thêm với cán bộ khuyến nông địa phương trước khi xử lý vườn."
                : isEn
                  ? "Verified summary for reference only — not an official diagnosis or chemical prescription."
                  : "Bản tóm tắt tham khảo đã kiểm duyệt, không thay thế kiểm tra trực tiếp từ cán bộ khuyến nông."}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {safeExternalUrl ? (
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#24613A] bg-white px-4 text-sm font-semibold text-[#24613A] transition-colors hover:bg-[#E7F1EA]"
            >
              <span>{isEn ? "Open web source" : "Mở trang nguồn"}</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#24613A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1B4B2C]"
          >
            {isEn ? "Close" : "Đóng"}
          </button>
        </div>
      </div>
    </div>
  );
}