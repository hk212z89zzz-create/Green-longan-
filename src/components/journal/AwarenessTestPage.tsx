import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import {
  inspectLargeImageFile,
  isLikelyImageFile,
  parseDocumentFile,
  type LargeImageInspectionResult,
  type ParsedDocumentResult,
} from "@/src/lib/documentReader";
import {
  AWARENESS_QUIZ_BANK,
  evaluateAwarenessBatch,
  extractClaimsFromTable,
  extractClaimsFromText,
  formatAwarenessReportCsv,
  formatAwarenessReportTxt,
  type AwarenessBatchSummary,
  type AwarenessClaimInput,
} from "@/src/shared/awarenessEvaluator";
import type { RegionWeatherSnapshot } from "@/src/shared/references";
import type { ScanResult } from "@/src/shared/longan";

type AwarenessMode = "upload" | "paste" | "quiz";
type VerdictFilter = "all" | "true" | "false" | "needs_check" | "safety_blocked";

interface AwarenessTestPageProps {
  language: AppLanguage;
  weather: RegionWeatherSnapshot | null;
  lastScan: ScanResult | null;
  onForwardStandardImageToChat?: (file: File) => void;
}

const SAMPLE_PASTE_VI = [
  "Khi mới thấy vài đọt xoăn trên cây nhãn, nên chặt bỏ cả cây ngay lập tức. | Sai",
  "Nên lau cồn khử trùng kéo cắt giữa các cây nhãn và không chiết cành từ cây nghi bệnh. | Đúng",
  "Nhện lông nhung có vai trò truyền bệnh chổi rồng giữa các cơi đọt non. | Đúng",
  "Trưa nắng lá non rủ nhẹ chắc chắn là cây đã bị bệnh chổi rồng. | Sai",
  "Phun thuốc liều mạnh và tự trộn nhiều loại sẽ trị dứt điểm bệnh chổi rồng. | Sai",
].join("\n");

const SAMPLE_PASTE_EN = [
  "At the first curled shoot on a longan tree, you should cut down the whole tree immediately. | False",
  "You should sanitize shears between trees and avoid grafting from suspect trees. | True",
  "Longan gall mite acts as a vector spreading witches' broom between young flushes. | True",
  "Young leaves wilting slightly at hot midday definitely means witches' broom. | False",
  "Stronger spray doses and self-mixed chemicals cure witches' broom completely. | False",
].join("\n");

function downloadTextBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AwarenessTestPage({
  language,
  weather,
  lastScan,
  onForwardStandardImageToChat,
}: AwarenessTestPageProps) {
  const isEn = language === "en";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<AwarenessMode>("upload");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [imageReport, setImageReport] = useState<LargeImageInspectionResult | null>(
    null
  );
  const [lastStandardImageFile, setLastStandardImageFile] = useState<File | null>(
    null
  );

  const [pasteInput, setPasteInput] = useState("");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, "true" | "false">>(
    {}
  );

  const [summary, setSummary] = useState<AwarenessBatchSummary | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");

  const runEvaluation = (inputs: readonly AwarenessClaimInput[]) => {
    const result = evaluateAwarenessBatch(inputs, {
      language,
      weather,
      lastScan,
    });
    setSummary(result);
    setVerdictFilter("all");
  };

  const handleSelectedFile = async (file: File) => {
    setErrorText(null);
    setBusy(true);
    setProgressPct(10);
    setParsedDoc(null);
    setImageReport(null);
    setLastStandardImageFile(null);

    try {
      if (isLikelyImageFile(file)) {
        const result = await inspectLargeImageFile(file, (pct) =>
          setProgressPct(pct)
        );
        setImageReport(result);
        if (result.allowed && result.mode === "standard") {
          setLastStandardImageFile(file);
        }
        return;
      }

      setProgressPct(35);
      const doc = await parseDocumentFile(file);
      setProgressPct(75);
      setParsedDoc(doc);
      setSelectedSheetIdx(0);

      if (doc.kind === "xls_legacy") {
        setSummary(null);
        setProgressPct(100);
        return;
      }

      let claims: AwarenessClaimInput[] = [];
      if (doc.sheets.length > 0 && doc.sheets[0]) {
        claims = extractClaimsFromTable(
          doc.sheets[0].rows,
          `${doc.fileName} (${doc.sheets[0].name})`
        );
      } else if (doc.text.trim()) {
        claims = extractClaimsFromText(doc.text, doc.fileName);
      }

      runEvaluation(claims);
      setProgressPct(100);
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not read this file."
            : "Không thể đọc tệp này."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void handleSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void handleSelectedFile(file);
  };

  const handleSwitchSheet = (idx: number) => {
    setSelectedSheetIdx(idx);
    const sheet = parsedDoc?.sheets[idx];
    if (!parsedDoc || !sheet) return;
    const claims = extractClaimsFromTable(
      sheet.rows,
      `${parsedDoc.fileName} (${sheet.name})`
    );
    runEvaluation(claims);
  };

  const handleEvaluatePaste = () => {
    setErrorText(null);
    const claims = extractClaimsFromText(
      pasteInput,
      isEn ? "Pasted text" : "Văn bản nhập tay"
    );
    if (claims.length === 0) {
      setErrorText(
        isEn
          ? "Please enter at least one statement (6+ characters)."
          : "Bạn hãy nhập hoặc dán ít nhất một nhận định (từ 6 ký tự trở lên)."
      );
      return;
    }
    runEvaluation(claims);
  };

  const handleGradeQuiz = () => {
    setErrorText(null);
    const inputs: AwarenessClaimInput[] = AWARENESS_QUIZ_BANK.map((q) => ({
      id: q.id,
      text: isEn ? q.statementEn : q.statementVi,
      expected: q.expected,
      sourceRef: isEn ? q.topicEn : q.topicVi,
      note: quizAnswers[q.id]
        ? isEn
          ? `Your choice: ${quizAnswers[q.id] === "true" ? "True" : "False"}`
          : `Bạn chọn: ${quizAnswers[q.id] === "true" ? "Đúng" : "Sai"}`
        : isEn
          ? "Not answered yet"
          : "Chưa chọn",
    }));
    runEvaluation(inputs);
  };

  const quizScore = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of AWARENESS_QUIZ_BANK) {
      const picked = quizAnswers[q.id];
      if (!picked) continue;
      answered += 1;
      if (picked === q.expected) correct += 1;
    }
    return {
      answered,
      correct,
      total: AWARENESS_QUIZ_BANK.length,
      pct: answered > 0 ? Math.round((correct / answered) * 100) : null,
    };
  }, [quizAnswers]);

  const filteredItems = useMemo(() => {
    if (!summary) return [];
    if (verdictFilter === "all") return summary.items;
    if (verdictFilter === "needs_check") {
      return summary.items.filter(
        (item) => item.verdict === "needs_check" || item.verdict === "partial"
      );
    }
    return summary.items.filter((item) => item.verdict === verdictFilter);
  }, [summary, verdictFilter]);

  return (
    <main className="nx-scroll-touch min-h-0 flex-1 overflow-y-auto bg-[#FBF8F1]/60 px-4 py-5 sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-5xl space-y-5 pb-8">
        {/* Header Card */}
        <section className="rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="font-sans text-xs font-semibold text-[#24613A]">
                {isEn
                  ? "Supportive Tool · Offline Reader & Verifier"
                  : "Công cụ hỗ trợ · Đọc tệp & Kiểm thử offline"}
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1F241E] sm:text-[26px]">
                {isEn
                  ? "True / False Awareness & Large File Reader"
                  : "Kiểm thử nhận thức Đúng / Sai & Đọc tệp lớn"}
              </h2>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[#3D463C]">
                {isEn
                  ? "Read .txt, .docx, .xlsx/.csv documents and inspect image files up to 20 GB safely in your browser. Automatically check statements and synthesize True/False awareness reports — 100% locally with no server upload."
                  : "Đọc trực tiếp tệp .txt, .docx, Excel (.xlsx/.csv) và kiểm tra tệp ảnh lên đến 20 GB an toàn ngay trên trình duyệt. Hệ thống tự tách nhận định và tổng hợp báo cáo Đúng / Sai — xử lý hoàn toàn trên máy, không gửi tệp ra ngoài."}
              </p>
            </div>
          </div>

          {/* 3-Mode Tabs */}
          <div
            role="tablist"
            aria-label={isEn ? "Verification mode" : "Chế độ kiểm thử"}
            className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {(
              [
                {
                  id: "upload" as const,
                  labelVi: "1. Tải tệp (Ảnh ≤ 20 GB, DOC, Excel)",
                  labelEn: "1. Upload File (≤ 20 GB, DOC, Excel)",
                  Icon: Upload,
                },
                {
                  id: "paste" as const,
                  labelVi: "2. Dán nhiều nhận định",
                  labelEn: "2. Paste Statements",
                  Icon: FileText,
                },
                {
                  id: "quiz" as const,
                  labelVi: "3. Bộ câu hỏi nhận thức (10 câu)",
                  labelEn: "3. Awareness Quiz (10 items)",
                  Icon: ClipboardCheck,
                },
              ] as const
            ).map(({ id, labelVi, labelEn, Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(id);
                    setErrorText(null);
                  }}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? "border-[#24613A] bg-[#24613A] text-white"
                      : "border-[#E4DCCB] bg-[#FBF8F1] text-[#1F241E] hover:bg-[#F3EDE0]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-center leading-tight">
                    {isEn ? labelEn : labelVi}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Mode 1: File Upload (Images <= 20 GB, TXT, DOCX, XLSX, CSV) */}
        {mode === "upload" ? (
          <section className="rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.tsv,.docx,.xlsx,.xls,image/*"
              onChange={handleFileChange}
              className="sr-only"
              tabIndex={-1}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
                dragging
                  ? "border-[#24613A] bg-[#E7F1EA]/70"
                  : "border-[#D6CCBA] bg-[#FBF8F1]"
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E7F1EA] text-[#24613A]">
                <Upload className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-semibold text-[#1F241E]">
                {isEn
                  ? "Drop a document or image (up to 20 GB) here"
                  : "Kéo thả tài liệu hoặc ảnh (lên đến 20 GB) vào đây"}
              </p>
              <p className="mt-1 max-w-xl text-sm text-[#525B50]">
                {isEn
                  ? "Supported: .txt, .docx, .xlsx, .csv, .tsv, and image files (PNG, JPEG, WebP, GIF, BMP, TIFF/BigTIFF, HEIF) up to 20 GB via safe chunked slices."
                  : "Hỗ trợ: .txt, .docx, .xlsx, .csv, .tsv và tệp ảnh (PNG, JPEG, WebP, GIF, BMP, TIFF/BigTIFF, HEIF) tối đa 20 GB bằng đọc từng khối an toàn bộ nhớ."}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#24613A] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#1B4B2C] disabled:opacity-60"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>
                  {busy
                    ? isEn
                      ? "Reading file..."
                      : "Đang đọc tệp..."
                    : isEn
                      ? "Choose file from device"
                      : "Chọn tệp từ thiết bị"}
                </span>
              </button>

              {busy ? (
                <div className="mt-4 w-full max-w-md">
                  <progress
                    max={100}
                    value={Math.min(100, Math.max(5, progressPct))}
                    aria-label={isEn ? "File inspection progress" : "Tiến độ kiểm tra tệp"}
                    className="h-2.5 w-full overflow-hidden rounded-full accent-[#24613A]"
                  />
                  <p className="mt-1 text-xs font-medium text-[#525B50]">
                    {progressPct}%
                  </p>
                </div>
              ) : null}
            </div>

            {/* Image Inspection Report (up to 20 GB) */}
            {imageReport ? (
              <div
                className={`mt-4 rounded-xl border p-4 ${
                  imageReport.allowed
                    ? "border-[#C6D8CB] bg-[#E7F1EA]/55"
                    : "border-[#E6B8B3] bg-[#FDECEA]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ImageIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#24613A]" />
                    <div className="min-w-0">
                      <p className="break-words text-[15px] font-semibold text-[#1F241E]">
                        {imageReport.fileName}
                      </p>
                      <p className="mt-0.5 text-sm text-[#3D463C]">
                        {isEn ? imageReport.noteEn : imageReport.noteVi}
                      </p>
                    </div>
                  </div>
                  {lastStandardImageFile && onForwardStandardImageToChat ? (
                    <button
                      type="button"
                      onClick={() =>
                        onForwardStandardImageToChat(lastStandardImageFile)
                      }
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-[#24613A] px-4 text-sm font-semibold text-white hover:bg-[#1B4B2C]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {isEn ? "Screen leaf in AI helper" : "Soi lá bằng Trợ lý AI"}
                      </span>
                    </button>
                  ) : null}
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-[#E4DCCB] bg-white px-3 py-2">
                    <dt className="text-xs text-[#525B50]">
                      {isEn ? "File size" : "Dung lượng"}
                    </dt>
                    <dd className="text-sm font-semibold text-[#1F241E] tabular-nums">
                      {imageReport.sizeLabel}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4DCCB] bg-white px-3 py-2">
                    <dt className="text-xs text-[#525B50]">
                      {isEn ? "Format" : "Định dạng"}
                    </dt>
                    <dd className="text-sm font-semibold text-[#1F241E]">
                      {imageReport.format}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4DCCB] bg-white px-3 py-2">
                    <dt className="text-xs text-[#525B50]">
                      {isEn ? "Dimensions" : "Kích thước"}
                    </dt>
                    <dd className="text-sm font-semibold text-[#1F241E] tabular-nums">
                      {imageReport.width && imageReport.height
                        ? `${imageReport.width} × ${imageReport.height}`
                        : isEn
                          ? "Header only"
                          : "Theo tiêu đề"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4DCCB] bg-white px-3 py-2">
                    <dt className="text-xs text-[#525B50]">
                      {isEn ? "Slices / RAM" : "Khối mẫu / RAM"}
                    </dt>
                    <dd className="text-sm font-semibold text-[#1F241E] tabular-nums">
                      {imageReport.chunksSampled} ({imageReport.sampleFingerprintHex || "—"})
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}

            {/* Document Metadata & Sheet Switcher */}
            {parsedDoc ? (
              <div className="mt-4 rounded-xl border border-[#E4DCCB] bg-[#FBF8F1] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {parsedDoc.kind === "xlsx" || parsedDoc.kind === "csv" || parsedDoc.kind === "tsv" ? (
                      <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#24613A]" />
                    ) : (
                      <FileText className="h-5 w-5 shrink-0 text-[#24613A]" />
                    )}
                    <p className="truncate text-[15px] font-semibold text-[#1F241E]">
                      {parsedDoc.fileName}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#525B50] tabular-nums">
                    {parsedDoc.sizeLabel} · {parsedDoc.rowCount}{" "}
                    {isEn ? "rows/lines" : "dòng"}
                  </span>
                </div>

                {parsedDoc.warningVi ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E8C98F] bg-[#FFF8E7] p-3 text-sm text-[#6B4E16]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{isEn ? parsedDoc.warningEn : parsedDoc.warningVi}</span>
                  </div>
                ) : null}

                {parsedDoc.sheets.length > 1 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {parsedDoc.sheets.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => handleSwitchSheet(idx)}
                        className={`min-h-[38px] rounded-md border px-3 text-xs font-semibold ${
                          idx === selectedSheetIdx
                            ? "border-[#24613A] bg-[#24613A] text-white"
                            : "border-[#E4DCCB] bg-white text-[#1F241E] hover:bg-[#F3EDE0]"
                        }`}
                      >
                        {s.name} ({s.rows.length})
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Mode 2: Paste Statements */}
        {mode === "paste" ? (
          <section className="rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="nx-awareness-paste"
                className="text-[15px] font-semibold text-[#1F241E]"
              >
                {isEn
                  ? "Enter one statement per line (optional: | True / | False)"
                  : "Nhập mỗi dòng một nhận định (có thể kèm: | Đúng hoặc | Sai)"}
              </label>
              <button
                type="button"
                onClick={() =>
                  setPasteInput(isEn ? SAMPLE_PASTE_EN : SAMPLE_PASTE_VI)
                }
                className="min-h-[38px] rounded-md border border-[#C6D8CB] bg-[#E7F1EA] px-3 text-xs font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
              >
                {isEn ? "Load 5 sample claims" : "Điền 5 câu mẫu"}
              </button>
            </div>
            <textarea
              id="nx-awareness-paste"
              rows={6}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder={
                isEn
                  ? "Example:\nMidday wilt definitely means witches' broom. | False\nSanitize shears between trees. | True"
                  : "Ví dụ:\nTrưa nắng lá non rủ nhẹ chắc chắn là bệnh chổi rồng. | Sai\nNên lau cồn khử trùng kéo cắt giữa các cây nhãn. | Đúng"
              }
              className="mt-3 w-full rounded-lg border border-[#D6CCBA] bg-[#FBF8F1] p-3 text-[15px] leading-relaxed text-[#1F241E] placeholder:text-[#7A8478] focus:border-[#24613A] focus:bg-white focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleEvaluatePaste}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#24613A] px-5 text-[15px] font-semibold text-white hover:bg-[#1B4B2C]"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>
                  {isEn
                    ? "Synthesize True / False Check"
                    : "Tổng hợp kiểm thử Đúng / Sai"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasteInput("");
                  setSummary(null);
                  setErrorText(null);
                }}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#E4DCCB] bg-white px-4 text-sm font-semibold text-[#3D463C] hover:bg-[#F3EDE0]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{isEn ? "Clear" : "Xóa"}</span>
              </button>
            </div>
          </section>
        ) : null}

        {/* Mode 3: Built-in True / False Awareness Quiz */}
        {mode === "quiz" ? (
          <section className="rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-[#1F241E]">
                  {isEn
                    ? "Quick Longan Awareness Check (10 statements)"
                    : "Tự kiểm tra nhận thức chăm nhãn (10 câu Đúng / Sai)"}
                </h3>
                <p className="mt-0.5 text-sm text-[#525B50]">
                  {isEn
                    ? `Answered ${quizScore.answered}/${quizScore.total}${quizScore.pct !== null ? ` · Correct: ${quizScore.correct}/${quizScore.answered} (${quizScore.pct}%)` : ""}`
                    : `Đã chọn ${quizScore.answered}/${quizScore.total}${quizScore.pct !== null ? ` · Đúng: ${quizScore.correct}/${quizScore.answered} (${quizScore.pct}%)` : ""}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleGradeQuiz}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#24613A] px-4 text-sm font-semibold text-white hover:bg-[#1B4B2C]"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>
                    {isEn ? "Synthesize report" : "Tổng hợp kết quả"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizAnswers({});
                    setSummary(null);
                  }}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-lg border border-[#E4DCCB] bg-white px-3.5 text-sm font-semibold text-[#3D463C] hover:bg-[#F3EDE0]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{isEn ? "Reset" : "Làm lại"}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {AWARENESS_QUIZ_BANK.map((q, idx) => {
                const picked = quizAnswers[q.id];
                const isRight = picked ? picked === q.expected : null;
                return (
                  <article
                    key={q.id}
                    className="rounded-xl border border-[#E4DCCB] bg-[#FBF8F1]/80 p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#24613A]">
                          {idx + 1}. {isEn ? q.topicEn : q.topicVi}
                        </p>
                        <p className="mt-1 text-[15px] leading-relaxed text-[#1F241E]">
                          {isEn ? q.statementEn : q.statementVi}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {(["true", "false"] as const).map((choice) => {
                          const active = picked === choice;
                          return (
                            <button
                              key={choice}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: choice,
                                }))
                              }
                              className={`min-h-[44px] min-w-[78px] rounded-lg border px-3 text-sm font-semibold transition-colors ${
                                active
                                  ? choice === "true"
                                    ? "border-[#24613A] bg-[#24613A] text-white"
                                    : "border-[#9E3528] bg-[#9E3528] text-white"
                                  : "border-[#D6CCBA] bg-white text-[#1F241E] hover:bg-[#F3EDE0]"
                              }`}
                            >
                              {choice === "true"
                                ? isEn
                                  ? "True"
                                  : "Đúng"
                                : isEn
                                  ? "False"
                                  : "Sai"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {picked ? (
                      <p
                        className={`mt-2.5 flex items-start gap-1.5 text-sm leading-relaxed ${
                          isRight ? "text-[#1B4B2C]" : "text-[#8C2D22]"
                        }`}
                      >
                        {isRight ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        )}
                        <span>{isEn ? q.explanationEn : q.explanationVi}</span>
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Error notice */}
        {errorText ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#E6B8B3] bg-[#FDECEA] p-4 text-sm text-[#7A2319]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{errorText}</span>
          </div>
        ) : null}

        {/* Synthesized True / False Summary Report */}
        {summary ? (
          <section className="rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-serif text-xl font-semibold text-[#1F241E]">
                  {isEn
                    ? "Synthesized Awareness Report"
                    : "Báo cáo tổng hợp kiểm thử nhận thức"}
                </h3>
                <p className="mt-1 text-[15px] text-[#3D463C]">
                  {isEn ? summary.synthesisEn : summary.synthesisVi}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextBlob(
                      formatAwarenessReportCsv(summary, language),
                      "nhan-xanh-kiem-thu-dung-sai.csv",
                      "text/csv;charset=utf-8"
                    )
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#24613A] bg-[#E7F1EA] px-3.5 text-sm font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
                >
                  <Download className="h-4 w-4" />
                  <span>{isEn ? "Export CSV" : "Tải báo cáo (.csv)"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextBlob(
                      formatAwarenessReportTxt(summary, language),
                      "nhan-xanh-kiem-thu-dung-sai.txt",
                      "text/plain;charset=utf-8"
                    )
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#E4DCCB] bg-white px-3.5 text-sm font-semibold text-[#1F241E] hover:bg-[#F3EDE0]"
                >
                  <Download className="h-4 w-4" />
                  <span>{isEn ? "Export TXT" : "Tải báo cáo (.txt)"}</span>
                </button>
              </div>
            </div>

            {/* Metric Cards */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] p-3">
                <p className="text-xs text-[#525B50]">
                  {isEn ? "Total" : "Tổng nhận định"}
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#1F241E] tabular-nums">
                  {summary.total}
                </p>
              </div>
              <div className="rounded-lg border border-[#C6D8CB] bg-[#E7F1EA]/70 p-3">
                <p className="text-xs text-[#1B4B2C]">
                  {isEn ? "True" : "Đúng"}
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#1B4B2C] tabular-nums">
                  {summary.trueCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E6B8B3] bg-[#FDECEA] p-3">
                <p className="text-xs text-[#8C2D22]">
                  {isEn ? "False" : "Sai"}
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#8C2D22] tabular-nums">
                  {summary.falseCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E8C98F] bg-[#FFF8E7] p-3">
                <p className="text-xs text-[#705116]">
                  {isEn ? "Needs check" : "Cần kiểm chứng"}
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#705116] tabular-nums">
                  {summary.needsCheckCount + summary.partialCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4DCCB] bg-white p-3">
                <p className="text-xs text-[#525B50]">
                  {summary.accuracyPct !== null
                    ? isEn
                      ? "Match rate"
                      : "Độ khớp đáp án"
                    : isEn
                      ? "Safety blocked"
                      : "Chặn an toàn"}
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#24613A] tabular-nums">
                  {summary.accuracyPct !== null
                    ? `${summary.accuracyPct}%`
                    : summary.safetyBlockedCount}
                </p>
              </div>
            </div>

            {/* Filter Buttons */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(
                [
                  ["all", isEn ? "All" : "Tất cả"],
                  ["true", isEn ? "True" : "Đúng"],
                  ["false", isEn ? "False" : "Sai"],
                  ["needs_check", isEn ? "Needs check" : "Cần kiểm chứng"],
                  ["safety_blocked", isEn ? "Safety blocked" : "Chặn an toàn"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVerdictFilter(key)}
                  className={`min-h-[38px] rounded-md border px-3 text-xs font-semibold ${
                    verdictFilter === key
                      ? "border-[#24613A] bg-[#24613A] text-white"
                      : "border-[#E4DCCB] bg-[#FBF8F1] text-[#3D463C] hover:bg-[#F3EDE0]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Detailed Rows */}
            <div className="mt-4 space-y-2.5">
              {filteredItems.map((item) => {
                const isTrue = item.verdict === "true";
                const isFalse = item.verdict === "false";
                const isBlocked = item.verdict === "safety_blocked";
                const badgeClass = isTrue
                  ? "bg-[#E7F1EA] text-[#1B4B2C] border-[#C6D8CB]"
                  : isFalse
                    ? "bg-[#FDECEA] text-[#8C2D22] border-[#E6B8B3]"
                    : isBlocked
                      ? "bg-[#FDECEA] text-[#7A2319] border-[#E6B8B3]"
                      : "bg-[#FFF8E7] text-[#705116] border-[#E8C98F]";

                return (
                  <article
                    key={item.id}
                    className="rounded-lg border border-[#E4DCCB] bg-[#FBF8F1]/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 text-[15px] font-medium text-[#1F241E]">
                        <span className="mr-1.5 font-mono text-xs text-[#6B756A]">
                          #{item.index}
                        </span>
                        {item.text}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
                      >
                        {isTrue ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : isFalse ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : isBlocked ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : (
                          <HelpCircle className="h-3.5 w-3.5" />
                        )}
                        {isEn ? item.verdictLabelEn : item.verdictLabelVi}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#3D463C]">
                      {isEn ? item.explanationEn : item.explanationVi}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6B756A]">
                      <span>{item.sourceRef}</span>
                      {item.expected !== null ? (
                        <span>
                          {isEn ? "Expected" : "Đáp án chuẩn"}:{" "}
                          {item.expected === "true"
                            ? isEn
                              ? "True"
                              : "Đúng"
                            : isEn
                              ? "False"
                              : "Sai"}{" "}
                          (
                          {item.isCorrectAgainstExpected
                            ? isEn
                              ? "Matched"
                              : "Khớp"
                            : isEn
                              ? "Mismatch"
                              : "Lệch"}
                          )
                        </span>
                      ) : null}
                      {item.userNote ? <span>{item.userNote}</span> : null}
                    </div>
                  </article>
                );
              })}
              {filteredItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-[#525B50]">
                  {isEn
                    ? "No items match this filter."
                    : "Không có mục nào khớp bộ lọc này."}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
