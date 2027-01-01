/**
 * Client-side offline reader for:
 *  - Large image files up to 20 GB (memory-safe via bounded File.slice() chunks)
 *  - Plain text & structured text: .txt, .md, .json, .csv, .tsv
 *  - Microsoft Word: .docx (via JSZip + DOMParser, strict zip-bomb guards)
 *  - Microsoft Excel: .xlsx (via JSZip + DOMParser, sharedStrings + sheets)
 *  - Detects legacy binary .xls (OLE2 signature) cleanly with user guidance
 *
 * Security: Never renders untrusted XML/HTML directly; extracts plain text only.
 */

import JSZip from "jszip";
import {
  formatByteSize,
  MAX_DOCUMENT_ARCHIVE_BYTES,
  MAX_LARGE_IMAGE_BYTES,
  parseDelimitedTable,
  parseImageHeaderInfo,
  STANDARD_IMAGE_DECODE_LIMIT_BYTES,
  validateImageSizeLimit,
  type ImageHeaderFormat,
} from "../shared/awarenessEvaluator.ts";

const MAX_XML_ENTRY_BYTES = 12 * 1024 * 1024; // 12 MB decompressed XML guard
const MAX_XLSX_SHEETS = 10;
const MAX_TABLE_ROWS = 2000;
const MAX_EXTRACTED_CHARS = 250_000;
const HEADER_SLICE_BYTES = 64 * 1024; // 64 KB
const SAMPLE_SLICE_BYTES = 128 * 1024; // 128 KB
const MAX_SAMPLE_SLICES = 8;

export type SupportedDocumentKind =
  | "txt"
  | "md"
  | "json"
  | "csv"
  | "tsv"
  | "docx"
  | "xlsx"
  | "xls_legacy"
  | "unsupported";

export interface ParsedDocumentSheet {
  readonly name: string;
  readonly rows: readonly (readonly string[])[];
}

export interface ParsedDocumentResult {
  readonly kind: SupportedDocumentKind;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
  readonly text: string;
  readonly sheets: readonly ParsedDocumentSheet[];
  readonly rowCount: number;
  readonly charCount: number;
  readonly truncated: boolean;
  readonly warningVi?: string;
  readonly warningEn?: string;
}

export interface LargeImageInspectionResult {
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sizeLabel: string;
  readonly mode: "standard" | "stream_slice" | "rejected";
  readonly allowed: boolean;
  readonly format: ImageHeaderFormat;
  readonly width: number | null;
  readonly height: number | null;
  readonly headerValid: boolean;
  readonly chunksSampled: number;
  readonly bytesRead: number;
  readonly sampleFingerprintHex: string;
  readonly noteVi: string;
  readonly noteEn: string;
}

export function detectDocumentKind(fileName: string): SupportedDocumentKind {
  const lower = (fileName || "").toLowerCase();
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".xlsx")) return "xlsx";
  if (lower.endsWith(".xls")) return "xls_legacy";
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".tsv")) return "tsv";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".txt") || lower.endsWith(".log")) return "txt";
  return "unsupported";
}

export function isSupportedDocumentFile(file: Pick<File, "name" | "type">): boolean {
  const kind = detectDocumentKind(file.name);
  if (kind !== "unsupported") return true;
  return (
    file.type === "text/plain" ||
    file.type === "text/csv" ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
}

export function isLikelyImageFile(file: Pick<File, "name" | "type">): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|heif|avif|dng|raw|cr2|nef)$/i.test(
    file.name || ""
  );
}

function getFileExtensionError(fileName: string): Error {
  return new Error(
    `Định dạng chưa được hỗ trợ (${fileName}). Vui lòng chọn tệp .txt, .csv, .tsv, .docx, .xlsx hoặc ảnh (≤ 20 GB).`
  );
}

async function readZipEntryTextSafe(
  zip: JSZip,
  path: string
): Promise<string> {
  const entry = zip.file(path);
  if (!entry) return "";
  // Guard against zip bombs by inspecting uncompressed size if metadata exposes it,
  // and hard-capping resulting string length.
  const metaSize = (entry as unknown as { _data?: { uncompressedSize?: number } })
    ?._data?.uncompressedSize;
  if (typeof metaSize === "number" && metaSize > MAX_XML_ENTRY_BYTES) {
    throw new Error(
      `Nội dung XML bên trong tệp quá lớn (${formatByteSize(metaSize)} > 12 MB).`
    );
  }
  const text = await entry.async("string");
  if (text.length > MAX_XML_ENTRY_BYTES) {
    throw new Error("Nội dung giải nén vượt giới hạn an toàn 12 MB.");
  }
  return text;
}

