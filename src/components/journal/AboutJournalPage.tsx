import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Leaf,
  Link2,
  Loader2,
} from "lucide-react";
import { copyTextSafe } from "@/src/lib/copyTextSafe";
import type { AppLanguage } from "@/src/lib/storage";
import { deriveDevAndSharedUrls } from "@/src/shared/devTestLinks";

interface AboutJournalPageProps {
  language: AppLanguage;
  onOpenNotebook: () => void;
  onOpenGuide: () => void;
}

interface VersionRow {
  v: string;
  stage: string;
  date: string;
  desc: string;
}

const VERSIONS: Record<AppLanguage, VersionRow[]> = {
  vi: [
    {
      v: "v0.4.2",
      stage: "Thử nghiệm · Hiện tại",
      date: "2027-01-01",
      desc: "Đại tu toàn diện giao diện Sổ tay: gom Ghi chú (01–05 & Soạn thảo Word .doc), tách riêng Bảng tính (.xlsx/.csv) và đồng bộ phông Times New Roman đa nền tảng; hợp nhất Cẩm nang 5 bệnh cây nhãn với Trợ lý AI ngay trong mục 03 (bỏ nút nổi tránh vướng màn hình), tìm kiếm web kiểu Google + Tổng quan AI, thuật toán phân tích dữ liệu vườn và dòng Tip ngắn khi AI đang trả lời.",
    },
    {
      v: "v0.4.1",
      stage: "Thử nghiệm",
      date: "2026-12-28",
      desc: "Hợp nhất trang Giới thiệu vào Sổ tay với 1 link chính duy nhất đang chạy, bổ sung Ghi chú & Bảng tính (xuất .xlsx/.csv/.txt/.md & chia sẻ), giao diện gọn tự chỉnh tỉ lệ 85%–115%, nút Trợ lý AI nổi và đồng bộ phông tiếng Việt offline.",
    },
    {
      v: "v0.4.0",
      stage: "Thử nghiệm",
      date: "2026-12-27",
      desc: "Đại tu toàn bộ lõi dữ liệu sang 1 AI cục bộ hợp nhất (không cần API key trên máy chủ, chi phí 0 đồng), chỉ mục đảo song ngữ VI/EN tra cứu tức thì trên tài liệu chuẩn + 10.000 câu gốc + tổ hợp câu hỏi tích hợp, lớp chặn liều thuốc hóa học chạy đầu tiên và ghi rõ nguồn 6 ảnh chổi rồng minh họa.",
    },
    {
      v: "v0.3.0",
      stage: "Thử nghiệm",
      date: "2026-12-27",
      desc: "Giao diện Sổ tay tối giản, tài liệu kiểm duyệt theo từng đoạn chat (offline), thời tiết vùng Open-Meteo bảo vệ riêng tư, trích dẫn kiểm chứng, 10.000 câu gốc + tổ hợp câu hỏi mẫu và tự chọn ngôn ngữ theo thiết bị.",
    },
    {
      v: "v0.2.2",
      stage: "Thử nghiệm · Trước đại tu",
      date: "2026-12-23",
      desc: "Ẩn danh hóa bảng STEM sang 6 giống nhãn (HC, DP, CV, MT, SN, T1) và bổ sung kho 10.000 câu hỏi gốc chia 10 chủ đề.",
    },
    {
      v: "v0.2.1",
      stage: "Thử nghiệm",
      date: "2026-12-21",
      desc: "Tách riêng Dev Mode xác thực phía máy chủ, đồng bộ chụp ảnh với trò chuyện và tối ưu màn hình nhỏ.",
    },
    {
      v: "v0.2.0",
      stage: "Thử nghiệm",
      date: "2026-12-21",
      desc: "Song ngữ VI | EN, khung chat gọn có micro/ảnh, kho 3.000 câu offline ban đầu và PWA.",
    },
    {
      v: "v0.1.0",
      stage: "Thử nghiệm",
      date: "Trước 0.2",
      desc: "Bản nền đầu tiên: sàng lọc ảnh 3 nhóm, 4 câu hỏi xác nhận triệu chứng và lưu mẫu ẩn danh Firestore chỉ-ghi.",
    },
  ],
  en: [
    {
      v: "v0.4.2",
      stage: "Experimental · Current",
      date: "2027-01-01",
      desc: "Major UI overhaul: grouped Notes (01–05 & Word .doc Editor), separated Spreadsheets (.xlsx/.csv) into its own section, standardized Times New Roman across Notes, Sheets, and Word exports; merged the 5-disease longan guide with an embedded on-demand AI helper inside Chapter 03 (replacing the floating button), live Google-style web search + AI Overview, orchard/sheet analytics algorithms, and helpful tips while answering.",
    },
    {
      v: "v0.4.1",
      stage: "Experimental",
      date: "2026-12-28",
      desc: "Merged the project intro directly into the Field Journal with one single active link, added Notes & Spreadsheets (.xlsx/.csv/.txt/.md export & sharing), compact adaptive display scaling (85%–115%), floating AI mini-chat, and bundled offline Vietnamese fonts.",
    },
    {
      v: "v0.4.0",
      stage: "Experimental",
      date: "2026-12-27",
      desc: "Core data overhaul to 1 unified local AI engine (zero server API keys, $0), fast bilingual VI/EN inverted index over verified guides + 10,000 base Q&As + offline question combos, chemical-dosage guardrail running first, and clear attribution notes for the 6 cross-species witches' broom placeholders.",
    },
    {
      v: "v0.3.0",
      stage: "Experimental",
      date: "2026-12-27",
      desc: "Calm Longan Field Journal layout, curated per-chat offline references, privacy-safe Open-Meteo regional weather, clickable inline citations, 10,000 base Q&As + question combos, and auto device language.",
    },
    {
      v: "v0.2.2",
      stage: "Experimental · Pre-overhaul",
      date: "2026-12-23",
      desc: "Anonymized 6-variety STEM tracking (HC, DP, CV, MT, SN, T1) and sharded 10,000 base Q&As prior to the UI overhaul.",
    },
    {
      v: "v0.2.1",
      stage: "Experimental",
      date: "2026-12-21",
      desc: "Server-verified Dev Mode, Camera ↔ Chat dual-sync, and small-screen layout polish.",
    },
    {
      v: "v0.2.0",
      stage: "Experimental",
      date: "2026-12-21",
      desc: "Bilingual VI | EN parity, compact voice/photo composer, initial 3,000 offline Q&As, and PWA.",
    },
    {
      v: "v0.1.0",
      stage: "Experimental",
      date: "Pre-0.2",
      desc: "First baseline: 3-class photo screening, 4 confirmation questions, and write-only Firestore consent flow.",
    },
  ],
};

