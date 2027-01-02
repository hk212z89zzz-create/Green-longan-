/**
 * Pure domain helpers for Nhãn Xanh Workspace Studio (Notes & Spreadsheets)
 * and adaptive UI scaling (Auto + 85%–115%).
 *
 * Security: All CSV/XLSX formula triggers (=, +, -, @, including leading whitespace)
 * are neutralized when exporting or sharing user-entered text.
 */

import { neutralizeCsvCell } from "./awarenessEvaluator.ts";

export type UiScalePreset = "auto" | 85 | 95 | 100 | 105 | 115;

export const UI_SCALE_OPTIONS: readonly UiScalePreset[] = [
  "auto",
  85,
  95,
  100,
  105,
  115,
] as const;

export function parseUiScalePreset(raw: string | null | undefined): UiScalePreset {
  if (!raw || raw === "auto") return "auto";
  const num = Number(raw);
  if (num === 85 || num === 95 || num === 100 || num === 105 || num === 115) {
    return num;
  }
  return "auto";
}

/**
 * Resolves the effective root font scale percentage (85–115%) without CSS transform blur.
 * Compact/short screens scale down slightly so more real orchard data fits cleanly.
 */
export function resolveEffectiveUiScale(
  preset: UiScalePreset,
  viewportWidth: number,
  viewportHeight: number
): number {
  if (preset !== "auto") {
    return Math.min(115, Math.max(85, preset));
  }
  if (viewportWidth <= 360 || viewportHeight <= 540) return 90;
  if (viewportWidth <= 480) return 94;
  if (viewportWidth <= 1024) return 96;
  if (viewportWidth <= 1366 || viewportHeight <= 740) return 98;
  if (viewportWidth >= 1600) return 103;
  return 100;
}

export interface NoteDocument {
  id: string;
  kind: "note";
  title: string;
  content: string;
  updatedAt: string;
}

export interface SheetDocument {
  id: string;
  kind: "sheet";
  title: string;
  columns: string[];
  rows: string[][];
  updatedAt: string;
}

export type WorkspaceDocument = NoteDocument | SheetDocument;

export type ExportFormat = "doc" | "xlsx" | "csv" | "txt" | "md";

export const MAX_SHEET_ROWS = 200;
export const MAX_SHEET_COLS = 26;