function parseXmlDoc(xml: string): Document {
  if (typeof DOMParser === "undefined") {
    throw new Error("Trình duyệt không hỗ trợ DOMParser để đọc tệp XML.");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  const parseErr = doc.getElementsByTagName("parsererror");
  if (parseErr.length > 0) {
    throw new Error("Cấu trúc XML trong tài liệu bị lỗi hoặc không hợp lệ.");
  }
  return doc;
}

function localName(node: Element): string {
  return node.localName || node.nodeName.replace(/^.*:/, "");
}

function findChildElements(parent: Element | Document, name: string): Element[] {
  const all = parent.getElementsByTagName("*");
  const result: Element[] = [];
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i]!;
    if (localName(el) === name) result.push(el);
  }
  return result;
}

function extractTextFromDocxXml(xml: string): string {
  const doc = parseXmlDoc(xml);
  const paragraphs = findChildElements(doc, "p");
  const lines: string[] = [];
  let totalLen = 0;

  for (const p of paragraphs) {
    const parts: string[] = [];
    const descendants = p.getElementsByTagName("*");
    for (let i = 0; i < descendants.length; i += 1) {
      const el = descendants[i]!;
      const tag = localName(el);
      if (tag === "t" && el.textContent) {
        parts.push(el.textContent);
      } else if (tag === "tab") {
        parts.push("\t");
      } else if (tag === "br" || tag === "cr") {
        parts.push("\n");
      }
    }
    const line = parts.join("").normalize("NFC").replace(/[ \t]+/g, " ").trim();
    if (line) {
      lines.push(line);
      totalLen += line.length + 1;
      if (totalLen >= MAX_EXTRACTED_CHARS) break;
    }
  }
  return lines.join("\n");
}

function columnLettersToIndex(cellRef: string): number {
  const match = /^([A-Z]+)/i.exec(cellRef || "");
  if (!match || !match[1]) return 0;
  let col = 0;
  const letters = match[1].toUpperCase();
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

const MAX_SHARED_STRINGS = 100_000;

function parseSharedStrings(xml: string): string[] {
  if (!xml) return [];
  const doc = parseXmlDoc(xml);
  const items = findChildElements(doc, "si").slice(0, MAX_SHARED_STRINGS);
  return items.map((si) => {
    const ts = findChildElements(si, "t");
    return ts.map((t) => t.textContent ?? "").join("").trim();
  });
}

function extractSheetRowsFromXml(
  xml: string,
  sharedStrings: readonly string[],
  maxRows: number
): string[][] {
  const doc = parseXmlDoc(xml);
  const rowEls = findChildElements(doc, "row");
  const rows: string[][] = [];

  for (let r = 0; r < rowEls.length && rows.length < maxRows; r += 1) {
    const rowEl = rowEls[r]!;
    const cellEls = findChildElements(rowEl, "c");
    const rowValues: string[] = [];

    for (const cEl of cellEls) {
      const ref = cEl.getAttribute("r") ?? "";
      const colIdx = ref ? columnLettersToIndex(ref) : rowValues.length;
      if (colIdx > 64) continue; // protect against huge sparse sheet columns
      const cellType = cEl.getAttribute("t") ?? "";
      let value = "";

      if (cellType === "s") {
        const vEl = findChildElements(cEl, "v")[0];
        const idx = Number(vEl?.textContent ?? "-1");
        if (Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length) {
          value = sharedStrings[idx] ?? "";
        }
      } else if (cellType === "inlineStr") {
        const tEls = findChildElements(cEl, "t");
        value = tEls.map((t) => t.textContent ?? "").join("");
      } else if (cellType === "b") {
        const vEl = findChildElements(cEl, "v")[0];
        value = vEl?.textContent === "1" ? "TRUE" : "FALSE";
      } else {
        const vEl = findChildElements(cEl, "v")[0];
        value = vEl?.textContent ?? "";
      }

      while (rowValues.length < colIdx) rowValues.push("");
      rowValues[colIdx] = value.normalize("NFC").trim();
    }

    if (rowValues.some((v) => v.length > 0)) {
      rows.push(rowValues);
    }
  }

  return rows;
}

export function resolveOpenXmlTargetPath(
  baseDir: string,
  rawTarget: string
): string {
  const cleanTarget = (rawTarget || "").replace(/\\/g, "/").trim();
  if (!cleanTarget) return "";
  const isRootRelative = cleanTarget.startsWith("/");
  const combined = isRootRelative
    ? cleanTarget.slice(1)
    : baseDir
      ? `${baseDir.replace(/\/+$/, "")}/${cleanTarget}`
      : cleanTarget;

  const stack: string[] = [];
  for (const part of combined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0) stack.pop();
      continue;
    }
    stack.push(part);
  }
  return stack.join("/");
}