function SampleThumb({
  src,
  alt,
  caption,
  available,
  isEn,
}: {
  src: string;
  alt: string;
  caption: string;
  available: boolean;
  isEn: boolean;
}) {
  const [broken, setBroken] = useState(false);

  return (
    <figure className="flex flex-col">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#D9D2C4] bg-[#F2EFE7]">
        {!available || broken ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#E7F1EA] p-4 text-center text-xs text-[#1B4B2C]">
            <Leaf className="h-7 w-7" aria-hidden="true" />
            <span className="font-semibold">{alt}</span>
            <span className="text-[11px] font-normal text-[#4F5951]">
              {isEn
                ? "Photo file not included in text bundle"
                : "Chưa kèm tệp ảnh trong gói mã nguồn"}
            </span>
          </div>
        ) : (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            onError={() => setBroken(true)}
            className="h-full w-full object-cover"
          />
        )}
      </div>
      <figcaption className="mt-2 font-serif text-xs italic leading-relaxed text-[#4F5951]">
        {caption}
      </figcaption>
    </figure>
  );
}

/**
 * Merged Project Overview & Single Active Link page inside the Field Journal.
 */
export function AboutJournalPage({
  language,
  onOpenNotebook,
  onOpenGuide,
}: AboutJournalPageProps) {
  const isEn = language === "en";
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadZipError, setDownloadZipError] = useState<string | null>(null);
  const [downloadZipDone, setDownloadZipDone] = useState(false);
  const [copiedZipLink, setCopiedZipLink] = useState(false);
  const [copiedMainLink, setCopiedMainLink] = useState(false);
  const [copyFallbackSelected, setCopyFallbackSelected] = useState(false);
  const [availableSamples, setAvailableSamples] = useState<Set<string> | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/samples/manifest", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { files?: string[] } | null) => {
        if (!cancelled && data && Array.isArray(data.files)) {
          setAvailableSamples(new Set(data.files));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const pairedUrls = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return deriveDevAndSharedUrls({ currentOrigin: origin });
  }, []);

  const mainAppUrl = pairedUrls.sharedUrl
    ? `${pairedUrls.sharedUrl}/`
    : "/";

  const isPrivateAiStudioDevHost = useMemo(() => {
    if (typeof window === "undefined") return false;
    return window.location.hostname.toLowerCase().startsWith("ais-dev-");
  }, []);

  const handleCopyMainLink = async () => {
    setCopyFallbackSelected(false);
    const ok = await copyTextSafe(mainAppUrl);
    if (ok) {
      setCopiedMainLink(true);
      window.setTimeout(() => setCopiedMainLink(false), 2400);
      return;
    }
    setCopyFallbackSelected(true);
    const input = document.getElementById(
      "main-app-single-link"
    ) as HTMLInputElement | null;
    if (input) {
      input.focus();
      input.select();
    }
  };

  const handleDownloadSourceZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    setDownloadZipError(null);
    setDownloadZipDone(false);
    try {
      const res = await fetch("/api/download-project", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      if (!blob || blob.size < 1000) {
        throw new Error("Empty archive");
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nhan-xanh-v0.4.2-source.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setDownloadZipDone(true);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setDownloadZipError(
        isEn
          ? "Preview frame blocked direct download. Open the link in a new tab or copy it."
          : "Khung xem trước chặn tải trực tiếp. Hãy mở liên kết ở tab mới hoặc sao chép liên kết."
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyDownloadLink = async () => {
    const fullUrl = `${window.location.origin}/api/download-project`;
    const ok = await copyTextSafe(fullUrl);
    if (ok) {
      setCopiedZipLink(true);
      setTimeout(() => setCopiedZipLink(false), 2500);
    } else {
      setDownloadZipError(
        isEn ? `Direct URL: ${fullUrl}` : `Liên kết trực tiếp: ${fullUrl}`
      );
    }
  };

  const versions = VERSIONS[language];

  return (
    <div className="nx-scroll-touch flex-1 overflow-y-auto bg-[#FBF8F1]/45">
      <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Chapter Lead */}
        <section className="space-y-4 border-b border-[#E4DCCB] pb-6">
          <p className="text-xs font-medium tracking-wider text-[#525B50]">
            {isEn
              ? "Nhãn Xanh · v0.4.2 · Experimental · MIT Open Source"
              : "Nhãn Xanh · v0.4.2 · Thử nghiệm · Mã nguồn mở MIT"}
          </p>
          <div>
            <h2 className="headline-balance font-serif text-2xl font-semibold tracking-tight text-[#1F241E] sm:text-3xl">
              {isEn
                ? "Early longan disease screening and open reference guidance"
                : "Giới thiệu Nhãn Xanh & Link chính duy nhất"}
            </h2>
            <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[#3D463C] sm:text-base">
              {isEn
                ? "Designed as a calm, easy-to-read Longan Field Journal for growers aged 25–70, featuring Times New Roman Notes & Word exports, a dedicated Spreadsheets workspace, and an on-demand AI search helper inside the Longan Diseases chapter. Free, no login required, and open source under MIT."
                : "Ứng dụng được thiết kế như một cuốn Sổ tay Cây Nhãn gọn gàng, chữ rõ cho người 25–70 tuổi: gồm Ghi chú (01–05 & soạn thảo Word), Bảng tính Excel tách riêng dùng phông Times New Roman, cùng Trợ lý AI tìm kiếm kiểu Google tích hợp gọn ngay trong mục Bệnh cây nhãn. Miễn phí, không cần đăng nhập và mã nguồn mở MIT."}
            </p>
          </div>

          {/* ONLY 1 Main Active Link Card */}
          <div className="rounded-xl border border-[#C6D8CB] bg-[#E7F1EA]/60 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1B4B2C]">
              <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <label htmlFor="main-app-single-link">
                {isEn
                  ? "Single main link (cross-browser format)"
                  : "Link chính duy nhất (dùng cho mọi trình duyệt)"}
              </label>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#4F5951]">
              {isEn
                ? "Everything—Notes, Spreadsheets, the Longan Diseases AI helper, and this Introduction—lives at this single link."
                : "Toàn bộ Ghi chú, Bảng tính, Cẩm nang & Trợ lý AI Bệnh cây nhãn và phần Giới thiệu đều nằm chung tại đúng 1 đường dẫn công khai (ais-pre) này."}
            </p>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                id="main-app-single-link"
                type="text"
                readOnly
                value={mainAppUrl}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="min-h-[44px] w-full flex-1 rounded-lg border border-[#C6D8CB] bg-white px-3 py-2 font-mono text-xs text-[#1B4B2C] focus:border-[#24613A] focus:outline-none sm:text-sm"
              />
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyMainLink()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#24613A] px-4 text-xs font-semibold text-white transition hover:bg-[#1B4B2C] sm:text-sm"
                >
                  {copiedMainLink ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>{isEn ? "Copied" : "Đã chép link"}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>{isEn ? "Copy link" : "Chép link"}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D9D2C4] bg-white px-4 text-xs font-semibold text-[#1F241E] transition hover:bg-[#F2EFE7] sm:text-sm"
                >
                  <span>{isEn ? "Open Notebook" : "Vào trang Sổ tay"}</span>
                  <ArrowRight className="h-4 w-4 text-[#24613A]" aria-hidden="true" />
                </button>
              </div>
            </div>

            {copyFallbackSelected ? (
              <p className="mt-2 text-xs font-medium text-[#B45309]">
                {isEn
                  ? "Link selected — press Ctrl+C (or Cmd+C) to copy."
                  : "Đã chọn sẵn link — bấm Ctrl+C (hoặc nhấn giữ -> Sao chép)."}
              </p>
            ) : null}

            {isPrivateAiStudioDevHost ? (
              <p className="mt-2.5 text-xs leading-relaxed text-[#4F5951]">
                {isEn
                  ? "Tip: Click Share or Publish in the top-right AI Studio toolbar once so this ais-pre link works across Chrome, Firefox, and Safari without login. On iPhone Messenger/Zalo, choose Open in Safari if the cookie check appears."
                  : "Mẹo mở được trên mọi trình duyệt: Bạn chỉ cần bấm Share hoặc Publish ở góc trên bên phải AI Studio 1 lần để kích hoạt link ais-pre này (hết lỗi 403/404). Khi mở từ Messenger/Zalo trên iPhone, hãy chọn Mở bằng Safari để không bị chặn cookie."}
              </p>
            ) : null}
          </div>

          {/* Secondary Utility Actions (no standalone intro link) */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#24613A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1B4B2C] sm:text-sm"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              {isEn ? "View 5-step guide" : "Xem hướng dẫn 5 bước"}
            </button>
            <button
              type="button"
              onClick={handleDownloadSourceZip}
              disabled={downloadingZip}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#1B4B2C] bg-[#1B4B2C] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#153B23] disabled:opacity-60 sm:text-sm"
            >
              {downloadingZip ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {downloadingZip
                  ? isEn
                    ? "Preparing…"
                    : "Đang chuẩn bị…"
                  : isEn
                    ? "Download source (.zip)"
                    : "Tải toàn bộ mã nguồn (.zip)"}
              </span>
            </button>
            <a
              href="https://github.com/hk212z89zzz-create/Green-longan-"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#D9D2C4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F241E] transition hover:bg-[#F2EFE7] sm:text-sm"
            >
              <span>GitHub</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          {downloadZipDone || downloadZipError ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                downloadZipError
                  ? "border-[#D8B4A0] bg-[#FDF4EE] text-[#7A3214]"
                  : "border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C]"
              }`}
            >
              <span>
                {downloadZipError ||
                  (isEn
                    ? "Archive started downloading. If your browser blocked it inside the preview frame, use the direct link."
                    : "Đã bắt đầu tải tệp mã nguồn. Nếu trình duyệt chặn trong khung xem trước, hãy dùng liên kết trực tiếp.")}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/download-project"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-current/25 bg-white px-2.5 py-1 font-semibold hover:bg-[#F7F4EC]"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  {isEn ? "Open in new tab" : "Mở tab mới"}
                </a>
                <button
                  type="button"
                  onClick={handleCopyDownloadLink}
                  className="inline-flex items-center gap-1 rounded border border-current/25 bg-white px-2.5 py-1 font-semibold hover:bg-[#F7F4EC]"
                >
                  {copiedZipLink ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  {copiedZipLink
                    ? isEn
                      ? "Copied"
                      : "Đã chép"
                    : isEn
                      ? "Copy link"
                      : "Sao chép link"}
                </button>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-[#C6D8CB] bg-white px-4 py-3 text-xs leading-relaxed text-[#1F241E]">
            <div className="font-semibold text-[#1B4B2C]">
              {isEn
                ? "Latest updates · v0.4.2 & v0.4.1"
                : "Cập nhật gần đây · v0.4.2 & v0.4.1"}
            </div>
            <ul className="mt-1.5 space-y-1 text-[#2E3A30]">
              <li>
                <strong>v0.4.2:</strong>{" "}
                {isEn
                  ? "UI overhaul with Notes (01–05 + Word .doc) & standalone Spreadsheets (.xlsx/.csv) in Times New Roman, 5-disease field guide with an embedded AI helper inside Chapter 03 (no floating overlay), Google-style search + AI Overview, orchard/sheet analytics algorithms, and answering tips."
                  : "Đại tu giao diện: gom Ghi chú (01–05 & soạn thảo Word .doc), tách Bảng tính (.xlsx/.csv) dùng phông Times New Roman; Cẩm nang 5 bệnh tích hợp Trợ lý AI ngay trong mục 03 (gỡ nút nổi), tìm kiếm web kiểu Google + Tổng quan AI, thuật toán phân tích dữ liệu vườn và Tip ngắn khi đang trả lời."}
              </li>
              <li>
                <strong>v0.4.1:</strong>{" "}
                {isEn
                  ? "Merged intro into Field Journal with 1 active link, adaptive scaling (85%–115%), offline Vietnamese typography, and auto Wi-Fi Google AI bridge."
                  : "Hợp nhất Giới thiệu vào Sổ tay với 1 link duy nhất, chỉnh tỉ lệ hiển thị 85%–115%, đồng bộ phông tiếng Việt offline và cầu nối Google AI qua Wi-Fi."}
              </li>
            </ul>
          </div>
        </section>

        {/* 01. Goals */}
        <section className="space-y-4">
          <h3 className="font-serif text-lg font-semibold text-[#1C241E]">
            {isEn
              ? "01. Project goal & scope"
              : "01. Mục tiêu và phạm vi dự án"}
          </h3>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E4DCCB] bg-white p-4">
              <h4 className="font-serif text-base font-semibold text-[#1C241E]">
                {isEn
                  ? "Help with initial screening of a few signs"
                  : "Hỗ trợ sàng lọc ban đầu một số dấu hiệu"}
              </h4>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4F5951]">
                {isEn
                  ? "During v0.4.2 (Experimental), image screening focuses on suspected witches' broom signs alongside healthy leaves and non-leaf rejection, while Chapter 03 includes field reference notes for 5 common longan diseases and pests."
                  : "Trong giai đoạn thử nghiệm v0.4.2, phần sàng lọc ảnh tập trung trước tiên vào dấu hiệu nghi bệnh chổi rồng (so với lá khỏe mạnh và loại trừ ảnh không phải lá nhãn), đồng thời mục Bệnh cây nhãn bổ sung cẩm nang tham khảo 5 nhóm bệnh & sâu hại thường gặp."}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4DCCB] bg-white p-4">
              <h4 className="font-serif text-base font-semibold text-[#1C241E]">
                {isEn
                  ? "Share basic reference material"
                  : "Chia sẻ thông tin tham khảo cơ bản"}
              </h4>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4F5951]">
                {isEn
                  ? "Growers, STEM students, and anyone curious can explore our cultivar profiles, seasonal care calendar, regional weather, Notes & Sheets studio, and offline question combos."
                  : "Bạn, học sinh làm dự án STEM hay người quan tâm có thể tra cứu giống nhãn, lịch chăm sóc, thời tiết vùng, Ghi chú & Bảng tính (xuất Excel/TXT/CSV/MD) và tổ hợp câu hỏi offline làm tư liệu tham khảo ban đầu."}
              </p>
            </div>
          </div>
        </section>

        {/* 02. Real Reference Photos */}
        <section className="space-y-4 border-t border-[#E4DCCB] pt-6">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#1C241E]">
              {isEn
                ? "02. Real reference photos"
                : "02. Ảnh mẫu thực tế minh họa"}
            </h3>
            <p className="mt-1 text-sm text-[#4F5951]">
              {isEn
                ? "No AI-generated images are used as test samples. Every comparison photo carries clear attribution and licensing."
                : "Dự án không dùng ảnh vẽ AI làm ảnh mẫu kiểm tra. Toàn bộ ảnh đối chiếu đều ghi rõ nguồn và giấy phép sử dụng."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SampleThumb
              src="/samples/ref/he_01.jpg"
              available={availableSamples ? availableSamples.has("/samples/ref/he_01.jpg") : true}
              isEn={isEn}
              alt={isEn ? "Healthy longan leaf" : "Lá nhãn khỏe mạnh"}
              caption={
                isEn
                  ? "Healthy leaf — even green, uncurled foliage (Gihan Jayaweera · CC BY-SA 3.0)."
                  : "Nhóm lá khỏe — Lá nhãn xanh đều, không xoăn chụm (Gihan Jayaweera · CC BY-SA 3.0)."
              }
            />
            <SampleThumb
              src="/samples/ref/nl_01.jpg"
              available={availableSamples ? availableSamples.has("/samples/ref/nl_01.jpg") : true}
              isEn={isEn}
              alt={isEn ? "Longan fruit cluster" : "Chùm quả nhãn"}
              caption={
                isEn
                  ? "Exclusion class — longan fruit cluster, not a leaf (Dinkum · CC0)."
                  : "Nhóm loại trừ — Ảnh chùm quả nhãn, không phải lá nhãn (Dinkum · CC0)."
              }
            />
            <SampleThumb
              src="/samples/ref/cr_01.jpg"
              available={availableSamples ? availableSamples.has("/samples/ref/cr_01.jpg") : true}
              isEn={isEn}
              alt={
                isEn
                  ? "Temporary witches' broom illustration"
                  : "Minh họa tạm chổi rồng"
              }
              caption={
                isEn
                  ? "Temporary cross-species witches' broom illustration (Amityadav8 · CC BY-SA 4.0 — pending real longan field photos)."
                  : "Ảnh minh họa tạm từ loài cây khác (Amityadav8 · CC BY-SA 4.0 — sẽ thay bằng ảnh vườn nhãn thật khi huấn luyện chính thức)."
              }
            />
          </div>

          <div className="rounded-xl border border-[#DEC0B1] bg-[#F8ECE6] px-4 py-3 text-sm leading-relaxed text-[#1F241E]">
            <strong className="text-[#7C2D12]">
              {isEn
                ? "Agricultural safety notice: "
                : "Lưu ý an toàn nông nghiệp: "}
            </strong>
            {isEn
              ? "All outputs are initial screening and reference information only, never an official diagnosis. Nhãn Xanh never prescribes chemical dosages; please contact a local agricultural extension officer if disease is suspected."
              : "Mọi kết quả và thông tin chỉ mang tính sàng lọc và tham khảo ban đầu, không thay thế chẩn đoán chính thức. Dự án không tự kê liều thuốc hóa học; nếu nghi bệnh hoặc thấy dấu hiệu lan rộng, bạn hãy liên hệ cán bộ khuyến nông địa phương để kiểm tra trực tiếp."}
          </div>
        </section>

        {/* 03. Version History */}
        <section className="space-y-3 border-t border-[#E4DCCB] pt-6">
          <h3 className="font-serif text-lg font-semibold text-[#1C241E]">
            {isEn
              ? "03. Version history (All Experimental)"
              : "03. Lịch sử phiên bản (Tất cả đang Thử nghiệm)"}
          </h3>
          <div className="divide-y divide-[#E3E7E2] rounded-xl border border-[#E4DCCB] bg-white px-4">
            {versions.map((row) => (
              <div
                key={row.v}
                className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[84px_150px_96px_1fr] sm:gap-3"
              >
                <div className="font-bold tabular-nums text-[#1C241E]">
                  {row.v}
                </div>
                <div className="text-xs font-semibold text-[#1B4B2C]">
                  {row.stage}
                </div>
                <div className="text-xs tabular-nums text-[#4F5951]">
                  {row.date}
                </div>
                <div className="text-xs leading-relaxed text-[#4F5951]">
                  {row.desc}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 04. AI Disclosure & Tech Details */}
        <section className="space-y-4 border-t border-[#E4DCCB] pt-6 pb-4">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#1C241E]">
              {isEn
                ? "04. Disclosure of 5 AI tools used in development"
                : "04. Công bố 5 công cụ AI đã hỗ trợ dự án"}
            </h3>
            <p className="mt-1 text-sm text-[#4F5951]">
              {isEn
                ? "Our team reviews, tests, and remains responsible for all agricultural safety rules and disclosures."
                : "Nhóm tự xem lại, chạy thử và chịu trách nhiệm về nội dung an toàn nông nghiệp của dự án."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                name: "GitHub Copilot",
                role: isEn ? "Initial idea support" : "Hỗ trợ ý tưởng ban đầu",
                body: isEn
                  ? "Helped brainstorm initial ideas when first exploring the problem."
                  : "Hỗ trợ nhóm gợi mở ý tưởng ban đầu khi bắt đầu tìm hiểu bài toán.",
              },
              {
                name: "DuckDuckGo",
                role: isEn
                  ? "Simple Python analysis core prototype"
                  : "Lõi phân tích đơn giản qua Python",
                body: isEn
                  ? "Helped build a simple Python analysis core prototype to test the initial workflow."
                  : "Hỗ trợ tạo lõi phân tích đơn giản ban đầu bằng Python để nhóm thử luồng xử lý.",
              },
              {
                name: "Claude",
                role: isEn
                  ? "Consultation, AI reasoning & basic UI"
                  : "Tư vấn, cải tiến tư duy AI & giao diện cơ bản",
                body: isEn
                  ? "Consulted on improving the AI reasoning flow and added the basic user interface."
                  : "Tư vấn, giúp cải tiến cách AI tư duy xử lý câu hỏi và thêm giao diện cơ bản cho ứng dụng.",
              },
              {
                name: "ChatGPT",
                role: isEn ? "Consultation and analysis" : "Tư vấn và phân tích",
                body: isEn
                  ? "Helped consult and analyze test cases, trade-offs, and wording."
                  : "Hỗ trợ tư vấn và phân tích các tình huống, cách kiểm thử và câu chữ trong dự án.",
              },
              {
                name: "Google AI Studio",
                role: isEn ? "Web app improvements" : "Cải tiến trang web",
                body: isEn
                  ? "Helped refine and improve the web app across phones and desktop browsers."
                  : "Hỗ trợ chỉnh sửa và cải tiến trang web để dùng ổn định hơn trên điện thoại và máy tính.",
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#E4DCCB] bg-white p-4"
              >
                <h4 className="font-serif text-base font-semibold text-[#1C241E]">
                  {item.name}
                </h4>
                <p className="text-xs font-semibold text-[#1B4B2C]">
                  {item.role}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4F5951]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <details className="rounded-xl border border-[#D9D2C4] bg-[#F2EFE7]">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#1C241E]">
              {isEn ? "View technical details" : "Xem thêm chi tiết kỹ thuật"}
            </summary>
            <div className="space-y-2 border-t border-[#E6E0D4] px-4 py-3 text-xs leading-relaxed text-[#4F5951]">
              <p>
                {isEn
                  ? "Prioritizes a local browser AI engine (no cloud AI API key required on the client, offline-first): browser-trained CNN image weights connect directly to screening, while learned Q&As + synonyms persist in IndexedDB. An optional authenticated Gemini bridge (/api/bridge/*) lets developers review external drafts before indexing."
                  : "Ưu tiên chạy AI cục bộ ngay trên trình duyệt (không bắt buộc API key đám mây ở phía người dùng, ưu tiên offline): trọng số CNN tự huấn luyện nối thẳng vào sàng lọc ảnh, còn tri thức chữ & từ đồng nghĩa mới lưu tại IndexedDB. Cổng đồng bộ bảo mật (/api/bridge/*) giúp kiểm duyệt bản nháp ngoài web trước khi nạp vào chỉ mục."}
              </p>
              <p>
                {isEn
                  ? "Reference sources combine 6 curated offline documents (SOFRI, Plant Protection Dept / National Extension, VAAS, Dimocarpus longan), privacy-safe keyless Open-Meteo regional weather (CC BY 4.0, no raw GPS stored; optional IP region lookup uses ipwho.is with SHA-256 hashed caching), 10,000 structured bilingual base Q&As, and compact offline question combos for initial reference only — not a substitute for agricultural extension advice."
                  : "Dữ liệu tham khảo gồm 6 tài liệu kiểm duyệt offline (SOFRI, Cục BVTV / Khuyến nông Quốc gia, VAAS, Dimocarpus longan), thời tiết vùng Open-Meteo (CC BY 4.0, không lưu GPS thật; khi tự đoán vùng theo IP sẽ tra cứu qua ipwho.is và chỉ lưu đệm mã băm SHA-256), 10.000 câu hỏi gốc song ngữ và tổ hợp câu hỏi tham khảo ban đầu — không thay thế tư vấn cán bộ khuyến nông."}
              </p>
            </div>
          </details>

          <p className="pt-2 text-xs text-[#525B50]">
            © 2026–2027 Nhãn Xanh · MIT
          </p>
        </section>
      </div>
    </div>
  );
}
