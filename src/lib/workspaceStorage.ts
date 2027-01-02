/**
 * Client-side persistence, real .xlsx generation (via already-installed JSZip),
 * file download, and native Web Share API helpers for Notes & Spreadsheets Studio.
 */

import JSZip from "jszip";
import {
  buildXlsxWorksheetXml,
  createStarterWorkspaceDocs,
  escapeXml,
  normalizeSheetDimensions,
  parseUiScalePreset,
  sanitizeExportFilename,
  serializeDocToCsv,
  serializeDocToMarkdown,
  serializeDocToTxt,
  serializeDocToWordDoc,
  type ExportFormat,
  type UiScalePreset,
  type WorkspaceDocument,
} from "../shared/workspaceDocs";

const UI_SCALE_KEY = "nhan_xanh_ui_scale_v1";
const WORKSPACE_DOCS_KEY = "nhan_xanh_workspace_docs_v1";
const MAX_STORED_DOCS = 40;

export function loadUiScalePreset(): UiScalePreset {
  if (typeof window === "undefined") return "auto";
  try {
    return parseUiScalePreset(window.localStorage.getItem(UI_SCALE_KEY));
  } catch {
    return "auto";
  }
}

export function saveUiScalePreset(preset: UiScalePreset): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_SCALE_KEY, String(preset));
  } catch {
    // Ignore restricted storage errors.
  }
}

function isValidWorkspaceDoc(raw: unknown): raw is WorkspaceDocument {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.title !== "string") return false;
  if (obj.kind === "note" && typeof obj.content === "string") return true;
  if (
    obj.kind === "sheet" &&
    Array.isArray(obj.columns) &&
    Array.isArray(obj.rows)
  ) {
    return true;
  }
  return false;
}

export function loadWorkspaceDocuments(
  language: "vi" | "en"
): WorkspaceDocument[] {
  if (typeof window === "undefined") return createStarterWorkspaceDocs(language);
  try {
    const raw = window.localStorage.getItem(WORKSPACE_DOCS_KEY);
    if (!raw) return createStarterWorkspaceDocs(language);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createStarterWorkspaceDocs(language);
    const valid = parsed
      .filter(isValidWorkspaceDoc)
      .slice(0, MAX_STORED_DOCS)
      .map((doc) => (doc.kind === "sheet" ? normalizeSheetDimensions(doc) : doc));
    return valid.length > 0 ? valid : createStarterWorkspaceDocs(language);
  } catch {
    return createStarterWorkspaceDocs(language);
  }
}

export function saveWorkspaceDocuments(docs: WorkspaceDocument[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      WORKSPACE_DOCS_KEY,
      JSON.stringify(docs.slice(0, MAX_STORED_DOCS))
    );
    return true;
  } catch {
    return false;
  }
}

export async function generateXlsxBlob(doc: WorkspaceDocument): Promise<Blob> {
  const zip = new JSZip();
  const safeSheetName =
    escapeXml(
      (doc.title || "Sheet1")
        .replace(/[\\/*?:\[\]]+/g, " ")
        .trim()
        .slice(0, 31)
    ) || "Sheet1";

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets><sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/></sheets>` +
      `</workbook>`
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`
  );

  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="1"><font><sz val="11"/><name val="Times New Roman"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
      `</styleSheet>`
  );

  zip.file("xl/worksheets/sheet1.xml", buildXlsxWorksheetXml(doc));

  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export async function buildExportFile(
  doc: WorkspaceDocument,
  format: ExportFormat
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const fileName = sanitizeExportFilename(doc.title, format);
  if (format === "doc") {
    const mimeType = "application/msword;charset=utf-8";
    return {
      blob: new Blob([serializeDocToWordDoc(doc)], { type: mimeType }),
      fileName,
      mimeType,
    };
  }
  if (format === "xlsx") {
    const blob = await generateXlsxBlob(doc);
    return {
      blob,
      fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }
  if (format === "csv") {
    const mimeType = "text/csv;charset=utf-8";
    return {
      blob: new Blob([serializeDocToCsv(doc)], { type: mimeType }),
      fileName,
      mimeType,
    };
  }
  if (format === "md") {
    const mimeType = "text/markdown;charset=utf-8";
    return {
      blob: new Blob([serializeDocToMarkdown(doc)], { type: mimeType }),
      fileName,
      mimeType,
    };
  }
  const mimeType = "text/plain;charset=utf-8";
  return {
    blob: new Blob([serializeDocToTxt(doc)], { type: mimeType }),
    fileName,
    mimeType,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportOrShareWorkspaceDoc(
  doc: WorkspaceDocument,
  format: ExportFormat,
  mode: "download" | "share"
): Promise<{ ok: boolean; method: "shared" | "downloaded" | "cancelled"; fileName: string }> {
  const { blob, fileName, mimeType } = await buildExportFile(doc, format);
  if (
    mode === "share" &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      const canShareFiles =
        typeof navigator.canShare === "function"
          ? navigator.canShare({ files: [file] })
          : false;
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: doc.title,
        });
        return { ok: true, method: "shared", fileName };
      }
      await navigator.share({
        title: doc.title,
        text: serializeDocToTxt(doc).slice(0, 1800),
      });
      triggerBlobDownload(blob, fileName);
      return { ok: true, method: "shared", fileName };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return { ok: false, method: "cancelled", fileName };
      }
      // Graceful fallback to direct file download if Web Share rejects.
    }
  }
  triggerBlobDownload(blob, fileName);
  return { ok: true, method: "downloaded", fileName };
}