export function createDocumentId(prefix: "note" | "sheet"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function colIndexToLetters(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let letters = "";
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return letters;
}

export function createEmptyNote(language: "vi" | "en"): NoteDocument {
  return {
    id: createDocumentId("note"),
    kind: "note",
    title: language === "en" ? "Untitled note" : "Ghi chú mới",
    content: "",
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptySheet(
  language: "vi" | "en",
  cols = 5,
  rows = 8
): SheetDocument {
  const safeCols = Math.min(MAX_SHEET_COLS, Math.max(2, cols));
  const safeRows = Math.min(MAX_SHEET_ROWS, Math.max(2, rows));
  const columns = Array.from({ length: safeCols }, (_, idx) =>
    language === "en" ? `Column ${colIndexToLetters(idx)}` : `Cột ${colIndexToLetters(idx)}`
  );
  const grid = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => "")
  );
  return {
    id: createDocumentId("sheet"),
    kind: "sheet",
    title: language === "en" ? "Untitled spreadsheet" : "Bảng tính mới",
    columns,
    rows: grid,
    updatedAt: new Date().toISOString(),
  };
}

export function createStarterWorkspaceDocs(
  language: "vi" | "en"
): WorkspaceDocument[] {
  const now = new Date().toISOString();
  if (language === "en") {
    return [
      {
        id: "starter_note_en",
        kind: "note",
        title: "Orchard inspection notes (sample)",
        content:
          "Date: \nPlot / Row: \n\nObservations:\n- Young flushes look uniform; no tight broom-like bunching seen.\n- Keep pruning shears clean between trees.\n\nNext step:\n- Recheck plot after the next rain flush and contact local agricultural extension staff if unusual shoot clustering appears.",
        updatedAt: now,
      },
      {
        id: "starter_sheet_en",
        kind: "sheet",
        title: "Longan plot tracker (sample)",
        columns: ["Tree ID", "Cultivar", "Trees", "Est. Yield (kg)", "Notes"],
        rows: [
          ["Row A1", "Hung Yen Cage", "12", "420", "Uniform flush"],
          ["Row A2", "Idor (Edor)", "18", "680", "Monitor young shoots"],
          ["Row B1", "Tieu Da Bo", "10", "310", "Pruned dry twigs"],
          ["", "", "", "", ""],
        ],
        updatedAt: now,
      },
    ];
  }
  return [
    {
      id: "starter_note_vi",
      kind: "note",
      title: "Ghi chú kiểm tra vườn mẫu",
      content:
        "Ngày kiểm tra: \nKhu / Hàng cây: \n\nGhi nhận:\n- Cơi đọt non ra đều, chưa thấy chùm lá xoăn bất thường.\n- Lau sạch kéo cắt tỉa trước khi chuyển sang cây khác.\n\nViệc cần làm:\n- Theo dõi lại sau đợt mưa tới; liên hệ cán bộ khuyến nông địa phương nếu phát hiện đọt mọc chùm dày.",
      updatedAt: now,
    },
    {
      id: "starter_sheet_vi",
      kind: "sheet",
      title: "Bảng theo dõi lô nhãn mẫu",
      columns: ["Mã lô", "Giống nhãn", "Số cây", "Sản lượng dự kiến (kg)", "Ghi chú"],
      rows: [
        ["Hàng A1", "Nhãn lồng Hưng Yên", "12", "420", "Đọt non đều"],
        ["Hàng A2", "Nhãn Idor", "18", "680", "Theo dõi lá non"],
        ["Hàng B1", "Nhãn tiêu da bò", "10", "310", "Đã tỉa cành khô"],
        ["", "", "", "", ""],
      ],
      updatedAt: now,
    },
  ];
}

export function normalizeSheetDimensions(doc: SheetDocument): SheetDocument {
  const colCount = Math.min(
    MAX_SHEET_COLS,
    Math.max(1, doc.columns.length, ...doc.rows.map((r) => r.length))
  );
  const columns = Array.from({ length: colCount }, (_, i) => {
    const label = doc.columns[i];
    return typeof label === "string" && label.trim().length > 0
      ? label
      : colIndexToLetters(i);
  });
  const rows = doc.rows.slice(0, MAX_SHEET_ROWS).map((row) =>
    Array.from({ length: colCount }, (_, i) =>
      typeof row[i] === "string" ? row[i] : ""
    )
  );
  return {
    ...doc,
    columns,
    rows: rows.length > 0 ? rows : [Array.from({ length: colCount }, () => "")],
  };
}

/**
 * Parses a numeric cell string safely (accepts plain digits, decimals, commas as thousands or decimal).
 */
export function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return null;
  // Support either "1,234.5" or "1234,5"
  let normalized = cleaned;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, "");
  } else if (/^-?\d+,\d+$/.test(cleaned)) {
    normalized = cleaned.replace(",", ".");
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export interface ColumnSummaryStats {
  nonEmptyCount: number;
  numericCount: number;
  sum: number;
  avg: number | null;
}

export function computeColumnStats(
  doc: SheetDocument,
  colIndex: number
): ColumnSummaryStats {
  let nonEmptyCount = 0;
  let numericCount = 0;
  let sum = 0;
  for (const row of doc.rows) {
    const cell = row[colIndex] ?? "";
    if (cell.trim().length > 0) nonEmptyCount += 1;
    const num = parseNumericCell(cell);
    if (num !== null) {
      numericCount += 1;
      sum += num;
    }
  }
  return {
    nonEmptyCount,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : null,
  };
}

export function computeSheetStats(doc: SheetDocument): {
  filledCells: number;
  numericCount: number;
  sum: number;
  avg: number | null;
} {
  let filledCells = 0;
  let numericCount = 0;
  let sum = 0;
  for (const row of doc.rows) {
    for (const cell of row) {
      if (cell.trim().length > 0) filledCells += 1;
      const num = parseNumericCell(cell);
      if (num !== null) {
        numericCount += 1;
        sum += num;
      }
    }
  }
  return {
    filledCells,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : null,
  };
}

export function parseTsvClipboard(text: string): string[][] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  while (lines.length > 1 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines.map((line) => line.split("\t"));
}

export function sanitizeExportFilename(title: string, ext: ExportFormat): string {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return `${base || "nhan-xanh-doc"}.${ext}`;
}

export function serializeDocToCsv(doc: WorkspaceDocument): string {
  const BOM = "\uFEFF";
  if (doc.kind === "sheet") {
    const safeDoc = normalizeSheetDimensions(doc);
    const headerLine = safeDoc.columns
      .map((c) => neutralizeCsvCell(c))
      .join(",");
    const bodyLines = safeDoc.rows.map((row) =>
      row.map((cell) => neutralizeCsvCell(cell)).join(",")
    );
    return BOM + [headerLine, ...bodyLines].join("\r\n");
  }
  const lines = doc.content.replace(/\r\n/g, "\n").split("\n");
  const rows = [
    [neutralizeCsvCell("Title"), neutralizeCsvCell("Content")].join(","),
    ...lines.map((line) =>
      [neutralizeCsvCell(doc.title), neutralizeCsvCell(line)].join(",")
    ),
  ];
  return BOM + rows.join("\r\n");
}

export function serializeDocToTxt(doc: WorkspaceDocument): string {
  if (doc.kind === "note") {
    return `${doc.title}\n${"=".repeat(Math.min(48, Math.max(8, doc.title.length)))}\n\n${doc.content}`;
  }
  const safeDoc = normalizeSheetDimensions(doc);
  const header = safeDoc.columns.join("\t");
  const body = safeDoc.rows.map((r) => r.join("\t")).join("\n");
  return `${safeDoc.title}\n\n${header}\n${body}`;
}

export function serializeDocToMarkdown(doc: WorkspaceDocument): string {
  if (doc.kind === "note") {
    return `# ${doc.title}\n\n${doc.content}\n`;
  }
  const safeDoc = normalizeSheetDimensions(doc);
  const escMd = (val: string) => val.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  const header = `| ${safeDoc.columns.map(escMd).join(" | ")} |`;
  const sep = `| ${safeDoc.columns.map(() => "---").join(" | ")} |`;
  const rows = safeDoc.rows.map((r) => `| ${r.map(escMd).join(" | ")} |`);
  return `# ${safeDoc.title}\n\n${header}\n${sep}\n${rows.join("\n")}\n`;
}

/**
 * Generates a UTF-8 Word-compatible (.doc HTML) document styled in 13pt Times New Roman
 * so Vietnamese diacritics and tables open cleanly across Windows, macOS, and mobile office apps.
 */
export function serializeDocToWordDoc(doc: WorkspaceDocument): string {
  const safeTitle = escapeXml(doc.title || "Nhãn Xanh");
  const bodyHtml =
    doc.kind === "note"
      ? doc.content
          .replace(/\r\n/g, "\n")
          .split("\n")
          .map((line) =>
            line.trim().length > 0
              ? `<p>${escapeXml(line)}</p>`
              : `<p>&nbsp;</p>`
          )
          .join("\n")
      : (() => {
          const safe = normalizeSheetDimensions(doc);
          const thCells = safe.columns
            .map(
              (c) =>
                `<th style="border:1px solid #999;padding:5pt 7pt;background:#f3ede0;text-align:left;">${escapeXml(c)}</th>`
            )
            .join("");
          const trRows = safe.rows
            .map((row) => {
              const tdCells = row
                .map(
                  (cell) =>
                    `<td style="border:1px solid #ccc;padding:4pt 7pt;">${escapeXml(neutralizeSpreadsheetString(cell)) || "&nbsp;"}</td>`
                )
                .join("");
              return `<tr>${tdCells}</tr>`;
            })
            .join("\n");
          return `<table style="border-collapse:collapse;width:100%;font-family:'Times New Roman',Times,serif;font-size:12pt;"><thead><tr>${thCells}</tr></thead><tbody>${trRows}</tbody></table>`;
        })();

  return (
    "\uFEFF" +
    `<!DOCTYPE html>\n` +
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">\n` +
    `<head>\n` +
    `<meta charset="UTF-8">\n` +
    `<title>${safeTitle}</title>\n` +
    `<style>\n` +
    `@page WordSection1 { size: 21cm 29.7cm; margin: 2cm; }\n` +
    `body, p, td, th, h1 { font-family: "Times New Roman", Times, "Liberation Serif", serif; font-size: 13pt; line-height: 1.45; color: #000000; }\n` +
    `h1 { font-size: 16pt; font-weight: bold; margin: 0 0 10pt 0; }\n` +
    `p { margin: 0 0 6pt 0; }\n` +
    `</style>\n` +
    `</head>\n` +
    `<body>\n` +
    `<h1>${safeTitle}</h1>\n` +
    `${bodyHtml}\n` +
    `</body>\n` +
    `</html>`
  );
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Strip illegal XML 1.0 control characters
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/**
 * Neutralizes spreadsheet formula prefixes in exported .xlsx string cells so
 * opening shared files in Excel never triggers unexpected formula execution.
 */
export function neutralizeSpreadsheetString(raw: string): string {
  const trimmedStart = raw.replace(/^[\s\uFEFF]+/, "");
  if (/^[=+\-@\t\r]/.test(trimmedStart)) {
    return `'${raw}`;
  }
  return raw;
}

export function buildXlsxWorksheetXml(doc: WorkspaceDocument): string {
  const matrix: string[][] =
    doc.kind === "sheet"
      ? (() => {
          const safe = normalizeSheetDimensions(doc);
          return [safe.columns, ...safe.rows];
        })()
      : [
          [doc.title],
          ...doc.content
            .replace(/\r\n/g, "\n")
            .split("\n")
            .map((line) => [line]),
        ];

  const rowsXml = matrix
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = row
        .map((rawCell, cIdx) => {
          const ref = `${colIndexToLetters(cIdx)}${rowNum}`;
          if (rIdx > 0 && doc.kind === "sheet") {
            const num = parseNumericCell(rawCell);
            if (num !== null) {
              return `<c r="${ref}"><v>${num}</v></c>`;
            }
          }
          const safeText = escapeXml(neutralizeSpreadsheetString(rawCell));
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${safeText}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${rowsXml}</sheetData>` +
    `</worksheet>`
  );
}
