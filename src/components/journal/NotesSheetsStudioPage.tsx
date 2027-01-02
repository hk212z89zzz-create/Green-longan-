/**
 * Notes & Spreadsheets Studio (replaces True/False Lab).
 * Supports bilingual plain-text Notes, Excel-like multi-row/column Spreadsheets,
 * simplified "Tải tệp" import (.txt/.md/.csv/.tsv/.xlsx/.docx), TSV paste,
 * live numeric math (SUM, AVG, COUNT), and export/share (.xlsx, .csv, .txt, .md).
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import {
  Columns3,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Rows3,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  isLikelyImageFile,
  isSupportedDocumentFile,
  parseDocumentFile,
} from "@/src/lib/documentReader";
import type { AppLanguage } from "@/src/lib/storage";
import {
  exportOrShareWorkspaceDoc,
  loadWorkspaceDocuments,
  saveWorkspaceDocuments,
} from "@/src/lib/workspaceStorage";
import {
  MAX_SHEET_COLS,
  MAX_SHEET_ROWS,
  colIndexToLetters,
  computeColumnStats,
  computeSheetStats,
  createDocumentId,
  createEmptyNote,
  createEmptySheet,
  normalizeSheetDimensions,
  parseNumericCell,
  parseTsvClipboard,
  type ExportFormat,
  type NoteDocument,
  type SheetDocument,
  type WorkspaceDocument,
} from "@/src/shared/workspaceDocs";

export type WorkspaceStudioMode = "notes" | "sheets";

interface NotesSheetsStudioPageProps {
  language: AppLanguage;
  mode?: WorkspaceStudioMode;
  onForwardImageToChat?: (file: File) => void;
  onSwitchMode?: (target: WorkspaceStudioMode) => void;
}

function formatShortTime(iso: string, isEn: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(isEn ? "en-US" : "vi-VN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatStatNumber(val: number): string {
  if (Number.isInteger(val)) return val.toLocaleString("en-US");
  return val.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function NotesSheetsStudioPage({
  language,
  mode = "notes",
  onForwardImageToChat,
  onSwitchMode,
}: NotesSheetsStudioPageProps) {
  const isEn = language === "en";
  const isSheetsMode = mode === "sheets";
  const [docs, setDocs] = useState<WorkspaceDocument[]>(() =>
    loadWorkspaceDocuments(language)
  );
  const [activeId, setActiveId] = useState<string>(() => {
    const initial = loadWorkspaceDocuments(language);
    const match = initial.find((d) =>
      mode === "sheets" ? d.kind === "sheet" : d.kind === "note"
    );
    return match?.id ?? initial[0]?.id ?? "";
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedCol, setSelectedCol] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveWorkspaceDocuments(docs);
  }, [docs]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [exportMenuOpen]);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const modeDocs = useMemo(
    () =>
      docs.filter((d) => (isSheetsMode ? d.kind === "sheet" : d.kind === "note")),
    [docs, isSheetsMode]
  );

  const activeDoc = useMemo(
    () => modeDocs.find((d) => d.id === activeId) ?? modeDocs[0] ?? null,
    [modeDocs, activeId]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return modeDocs;
    return modeDocs.filter((d) => {
      if (d.title.toLowerCase().includes(q)) return true;
      if (d.kind === "note") return d.content.toLowerCase().includes(q);
      return (
        d.columns.some((c) => c.toLowerCase().includes(q)) ||
        d.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))
      );
    });
  }, [modeDocs, searchQuery]);

  const updateDoc = (docId: string, updater: (doc: WorkspaceDocument) => WorkspaceDocument) => {
    setDocs((prev) =>
      prev.map((d) => (d.id === docId ? { ...updater(d), updatedAt: new Date().toISOString() } : d))
    );
  };

  const handleCreateNote = () => {
    const next = createEmptyNote(language);
    setDocs((prev) => [next, ...prev]);
    setActiveId(next.id);
    setSelectedCol(null);
    setMobileListOpen(false);
  };

  const handleCreateSheet = () => {
    const next = createEmptySheet(language);
    setDocs((prev) => [next, ...prev]);
    setActiveId(next.id);
    setSelectedCol(null);
    setMobileListOpen(false);
  };

  const handleDuplicateActive = () => {
    if (!activeDoc) return;
    const copy: WorkspaceDocument =
      activeDoc.kind === "note"
        ? {
            ...activeDoc,
            id: createDocumentId("note"),
            title: `${activeDoc.title} (${isEn ? "copy" : "bản sao"})`,
            updatedAt: new Date().toISOString(),
          }
        : {
            ...activeDoc,
            id: createDocumentId("sheet"),
            title: `${activeDoc.title} (${isEn ? "copy" : "bản sao"})`,
            columns: [...activeDoc.columns],
            rows: activeDoc.rows.map((r) => [...r]),
            updatedAt: new Date().toISOString(),
          };
    setDocs((prev) => [copy, ...prev]);
    setActiveId(copy.id);
    setStatusNotice({
      tone: "ok",
      text: isEn ? "Created a copy." : "Đã tạo bản sao.",
    });
  };

  const handleDeleteDoc = (docId: string) => {
    setDocs((prev) => {
      const remaining = prev.filter((d) => d.id !== docId);
      if (activeId === docId) {
        setActiveId(remaining[0]?.id ?? "");
      }
      return remaining;
    });
    setConfirmDeleteId(null);
    setSelectedCol(null);
  };

  const handleUploadFile = async (file: File) => {
    setPendingImageFile(null);
    if (isLikelyImageFile(file)) {
      setPendingImageFile(file);
      return;
    }
    if (!isSupportedDocumentFile(file)) {
      setStatusNotice({
        tone: "error",
        text: isEn
          ? `Unsupported file (${file.name}). Please choose .txt, .md, .csv, .tsv, .xlsx, or .docx.`
          : `Định dạng chưa hỗ trợ (${file.name}). Bạn hãy chọn .txt, .md, .csv, .tsv, .xlsx hoặc .docx.`,
      });
      return;
    }
    setBusy(true);
    try {
      const parsed = await parseDocumentFile(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || file.name;
      if (
        (parsed.kind === "csv" || parsed.kind === "tsv" || parsed.kind === "xlsx") &&
        parsed.sheets.length > 0 &&
        parsed.sheets[0] &&
        parsed.sheets[0].rows.length > 0
      ) {
        const firstSheet = parsed.sheets[0];
        const rawRows = firstSheet.rows.map((r) => Array.from(r));
        const headerRow = rawRows[0] ?? [];
        const bodyRows = rawRows.slice(1);
        const imported: SheetDocument = normalizeSheetDimensions({
          id: createDocumentId("sheet"),
          kind: "sheet",
          title: baseTitle,
          columns:
            headerRow.length > 0
              ? headerRow.map((h, i) => h || colIndexToLetters(i))
              : [isEn ? "Column A" : "Cột A"],
          rows: bodyRows.length > 0 ? bodyRows : [[""]],
          updatedAt: new Date().toISOString(),
        });
        setDocs((prev) => [imported, ...prev]);
        setActiveId(imported.id);
        setSelectedCol(null);
        setMobileListOpen(false);
        if (!isSheetsMode && onSwitchMode) {
          onSwitchMode("sheets");
          return;
        }
        setStatusNotice({
          tone: "ok",
          text: isEn
            ? `Imported spreadsheet "${file.name}".`
            : `Đã mở bảng tính "${file.name}".`,
        });
      } else {
        const imported: NoteDocument = {
          id: createDocumentId("note"),
          kind: "note",
          title: baseTitle,
          content: parsed.text || "",
          updatedAt: new Date().toISOString(),
        };
        setDocs((prev) => [imported, ...prev]);
        setActiveId(imported.id);
        setSelectedCol(null);
        setMobileListOpen(false);
        if (isSheetsMode && onSwitchMode) {
          onSwitchMode("notes");
          return;
        }
        setStatusNotice({
          tone: "ok",
          text: isEn
            ? `Imported note "${file.name}".`
            : `Đã mở ghi chú "${file.name}".`,
        });
      }
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? "Could not read this file."
              : "Chưa đọc được tệp này.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (format: ExportFormat, mode: "download" | "share") => {
    if (!activeDoc || busy) return;
    setBusy(true);
    setExportMenuOpen(false);
    try {
      const res = await exportOrShareWorkspaceDoc(activeDoc, format, mode);
      if (res.method === "cancelled") return;
      setStatusNotice({
        tone: "ok",
        text:
          res.method === "shared"
            ? isEn
              ? `Opened share dialog for ${res.fileName}.`
              : `Đã mở chia sẻ tệp ${res.fileName}.`
            : isEn
              ? `Downloaded ${res.fileName}.`
              : `Đã tải xuống ${res.fileName}.`,
      });
    } catch {
      setStatusNotice({
        tone: "error",
        text: isEn
          ? "Could not export this file right now."
          : "Chưa xuất được tệp lúc này.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSheetCellChange = (rIdx: number, cIdx: number, value: string) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      const nextRows = d.rows.map((row, i) =>
        i === rIdx ? row.map((cell, j) => (j === cIdx ? value : cell)) : row
      );
      return { ...d, rows: nextRows };
    });
  };

  const handleSheetHeaderChange = (cIdx: number, value: string) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      return {
        ...d,
        columns: d.columns.map((c, i) => (i === cIdx ? value : c)),
      };
    });
  };

  const handleAddRow = () => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    if (activeDoc.rows.length >= MAX_SHEET_ROWS) return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      return {
        ...d,
        rows: [...d.rows, Array.from({ length: d.columns.length }, () => "")],
      };
    });
  };

  const handleDeleteRow = (rIdx: number) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    if (activeDoc.rows.length <= 1) return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      return { ...d, rows: d.rows.filter((_, i) => i !== rIdx) };
    });
  };

  const handleAddColumn = () => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    if (activeDoc.columns.length >= MAX_SHEET_COLS) return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      const nextIdx = d.columns.length;
      const colLabel = isEn
        ? `Column ${colIndexToLetters(nextIdx)}`
        : `Cột ${colIndexToLetters(nextIdx)}`;
      return {
        ...d,
        columns: [...d.columns, colLabel],
        rows: d.rows.map((r) => [...r, ""]),
      };
    });
  };

  const handleDeleteColumn = (cIdx: number) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    if (activeDoc.columns.length <= 1) return;
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      return {
        ...d,
        columns: d.columns.filter((_, i) => i !== cIdx),
        rows: d.rows.map((r) => r.filter((_, i) => i !== cIdx)),
      };
    });
    setSelectedCol(null);
  };

  const handleCellPaste = (
    e: ClipboardEvent<HTMLInputElement>,
    startRow: number,
    startCol: number
  ) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    const raw = e.clipboardData.getData("text/plain");
    if (!raw || (!raw.includes("\t") && !raw.includes("\n"))) return;
    e.preventDefault();
    const matrix = parseTsvClipboard(raw);
    updateDoc(activeDoc.id, (d) => {
      if (d.kind !== "sheet") return d;
      const neededRows = Math.min(MAX_SHEET_ROWS, Math.max(d.rows.length, startRow + matrix.length));
      const maxPasteCols = Math.max(...matrix.map((m) => m.length), 1);
      const neededCols = Math.min(MAX_SHEET_COLS, Math.max(d.columns.length, startCol + maxPasteCols));

      const nextCols = [...d.columns];
      while (nextCols.length < neededCols) {
        nextCols.push(
          isEn
            ? `Column ${colIndexToLetters(nextCols.length)}`
            : `Cột ${colIndexToLetters(nextCols.length)}`
        );
      }
      const nextRows = d.rows.map((r) => {
        const padded = [...r];
        while (padded.length < neededCols) padded.push("");
        return padded;
      });
      while (nextRows.length < neededRows) {
        nextRows.push(Array.from({ length: neededCols }, () => ""));
      }

      for (let r = 0; r < matrix.length; r += 1) {
        const targetR = startRow + r;
        if (targetR >= MAX_SHEET_ROWS) break;
        const srcRow = matrix[r] ?? [];
        for (let c = 0; c < srcRow.length; c += 1) {
          const targetC = startCol + c;
          if (targetC >= MAX_SHEET_COLS) break;
          const rowRef = nextRows[targetR];
          if (rowRef) rowRef[targetC] = srcRow[c] ?? "";
        }
      }
      return { ...d, columns: nextCols, rows: nextRows };
    });
    setStatusNotice({
      tone: "ok",
      text: isEn ? "Pasted table cells." : "Đã dán dữ liệu bảng.",
    });
  };

  const handleCellKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (!activeDoc || activeDoc.kind !== "sheet") return;
    let nextR = rIdx;
    let nextC = cIdx;
    if (e.key === "ArrowDown" || e.key === "Enter") {
      nextR = Math.min(activeDoc.rows.length - 1, rIdx + 1);
    } else if (e.key === "ArrowUp") {
      nextR = Math.max(0, rIdx - 1);
    } else {
      return;
    }
    if (nextR !== rIdx || nextC !== cIdx) {
      e.preventDefault();
      const target = document.querySelector<HTMLInputElement>(
        `[data-sheet-cell="${nextR}-${nextC}"]`
      );
      target?.focus();
    }
  };

  const insertNoteTemplate = (template: "inspect" | "prune") => {
    if (!activeDoc || activeDoc.kind !== "note") return;
    const today = new Date().toLocaleDateString(isEn ? "en-US" : "vi-VN");
    const block =
      template === "inspect"
        ? isEn
          ? `\n\n--- Inspection ${today} ---\nPlot: \nLeaf condition: \nAction / follow-up: `
          : `\n\n--- Kiểm tra ngày ${today} ---\nHàng / Lô cây: \nTình trạng đọt non: \nViệc cần theo dõi: `
        : isEn
          ? `\n\n--- Pruning log ${today} ---\nTrees pruned: \nTools cleaned: Yes / No\nNotes: `
          : `\n\n--- Lịch tỉa cành ${today} ---\nSố cây đã tỉa: \nVệ sinh kéo cắt: Có / Chưa\nGhi chú: `;
    updateDoc(activeDoc.id, (d) =>
      d.kind === "note" ? { ...d, content: `${d.content}${block}`.trimStart() } : d
    );
  };

  const noteWordCount = useMemo(() => {
    if (!activeDoc || activeDoc.kind !== "note") return 0;
    const trimmed = activeDoc.content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [activeDoc]);

  const sheetSummary = useMemo(() => {
    if (!activeDoc || activeDoc.kind !== "sheet") return null;
    return computeSheetStats(activeDoc);
  }, [activeDoc]);

  const selectedColSummary = useMemo(() => {
    if (!activeDoc || activeDoc.kind !== "sheet" || selectedCol === null) {
      return null;
    }
    if (selectedCol < 0 || selectedCol >= activeDoc.columns.length) return null;
    return {
      colLabel: activeDoc.columns[selectedCol] || colIndexToLetters(selectedCol),
      stats: computeColumnStats(activeDoc, selectedCol),
    };
  }, [activeDoc, selectedCol]);

  const renderDocList = () => (
    <div className="flex h-full min-h-0 flex-col bg-[#FBF8F1]">
      <div className="space-y-2 border-b border-[#E4DCCB] p-2.5">
        <div className="flex items-center gap-1.5">
          {!isSheetsMode ? (
            <button
              type="button"
              data-testid="new-note-btn"
              onClick={handleCreateNote}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-md border border-[#E4DCCB] bg-white px-2.5 text-xs font-semibold text-[#1F241E] transition-colors hover:border-[#24613A] hover:text-[#1B4B2C] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#24613A]" />
              <span>{isEn ? "New Note (Word)" : "Tạo ghi chú mới"}</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="new-sheet-btn"
              onClick={handleCreateSheet}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-md border border-[#E4DCCB] bg-white px-2.5 text-xs font-semibold text-[#1F241E] transition-colors hover:border-[#24613A] hover:text-[#1B4B2C] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#24613A]" />
              <span>{isEn ? "New Sheet (Excel)" : "Tạo bảng tính mới"}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="studio-upload-btn"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md border border-[#24613A] bg-[#E7F1EA] px-3 text-xs font-semibold text-[#1B4B2C] transition-colors hover:bg-[#24613A] hover:text-white disabled:opacity-60 whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span>{isEn ? "Upload file" : "Tải tệp"}</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B756A]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isSheetsMode
                ? isEn
                  ? "Search spreadsheets…"
                  : "Tìm bảng tính…"
                : isEn
                  ? "Search notes…"
                  : "Tìm ghi chú…"
            }
            aria-label={isEn ? "Search documents" : "Tìm tài liệu"}
            className="min-h-[34px] w-full rounded-md border border-[#E4DCCB] bg-white pl-8 pr-2.5 text-xs text-[#1F241E] placeholder:text-[#6B756A] focus:border-[#24613A] focus:outline-none"
          />
        </div>
      </div>

      <div className="nx-scroll-touch min-h-0 flex-1 overflow-y-auto divide-y divide-[#EFE8DA]">
        {filteredDocs.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#525B50]">
            {isEn ? "No matching files yet." : "Chưa có tệp phù hợp."}
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const active = doc.id === activeDoc?.id;
            const meta =
              doc.kind === "sheet"
                ? isEn
                  ? `Sheet · ${doc.rows.length}×${doc.columns.length}`
                  : `Bảng · ${doc.rows.length}×${doc.columns.length}`
                : isEn
                  ? "Note"
                  : "Ghi chú";
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setActiveId(doc.id);
                  setSelectedCol(null);
                  setConfirmDeleteId(null);
                  setMobileListOpen(false);
                }}
                className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors ${
                  active ? "bg-[#E7F1EA]/90 text-[#15241A]" : "hover:bg-white"
                }`}
              >
                {doc.kind === "sheet" ? (
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#24613A]" />
                ) : (
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#525B50]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#1F241E]">
                    {doc.title || (isEn ? "Untitled" : "Không tên")}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6B756A] tabular-nums">
                    <span>{meta}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">
                      {formatShortTime(doc.updatedAt, isEn)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="nx-times-roman flex min-h-0 min-w-0 flex-1 flex-col bg-white md:flex-row">
      <input
        ref={fileInputRef}
        type="file"
        aria-label={isEn ? "Upload file" : "Tải tệp"}
        accept=".txt,.md,.csv,.tsv,.xlsx,.xls,.docx,image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) void handleUploadFile(picked);
        }}
      />

      {/* Desktop Left File List */}
      <aside
        aria-label={
          isSheetsMode
            ? isEn
              ? "Saved spreadsheets"
              : "Danh sách bảng tính"
            : isEn
              ? "Saved notes"
              : "Danh sách ghi chú"
        }
        className="hidden h-full w-[228px] shrink-0 flex-col border-r border-[#E4DCCB] md:flex lg:w-[244px]"
      >
        {renderDocList()}
      </aside>

      {/* Mobile Drawer File List */}
      {mobileListOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-[#1F241E]/40 md:hidden"
          onClick={() => setMobileListOpen(false)}
        >
          <div
            className="nx-drawer-in flex h-full w-[272px] max-w-[85vw] flex-col border-r border-[#E4DCCB] bg-[#FBF8F1]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-11 items-center justify-between border-b border-[#E4DCCB] px-3">
              <span className="text-xs font-semibold text-[#1F241E]">
                {isSheetsMode
                  ? isEn
                    ? "Spreadsheets"
                    : "Bảng tính"
                  : isEn
                    ? "Notes Editor"
                    : "Soạn thảo Ghi chú"}
              </span>
              <button
                type="button"
                aria-label={isEn ? "Close list" : "Đóng danh sách"}
                onClick={() => setMobileListOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{renderDocList()}</div>
          </div>
        </div>
      ) : null}

      {/* Main Editor Canvas */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
        {/* Compact Editor Toolbar */}
        <div className="flex shrink-0 flex-col gap-2 border-b border-[#E4DCCB] bg-[#FBF8F1]/60 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileListOpen(true)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-[#E4DCCB] bg-white px-2 text-xs font-medium text-[#1F241E] md:hidden whitespace-nowrap"
            >
              {isSheetsMode ? (
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#24613A]" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-[#24613A]" />
              )}
              <span>{isEn ? `Files (${modeDocs.length})` : `Tệp (${modeDocs.length})`}</span>
            </button>

            {activeDoc ? (
              <input
                type="text"
                value={activeDoc.title}
                onChange={(e) =>
                  updateDoc(activeDoc.id, (d) => ({ ...d, title: e.target.value }))
                }
                aria-label={isEn ? "Document title" : "Tiêu đề tài liệu"}
                placeholder={
                  isSheetsMode
                    ? isEn
                      ? "Spreadsheet title…"
                      : "Tên bảng tính…"
                    : isEn
                      ? "Note title…"
                      : "Tiêu đề ghi chú…"
                }
                className="min-h-[34px] min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-base font-semibold text-[#1F241E] focus:border-[#E4DCCB] focus:bg-white focus:outline-none sm:text-lg"
              />
            ) : (
              <span className="text-sm font-medium text-[#525B50]">
                {isSheetsMode
                  ? isEn
                    ? "Spreadsheets"
                    : "Bảng tính"
                  : isEn
                    ? "Notes"
                    : "Ghi chú"}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1.5">
            {activeDoc ? (
              <>
                <button
                  type="button"
                  onClick={handleDuplicateActive}
                  title={isEn ? "Duplicate" : "Nhân bản"}
                  aria-label={isEn ? "Duplicate file" : "Nhân bản tệp"}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E4DCCB] bg-white text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
                >
                  <Copy className="h-4 w-4" />
                </button>

                {confirmDeleteId === activeDoc.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(activeDoc.id)}
                      className="min-h-[34px] rounded-md bg-[#A63A2B] px-2.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
                    >
                      {isEn ? "Delete" : "Xóa"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[34px] rounded-md border border-[#E4DCCB] bg-white px-2 text-xs text-[#525B50] whitespace-nowrap"
                    >
                      {isEn ? "Cancel" : "Hủy"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeDoc.id)}
                    title={isEn ? "Delete" : "Xóa"}
                    aria-label={isEn ? "Delete file" : "Xóa tệp"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E4DCCB] bg-white text-[#525B50] hover:border-[#E2B9B2] hover:bg-[#FBEAE7] hover:text-[#A63A2B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}

                <div ref={exportMenuRef} className="relative">
                  <button
                    type="button"
                    data-testid="studio-export-btn"
                    onClick={() => setExportMenuOpen((prev) => !prev)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#24613A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B2C] whitespace-nowrap shrink-0"
                  >
                    <Share2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{isEn ? "Export & Share" : "Xuất & Chia sẻ"}</span>
                  </button>

                  {exportMenuOpen ? (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-lg border border-[#E4DCCB] bg-white p-1.5 text-xs shadow-lg"
                    >
                      <div className="px-2 py-1 text-[11px] font-semibold text-[#525B50]">
                        {isEn ? "Share via device" : "Chia sẻ qua thiết bị"}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          void handleExport(
                            activeDoc.kind === "sheet" ? "xlsx" : "doc",
                            "share"
                          )
                        }
                        className="flex min-h-[36px] w-full items-center gap-2 rounded-md px-2.5 text-left font-medium text-[#1B4B2C] hover:bg-[#E7F1EA]"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {activeDoc.kind === "sheet"
                            ? isEn
                              ? "Share Excel (.xlsx)"
                              : "Chia sẻ Excel (.xlsx)"
                            : isEn
                              ? "Share Word (.doc)"
                              : "Chia sẻ Word (.doc)"}
                        </span>
                      </button>

                      <div className="my-1 border-t border-[#EFE8DA]" />
                      <div className="px-2 py-1 text-[11px] font-semibold text-[#525B50]">
                        {isEn ? "Download file" : "Tải tệp về máy"}
                      </div>
                      {(activeDoc.kind === "sheet"
                        ? ([
                            { id: "xlsx" as const, label: "Excel (.xlsx)" },
                            { id: "csv" as const, label: "CSV (.csv)" },
                            { id: "doc" as const, label: "Word (.doc)" },
                            { id: "md" as const, label: "Markdown (.md)" },
                            { id: "txt" as const, label: "Text (.txt)" },
                          ] as const)
                        : ([
                            { id: "doc" as const, label: "Word (.doc)" },
                            { id: "txt" as const, label: "Text (.txt)" },
                            { id: "md" as const, label: "Markdown (.md)" },
                          ] as const)
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          role="menuitem"
                          onClick={() => void handleExport(fmt.id, "download")}
                          className="flex min-h-[34px] w-full items-center gap-2 rounded-md px-2.5 text-left text-[#1F241E] hover:bg-[#F3EDE0]"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0 text-[#525B50]" />
                          <span>{fmt.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* Inline notices */}
        {statusNotice ? (
          <div
            role="status"
            className={`flex shrink-0 items-center justify-between border-b px-3 py-1.5 text-xs sm:px-4 ${
              statusNotice.tone === "error"
                ? "border-[#E2B9B2] bg-[#FBEAE7] text-[#7A271C]"
                : "border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C]"
            }`}
          >
            <span>{statusNotice.text}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              aria-label={isEn ? "Dismiss notice" : "Ẩn thông báo"}
              className="p-0.5 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {pendingImageFile ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E4DCCB] bg-[#FBF0DF] px-3 py-2 text-xs text-[#783808] sm:px-4">
            <span>
              {isEn
                ? `"${pendingImageFile.name}" is an image file. Would you like to check it with the leaf photo scanner?`
                : `"${pendingImageFile.name}" là tệp ảnh. Bạn muốn chuyển sang Trợ lý AI để kiểm tra lá không?`}
            </span>
            <div className="flex items-center gap-1.5">
              {onForwardImageToChat ? (
                <button
                  type="button"
                  onClick={() => {
                    const imgFile = pendingImageFile;
                    setPendingImageFile(null);
                    onForwardImageToChat(imgFile);
                  }}
                  className="min-h-[32px] rounded-md bg-[#24613A] px-2.5 text-xs font-semibold text-white hover:bg-[#1B4B2C] whitespace-nowrap"
                >
                  {isEn ? "Check leaf photo" : "Kiểm tra ảnh lá"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPendingImageFile(null)}
                className="min-h-[32px] rounded-md border border-[#D9A760] bg-white px-2 text-xs font-medium text-[#783808] whitespace-nowrap"
              >
                {isEn ? "Close" : "Đóng"}
              </button>
            </div>
          </div>
        ) : null}

        {/* Empty state */}
        {!activeDoc ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            {isSheetsMode ? (
              <FileSpreadsheet className="h-8 w-8 text-[#24613A]" />
            ) : (
              <FileText className="h-8 w-8 text-[#24613A]" />
            )}
            <h2 className="mt-3 text-lg font-semibold text-[#1F241E]">
              {isSheetsMode
                ? isEn
                  ? "Create a new spreadsheet"
                  : "Tạo bảng tính mới"
                : isEn
                  ? "Create a new note"
                  : "Tạo ghi chú mới"}
            </h2>
            <p className="mt-1 max-w-sm text-xs text-[#525B50]">
              {isSheetsMode
                ? isEn
                  ? "Track yields, trees, and rows in Times New Roman, then export or share as .xlsx or .csv."
                  : "Theo dõi sản lượng, số cây bằng Times New Roman, rồi xuất hoặc chia sẻ thành .xlsx hoặc .csv."
                : isEn
                  ? "Write orchard observations in Times New Roman, then export or share as Word (.doc), .txt, or .md."
                  : "Soạn ghi chú vườn nhãn bằng Times New Roman, rồi xuất hoặc chia sẻ thành Word (.doc), .txt hoặc .md."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {!isSheetsMode ? (
                <button
                  type="button"
                  onClick={handleCreateNote}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#24613A] px-4 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                >
                  <FileText className="h-4 w-4" />
                  <span>{isEn ? "New Note" : "Ghi chú mới"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateSheet}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#24613A] px-4 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{isEn ? "New Spreadsheet" : "Bảng tính mới"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#24613A] bg-[#E7F1EA] px-4 text-xs font-semibold text-[#1B4B2C]"
              >
                <Upload className="h-4 w-4" />
                <span>{isEn ? "Upload file" : "Tải tệp"}</span>
              </button>
            </div>
          </div>
        ) : activeDoc.kind === "note" ? (
          /* NOTE EDITOR (Word-like Times New Roman 16px) */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DA] px-3 py-1.5 text-xs sm:px-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#6B756A]">
                  {isEn ? "Quick insert:" : "Chèn nhanh:"}
                </span>
                <button
                  type="button"
                  onClick={() => insertNoteTemplate("inspect")}
                  className="rounded border border-[#E4DCCB] bg-[#FBF8F1] px-2 py-1 text-[11px] font-medium text-[#1F241E] hover:border-[#24613A]"
                >
                  {isEn ? "Inspection log" : "Mẫu kiểm tra"}
                </button>
                <button
                  type="button"
                  onClick={() => insertNoteTemplate("prune")}
                  className="rounded border border-[#E4DCCB] bg-[#FBF8F1] px-2 py-1 text-[11px] font-medium text-[#1F241E] hover:border-[#24613A]"
                >
                  {isEn ? "Pruning log" : "Mẫu tỉa cành"}
                </button>
              </div>
              <span className="text-[11px] text-[#6B756A]">
                Times New Roman
              </span>
            </div>

            <textarea
              value={activeDoc.content}
              onChange={(e) =>
                updateDoc(activeDoc.id, (d) =>
                  d.kind === "note" ? { ...d, content: e.target.value } : d
                )
              }
              placeholder={
                isEn
                  ? "Write orchard observations, reminders, or meeting notes…"
                  : "Nhập ghi chú vườn nhãn, lịch chăm sóc hoặc nhận xét thực địa…"
              }
              className="nx-scroll-touch min-h-0 w-full flex-1 resize-none border-0 bg-white p-4 text-[15px] leading-relaxed text-[#1F241E] placeholder:text-[#848E82] focus:outline-none sm:p-6 sm:text-[16px]"
            />

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E4DCCB] bg-[#FBF8F1] py-1.5 pl-3 pr-20 text-[11px] text-[#525B50] sm:pl-4 md:pr-20 tabular-nums">
              <span>
                {isEn
                  ? `${noteWordCount} words · ${activeDoc.content.length} chars`
                  : `${noteWordCount} từ · ${activeDoc.content.length} ký tự`}
              </span>
              <span>
                {isEn ? "Saved locally" : "Tự lưu trên máy"} ·{" "}
                {formatShortTime(activeDoc.updatedAt, isEn)}
              </span>
            </div>
          </div>
        ) : (
          /* SPREADSHEET GRID */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DA] px-3 py-1.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="sheet-add-row-btn"
                  onClick={handleAddRow}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[#E4DCCB] bg-white px-2.5 text-xs font-medium text-[#1F241E] hover:border-[#24613A] whitespace-nowrap"
                >
                  <Rows3 className="h-3.5 w-3.5 text-[#24613A]" />
                  <span>{isEn ? "+ Row" : "+ Dòng"}</span>
                </button>
                <button
                  type="button"
                  data-testid="sheet-add-col-btn"
                  onClick={handleAddColumn}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[#E4DCCB] bg-white px-2.5 text-xs font-medium text-[#1F241E] hover:border-[#24613A] whitespace-nowrap"
                >
                  <Columns3 className="h-3.5 w-3.5 text-[#24613A]" />
                  <span>{isEn ? "+ Column" : "+ Cột"}</span>
                </button>
                {selectedCol !== null && activeDoc.columns.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteColumn(selectedCol)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[#E2B9B2] bg-[#FBEAE7] px-2 text-xs font-medium text-[#A63A2B] whitespace-nowrap"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>
                      {isEn
                        ? `Remove col ${colIndexToLetters(selectedCol)}`
                        : `Xóa cột ${colIndexToLetters(selectedCol)}`}
                    </span>
                  </button>
                ) : null}
              </div>

              <span className="text-[11px] text-[#6B756A]">
                {isEn
                  ? "Tip: Paste straight from Excel / Sheets"
                  : "Mẹo: Có thể dán trực tiếp từ Excel / Sheets"}
              </span>
            </div>

            <div className="nx-scroll-touch min-h-0 flex-1 overflow-auto bg-white">
              <table
                className={`border-collapse text-xs sm:text-sm ${
                  activeDoc.columns.length > 6
                    ? "w-max min-w-full"
                    : "w-full min-w-[580px] table-fixed"
                }`}
              >
                <thead className="sticky top-0 z-10 bg-[#F3EDE0]">
                  <tr>
                    <th className="sticky left-0 z-20 w-9 border-b border-r border-[#DDD5C5] bg-[#F3EDE0] px-1 py-1.5 text-center font-mono text-[11px] font-semibold text-[#525B50]">
                      #
                    </th>
                    {activeDoc.columns.map((col, cIdx) => {
                      const isColSelected = selectedCol === cIdx;
                      return (
                        <th
                          key={cIdx}
                          className={`border-b border-r border-[#DDD5C5] p-0 text-left font-normal ${
                            isColSelected ? "bg-[#E7F1EA]" : "bg-[#F3EDE0]"
                          }`}
                        >
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCol((prev) =>
                                  prev === cIdx ? null : cIdx
                                )
                              }
                              title={isEn ? "Select column stats" : "Xem thống kê cột"}
                              className="shrink-0 px-1.5 py-1.5 font-mono text-[10px] font-semibold text-[#525B50] hover:text-[#1B4B2C]"
                            >
                              {colIndexToLetters(cIdx)}
                            </button>
                            <input
                              type="text"
                              value={col}
                              onFocus={() => setSelectedCol(cIdx)}
                              onChange={(e) =>
                                handleSheetHeaderChange(cIdx, e.target.value)
                              }
                              aria-label={
                                isEn
                                  ? `Column ${colIndexToLetters(cIdx)} header`
                                  : `Tiêu đề cột ${colIndexToLetters(cIdx)}`
                              }
                              className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-xs font-semibold text-[#1F241E] focus:bg-white focus:outline-none"
                            />
                          </div>
                        </th>
                      );
                    })}
                    <th className="w-8 border-b border-[#DDD5C5] bg-[#F3EDE0]" />
                  </tr>
                </thead>
                <tbody>
                  {activeDoc.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="group hover:bg-[#FBF8F1]/65">
                      <td className="sticky left-0 z-10 border-b border-r border-[#E4DCCB] bg-[#FBF8F1] px-1.5 py-0 text-center font-mono text-[11px] text-[#6B756A] tabular-nums">
                        {rIdx + 1}
                      </td>
                      {activeDoc.columns.map((_, cIdx) => {
                        const cellVal = row[cIdx] ?? "";
                        const isNumeric = parseNumericCell(cellVal) !== null;
                        return (
                          <td
                            key={cIdx}
                            className={`border-b border-r border-[#E4DCCB] p-0 ${
                              selectedCol === cIdx ? "bg-[#E7F1EA]/25" : ""
                            }`}
                          >
                            <input
                              type="text"
                              data-sheet-cell={`${rIdx}-${cIdx}`}
                              value={cellVal}
                              onFocus={() => setSelectedCol(cIdx)}
                              onPaste={(e) => handleCellPaste(e, rIdx, cIdx)}
                              onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                              onChange={(e) =>
                                handleSheetCellChange(rIdx, cIdx, e.target.value)
                              }
                              aria-label={`${colIndexToLetters(cIdx)}${rIdx + 1}`}
                              className={`h-9 w-full bg-transparent px-2 text-xs text-[#1F241E] focus:bg-white focus:outline-2 focus:-outline-offset-2 focus:outline-[#24613A] sm:h-9 sm:text-[13px] ${
                                isNumeric ? "text-right font-mono tabular-nums" : "text-left"
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="border-b border-[#E4DCCB] p-0 text-center">
                        {activeDoc.rows.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(rIdx)}
                            aria-label={
                              isEn ? `Delete row ${rIdx + 1}` : `Xóa dòng ${rIdx + 1}`
                            }
                            className="inline-flex h-8 w-8 items-center justify-center text-[#848E82] opacity-60 hover:text-[#A63A2B] hover:opacity-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#E4DCCB] bg-[#FBF8F1] py-1.5 pl-3 pr-20 text-[11px] text-[#525B50] sm:pl-4 md:pr-20 tabular-nums">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {selectedColSummary && selectedColSummary.stats.numericCount > 0 ? (
                  <>
                    <span className="font-semibold text-[#1B4B2C]">
                      {selectedColSummary.colLabel}:
                    </span>
                    <span>
                      SUM {formatStatNumber(selectedColSummary.stats.sum)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      AVG{" "}
                      {formatStatNumber(selectedColSummary.stats.avg ?? 0)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      COUNT {selectedColSummary.stats.numericCount}
                    </span>
                  </>
                ) : sheetSummary && sheetSummary.numericCount > 0 ? (
                  <>
                    <span>
                      {isEn ? "All numeric cells:" : "Các ô số:"}
                    </span>
                    <span>SUM {formatStatNumber(sheetSummary.sum)}</span>
                    <span aria-hidden="true">·</span>
                    <span>AVG {formatStatNumber(sheetSummary.avg ?? 0)}</span>
                    <span aria-hidden="true">·</span>
                    <span>COUNT {sheetSummary.numericCount}</span>
                  </>
                ) : (
                  <span>
                    {isEn
                      ? `${activeDoc.rows.length} rows × ${activeDoc.columns.length} cols`
                      : `${activeDoc.rows.length} dòng × ${activeDoc.columns.length} cột`}
                  </span>
                )}
              </div>
              <span>
                {isEn ? "Saved locally" : "Tự lưu trên máy"} ·{" "}
                {formatShortTime(activeDoc.updatedAt, isEn)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