function resolveWorkbookSheetPaths(
  workbookXml: string,
  relsXml: string,
  zip: JSZip
): { name: string; path: string }[] {
  const relMap = new Map<string, string>();
  if (relsXml) {
    try {
      const relDoc = parseXmlDoc(relsXml);
      for (const rel of findChildElements(relDoc, "Relationship")) {
        const id = rel.getAttribute("Id") ?? "";
        const rawTarget = rel.getAttribute("Target") ?? "";
        const targetMode = (rel.getAttribute("TargetMode") ?? "").toLowerCase();
        if (!id || !rawTarget || targetMode === "external") continue;
        const normalized = resolveOpenXmlTargetPath("xl", rawTarget);
        if (normalized) {
          relMap.set(id, normalized);
        }
      }
    } catch {
      // Fallback below
    }
  }

  const sheets: { name: string; path: string }[] = [];
  if (workbookXml) {
    try {
      const wbDoc = parseXmlDoc(workbookXml);
      for (const sEl of findChildElements(wbDoc, "sheet")) {
        const name = sEl.getAttribute("name") || `Sheet ${sheets.length + 1}`;
        const rId =
          sEl.getAttribute("r:id") ||
          sEl.getAttributeNS(
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
            "id"
          ) ||
          "";
        const mappedPath = rId ? relMap.get(rId) : undefined;
        if (mappedPath && zip.file(mappedPath)) {
          sheets.push({ name, path: mappedPath });
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (sheets.length === 0) {
    const fallbackNames = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
      .sort();
    fallbackNames.forEach((p, idx) => {
      sheets.push({ name: `Sheet ${idx + 1}`, path: p });
    });
  }

  return sheets.slice(0, MAX_XLSX_SHEETS);
}

/**
 * Checks OLE2 Compound Binary File signature (D0 CF 11 E0 A1 B1 1A E1) for legacy .xls.
 */
function isOle2Binary(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1
  );
}

export async function parseDocumentFile(file: File): Promise<ParsedDocumentResult> {
  const kind = detectDocumentKind(file.name);
  const sizeLabel = formatByteSize(file.size);

  if (kind === "xls_legacy") {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const ole = isOle2Binary(head);
    return {
      kind: "xls_legacy",
      fileName: file.name,
      sizeBytes: file.size,
      sizeLabel,
      text: "",
      sheets: [],
      rowCount: 0,
      charCount: 0,
      truncated: false,
      warningVi: ole
        ? "Tệp này là Excel nhị phân đời cũ (.xls / OLE2). Để đọc trực tiếp an toàn trên trình duyệt offline, bạn hãy lưu lại thành .xlsx hoặc .csv trong Excel nhé."
        : "Không thể đọc tệp .xls đời cũ trực tiếp. Bạn hãy lưu lại thành .xlsx hoặc .csv để mở nhanh và an toàn hơn.",
      warningEn: ole
        ? "This is a legacy binary Excel (.xls / OLE2) file. For safe offline browser reading, please re-save it as .xlsx or .csv."
        : "Legacy .xls cannot be read directly offline. Please re-save it as .xlsx or .csv.",
    };
  }

  if (kind === "unsupported") {
    if (file.type === "text/plain" || file.type === "text/csv") {
      // treat below
    } else {
      throw getFileExtensionError(file.name);
    }
  }

  if (kind === "docx" || kind === "xlsx") {
    if (file.size > MAX_DOCUMENT_ARCHIVE_BYTES) {
      throw new Error(
        `Tài liệu ${kind.toUpperCase()} (${sizeLabel}) vượt ngưỡng đọc offline an toàn 50 MB.`
      );
    }
    const zip = await JSZip.loadAsync(await file.arrayBuffer());

    if (kind === "docx") {
      const xml = await readZipEntryTextSafe(zip, "word/document.xml");
      if (!xml) {
        throw new Error(
          "Không tìm thấy word/document.xml bên trong tệp DOCX này."
        );
      }
      const rawText = extractTextFromDocxXml(xml);
      const truncated = rawText.length > MAX_EXTRACTED_CHARS;
      const text = truncated ? rawText.slice(0, MAX_EXTRACTED_CHARS) : rawText;
      return {
        kind: "docx",
        fileName: file.name,
        sizeBytes: file.size,
        sizeLabel,
        text,
        sheets: [],
        rowCount: text ? text.split("\n").length : 0,
        charCount: text.length,
        truncated,
      };
    }

    // XLSX
    const sharedXml = await readZipEntryTextSafe(zip, "xl/sharedStrings.xml");
    const workbookXml = await readZipEntryTextSafe(zip, "xl/workbook.xml");
    const relsXml = await readZipEntryTextSafe(
      zip,
      "xl/_rels/workbook.xml.rels"
    );
    const sharedStrings = parseSharedStrings(sharedXml);
    const sheetRefs = resolveWorkbookSheetPaths(workbookXml, relsXml, zip);

    if (sheetRefs.length === 0) {
      throw new Error("Không tìm thấy trang tính nào trong tệp XLSX.");
    }

    const sheets: ParsedDocumentSheet[] = [];
    let totalRows = 0;
    const textPreviewLines: string[] = [];

    for (const ref of sheetRefs) {
      const remaining = MAX_TABLE_ROWS - totalRows;
      if (remaining <= 0) break;
      const sheetXml = await readZipEntryTextSafe(zip, ref.path);
      if (!sheetXml) continue;
      const rows = extractSheetRowsFromXml(sheetXml, sharedStrings, remaining);
      sheets.push({ name: ref.name, rows });
      totalRows += rows.length;
      if (rows.length > 0) {
        textPreviewLines.push(`=== ${ref.name} ===`);
        for (const r of rows.slice(0, 60)) {
          textPreviewLines.push(r.filter(Boolean).join(" | "));
        }
      }
    }

    const joined = textPreviewLines.join("\n");
    const truncated = joined.length > MAX_EXTRACTED_CHARS || totalRows >= MAX_TABLE_ROWS;
    return {
      kind: "xlsx",
      fileName: file.name,
      sizeBytes: file.size,
      sizeLabel,
      text: truncated ? joined.slice(0, MAX_EXTRACTED_CHARS) : joined,
      sheets,
      rowCount: totalRows,
      charCount: joined.length,
      truncated,
    };
  }

  // Plain text / CSV / TSV / MD / JSON (slice-bounded to keep RAM safe)
  const sliceToRead =
    file.size > MAX_DOCUMENT_ARCHIVE_BYTES
      ? file.slice(0, MAX_DOCUMENT_ARCHIVE_BYTES)
      : file;
  const raw = (await sliceToRead.text()).replace(/^\uFEFF/, "").normalize("NFC");
  const truncated =
    raw.length > MAX_EXTRACTED_CHARS || file.size > MAX_DOCUMENT_ARCHIVE_BYTES;
  const text = truncated ? raw.slice(0, MAX_EXTRACTED_CHARS) : raw;

  if (kind === "csv" || kind === "tsv") {
    const rows = parseDelimitedTable(text, kind === "tsv" ? "\t" : undefined);
    const limitedRows = rows.slice(0, MAX_TABLE_ROWS);
    return {
      kind,
      fileName: file.name,
      sizeBytes: file.size,
      sizeLabel,
      text,
      sheets: [{ name: file.name, rows: limitedRows }],
      rowCount: limitedRows.length,
      charCount: text.length,
      truncated: truncated || rows.length > MAX_TABLE_ROWS,
    };
  }

  return {
    kind: kind === "unsupported" ? "txt" : kind,
    fileName: file.name,
    sizeBytes: file.size,
    sizeLabel,
    text,
    sheets: [],
    rowCount: text ? text.split(/\r?\n/).length : 0,
    charCount: text.length,
    truncated,
  };
}

/** Fast non-cryptographic FNV-1a mix + optional WebCrypto SHA-256 on tiny sample buffer */
async function computeSampleFingerprintHex(chunks: Uint8Array[]): Promise<string> {
  let total = 0;
  for (const c of chunks) total += c.length;
  const merged = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest("SHA-256", merged);
      return Array.from(new Uint8Array(digest).slice(0, 8))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // fallback below
    }
  }

  let h = 2166136261 >>> 0;
  for (let i = 0; i < merged.length; i += 1) {
    h ^= merged[i]!;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Safely inspects image files of ANY size up to 20 GB (20 GiB) using bounded
 * File.slice() reads (<= 1 MB total RAM even for a 20 GB photo/TIFF).
 */
export async function inspectLargeImageFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<LargeImageInspectionResult> {
  const sizeCheck = validateImageSizeLimit(file.size);
  const sizeLabel = formatByteSize(file.size);

  if (!sizeCheck.allowed) {
    onProgress?.(100);
    return {
      fileName: file.name,
      mimeType: file.type || "image/*",
      sizeBytes: file.size,
      sizeLabel,
      mode: "rejected",
      allowed: false,
      format: "UNKNOWN",
      width: null,
      height: null,
      headerValid: false,
      chunksSampled: 0,
      bytesRead: 0,
      sampleFingerprintHex: "",
      noteVi: sizeCheck.messageVi,
      noteEn: sizeCheck.messageEn,
    };
  }

  onProgress?.(15);
  const headerSliceEnd = Math.min(file.size, HEADER_SLICE_BYTES);
  const headerBytes = new Uint8Array(
    await file.slice(0, headerSliceEnd).arrayBuffer()
  );
  const header = parseImageHeaderInfo(headerBytes, file.type, file.name);
  onProgress?.(40);

  const sampledChunks: Uint8Array[] = [headerBytes];
  let bytesRead = headerBytes.length;

  // Sample up to 7 evenly distributed small slices across the rest of the file
  // (head, middle, tail) without ever reading the full multi-GB file into memory.
  if (file.size > HEADER_SLICE_BYTES) {
    const remainingStart = HEADER_SLICE_BYTES;
    const span = file.size - remainingStart;
    const extraSlices = Math.min(
      MAX_SAMPLE_SLICES - 1,
      Math.max(1, Math.ceil(span / SAMPLE_SLICE_BYTES))
    );

    for (let i = 0; i < extraSlices; i += 1) {
      const ratio = extraSlices === 1 ? 1 : i / (extraSlices - 1);
      const start = Math.max(
        remainingStart,
        Math.min(
          file.size - SAMPLE_SLICE_BYTES,
          Math.floor(remainingStart + ratio * Math.max(0, span - SAMPLE_SLICE_BYTES))
        )
      );
      const end = Math.min(file.size, start + SAMPLE_SLICE_BYTES);
      if (end <= start) continue;
      const chunk = new Uint8Array(await file.slice(start, end).arrayBuffer());
      sampledChunks.push(chunk);
      bytesRead += chunk.length;
      onProgress?.(40 + Math.round(((i + 1) / extraSlices) * 50));
    }
  }

  const sampleFingerprintHex = await computeSampleFingerprintHex(sampledChunks);
  onProgress?.(100);

  const isLarge = file.size > STANDARD_IMAGE_DECODE_LIMIT_BYTES;
  const noteVi = isLarge
    ? `${header.noteVi} Ảnh dung lượng lớn (${sizeLabel} / tối đa 20 GB) đã được kiểm tra an toàn qua ${sampledChunks.length} khối mẫu (${formatByteSize(bytesRead)} RAM) mà không làm treo trình duyệt. Để chấm điểm lá trực tiếp, bạn có thể xuất bản xem trước < 50 MB.`
    : `${header.noteVi} Đủ điều kiện đọc đầy đủ và sàng lọc trên thiết bị (${sizeLabel} ≤ ${formatByteSize(STANDARD_IMAGE_DECODE_LIMIT_BYTES)}).`;

  const noteEn = isLarge
    ? `${header.noteEn} This large image (${sizeLabel} / max 20 GB) was inspected safely via ${sampledChunks.length} bounded slices (${formatByteSize(bytesRead)} RAM) without crashing the browser. Export a < 50 MB preview to run full leaf screening.`
    : `${header.noteEn} Eligible for full on-device screening (${sizeLabel} ≤ ${formatByteSize(STANDARD_IMAGE_DECODE_LIMIT_BYTES)}).`;

  return {
    fileName: file.name,
    mimeType: file.type || "image/*",
    sizeBytes: file.size,
    sizeLabel,
    mode: file.size <= MAX_LARGE_IMAGE_BYTES ? sizeCheck.mode : "rejected",
    allowed: true,
    format: header.format,
    width: header.width,
    height: header.height,
    headerValid: header.headerValid,
    chunksSampled: sampledChunks.length,
    bytesRead,
    sampleFingerprintHex,
    noteVi,
    noteEn,
  };
}
