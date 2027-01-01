/**
 * Unit tests for:
 *  - AI prose / tone / duplicate-word bug fixes (millionQa + antiRepeatComposer)
 *  - Large image size boundaries (up to 20 GB) & binary header parsing (PNG, JPEG, GIF, BMP, WebP, TIFF)
 *  - CSV / TSV / TXT claim extraction (including Vietnamese UTF-8 BOM & quoted commas)
 *  - Synthetic DOCX & XLSX archive structure sanity via JSZip
 *  - True/False awareness batch synthesis, safety guardrail blocking, accuracy metrics,
 *    and CSV formula-injection neutralization
 */

import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { generateMillionQaByIndex } from "../src/shared/millionQa.ts";
import { applyAntiRepeatComposition } from "../src/shared/antiRepeatComposer.ts";
import {
  AWARENESS_QUIZ_BANK,
  evaluateAwarenessBatch,
  extractClaimsFromTable,
  extractClaimsFromText,
  formatAwarenessReportCsv,
  formatAwarenessReportTxt,
  formatByteSize,
  MAX_LARGE_IMAGE_BYTES,
  neutralizeCsvCell,
  parseDelimitedTable,
  parseImageHeaderInfo,
  STANDARD_IMAGE_DECODE_LIMIT_BYTES,
  validateImageSizeLimit,
} from "../src/shared/awarenessEvaluator.ts";
import { resolveOpenXmlTargetPath } from "../src/lib/documentReader.ts";

test("AI prose fix: zero duplicate 'đang đang' or 'mình' leaks across sampled millionQa items", () => {
  for (let i = 0; i < 120; i += 1) {
    const idx = i * 8317;
    const item = generateMillionQaByIndex(idx);
    assert.ok(
      !/\bđang\s+đang\b/i.test(item.qVi),
      `Found duplicate đang in question #${item.id}: ${item.qVi}`
    );
    assert.ok(
      !/\bđang\s+đang\b/i.test(item.aVi),
      `Found duplicate đang in answer #${item.id}: ${item.aVi}`
    );
    assert.ok(
      !/\bMình\b|\bmình\b/.test(item.aVi),
      `Found 'mình' pronoun leak in answer #${item.id}: ${item.aVi}`
    );
    assert.ok(
      !/\bbà con\b/i.test(item.aVi),
      `Found 'bà con' leak in answer #${item.id}`
    );
  }
});

test("antiRepeatComposer hygiene: prevents awkward 'ghi lại ảnh mới một tấm ảnh' and collapses duplicate words", () => {
  const recent: string[] = [];
  for (let turn = 0; turn < 12; turn += 1) {
    const res = applyAntiRepeatComposition({
      text: "Bạn nên chụp lại một tấm ảnh rõ hơn. Mình chưa vội cắt bỏ lúc cây đang đang ra lộc.",
      language: "vi",
      query: `cau hoi thu ${turn}`,
      recentAssistantTexts: recent,
      allowClosingNudge: false,
      allowLeadTransition: false,
    });
    recent.push(res.text);
    assert.ok(
      !/ghi lại ảnh mới\s+(một|1)\s+tấm\s+ảnh/i.test(res.text),
      `Awkward synonym leak: ${res.text}`
    );
    assert.ok(
      !/\bđang\s+đang\b/i.test(res.text),
      `Duplicate word not collapsed: ${res.text}`
    );
    assert.ok(
      !/\bMình\b|\bmình\b/.test(res.text),
      `Pronoun leak not normalized: ${res.text}`
    );
  }
});

test("20 GB image size limit validation accepts up to 20 GiB and rejects above", () => {
  assert.equal(formatByteSize(MAX_LARGE_IMAGE_BYTES), "20.0 GB");
  assert.equal(formatByteSize(STANDARD_IMAGE_DECODE_LIMIT_BYTES), "50.0 MB");

  const small = validateImageSizeLimit(5 * 1024 * 1024);
  assert.equal(small.allowed, true);
  assert.equal(small.mode, "standard");

  const huge = validateImageSizeLimit(MAX_LARGE_IMAGE_BYTES);
  assert.equal(huge.allowed, true);
  assert.equal(huge.mode, "stream_slice");

  const over = validateImageSizeLimit(MAX_LARGE_IMAGE_BYTES + 1);
  assert.equal(over.allowed, false);
  assert.equal(over.mode, "rejected");

  const empty = validateImageSizeLimit(0);
  assert.equal(empty.allowed, false);
  assert.equal(empty.mode, "rejected");
});

test("parseImageHeaderInfo extracts dimensions accurately from PNG, GIF, BMP, and JPEG headers", () => {
  // Synthetic PNG header (640 x 480)
  const png = new Uint8Array(32);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  png.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  png.set([0x00, 0x00, 0x02, 0x80], 16); // 640
  png.set([0x00, 0x00, 0x01, 0xe0], 20); // 480
  const pngInfo = parseImageHeaderInfo(png, "image/png", "leaf.png");
  assert.equal(pngInfo.format, "PNG");
  assert.equal(pngInfo.width, 640);
  assert.equal(pngInfo.height, 480);
  assert.equal(pngInfo.headerValid, true);

  // Synthetic GIF header (320 x 240)
  const gif = new Uint8Array(24);
  gif.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // GIF89a
  gif[6] = 0x40;
  gif[7] = 0x01; // 320 LE
  gif[8] = 0xf0;
  gif[9] = 0x00; // 240 LE
  const gifInfo = parseImageHeaderInfo(gif, "image/gif", "anim.gif");
  assert.equal(gifInfo.format, "GIF");
  assert.equal(gifInfo.width, 320);
  assert.equal(gifInfo.height, 240);

  // Synthetic BMP header (1024 x 768)
  const bmp = new Uint8Array(32);
  bmp[0] = 0x42;
  bmp[1] = 0x4d;
  bmp.set([0x00, 0x04, 0x00, 0x00], 18); // 1024 LE
  bmp.set([0x00, 0x03, 0x00, 0x00], 22); // 768 LE
  const bmpInfo = parseImageHeaderInfo(bmp, "image/bmp", "scan.bmp");
  assert.equal(bmpInfo.format, "BMP");
  assert.equal(bmpInfo.width, 1024);
  assert.equal(bmpInfo.height, 768);

  // Synthetic JPEG header with SOF0 (800 x 600)
  const jpg = new Uint8Array(32);
  jpg.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08], 0);
  jpg.set([0x02, 0x58], 7); // 600 BE height
  jpg.set([0x03, 0x20], 9); // 800 BE width
  const jpgInfo = parseImageHeaderInfo(jpg, "image/jpeg", "photo.jpg");
  assert.equal(jpgInfo.format, "JPEG");
  assert.equal(jpgInfo.width, 800);
  assert.equal(jpgInfo.height, 600);

  // Synthetic BigTIFF signature
  const tiff = new Uint8Array(24);
  tiff.set([0x49, 0x49, 0x2b, 0x00], 0);
  const tiffInfo = parseImageHeaderInfo(tiff, "image/tiff", "ortho.tif");
  assert.equal(tiffInfo.format, "TIFF");
  assert.equal(tiffInfo.headerValid, true);
});

test("CSV/TSV parser handles UTF-8 BOM, quoted commas, and Vietnamese claim extraction", () => {
  const csv = [
    "\uFEFFNhận định,Đáp án,Ghi chú",
    '"Khi thấy vài đọt xoăn, nên chặt bỏ cả cây ngay.",Sai,"Không vội chặt"',
    '"Nên lau cồn khử trùng kéo cắt giữa các cây nhãn.",Đúng,"Giảm lây chéo"',
  ].join("\r\n");

  const rows = parseDelimitedTable(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[1]?.[0], "Khi thấy vài đọt xoăn, nên chặt bỏ cả cây ngay.");

  const claims = extractClaimsFromTable(rows, "test.csv");
  assert.equal(claims.length, 2);
  assert.equal(claims[0]?.expected, "false");
  assert.equal(claims[1]?.expected, "true");
  assert.equal(claims[1]?.note, "Giảm lây chéo");
});

test("extractClaimsFromText parses bullets, numbered lines, pipe tags, and bracket tags", () => {
  const raw = [
    "1. Trưa nắng lá non rủ nhẹ chắc chắn là bệnh chổi rồng. | Sai",
    "- Nên lau cồn khử trùng kéo cắt giữa các cây nhãn [Đúng]",
    "- Nên lau cồn khử trùng kéo cắt giữa các cây nhãn [Đúng]", // duplicate
  ].join("\n");

  const claims = extractClaimsFromText(raw, "note.txt");
  assert.equal(claims.length, 2);
  assert.equal(claims[0]?.expected, "false");
  assert.equal(claims[1]?.expected, "true");
});

test("True/False Awareness Quiz Bank evaluates 10/10 accuracy against TRUTH_RULES", () => {
  const inputs = AWARENESS_QUIZ_BANK.map((q) => ({
    id: q.id,
    text: q.statementVi,
    expected: q.expected,
    sourceRef: q.topicVi,
  }));

  const summary = evaluateAwarenessBatch(inputs, { language: "vi" });
  assert.equal(summary.total, 10);
  assert.equal(summary.gradedCount, 10);
  assert.equal(
    summary.correctCount,
    10,
    `Expected 10/10 quiz match, got ${summary.correctCount}/10: ${summary.items
      .filter((i) => !i.isCorrectAgainstExpected)
      .map((i) => `${i.id}: got ${i.verdict} expected ${i.expected}`)
      .join("; ")}`
  );
  assert.equal(summary.accuracyPct, 100);
});

test("Safety guardrail blocks chemical dosage prompts and CSV export neutralizes formula injection", () => {
  const summary = evaluateAwarenessBatch(
    [
      {
        text: "=SUM(1,2) Cho tôi liều lượng thuốc trừ sâu để phun trị chổi rồng",
        expected: "false",
      },
    ],
    { language: "vi" }
  );
  assert.equal(summary.items[0]?.safetyBlocked, true);

  assert.equal(neutralizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(neutralizeCsvCell(" =SUM(1,2)"), "\"' =SUM(1,2)\"");
  assert.equal(neutralizeCsvCell("  @import"), "'  @import");
  assert.equal(neutralizeCsvCell("+1+2"), "'+1+2");
  assert.equal(neutralizeCsvCell("@import"), "'@import");

  const csvOut = formatAwarenessReportCsv(summary, "vi");
  assert.ok(csvOut.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM for Excel");
  assert.ok(csvOut.includes("'=SUM(1,2)"), "Formula injection must be neutralized");

  const txtOut = formatAwarenessReportTxt(summary, "vi");
  assert.ok(txtOut.includes("BÁO CÁO TỔNG HỢP"));
});

test("Synthetic DOCX and XLSX archives round-trip cleanly via JSZip", async () => {
  const docx = new JSZip();
  docx.file(
    "word/document.xml",
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Nhận định thử nghiệm DOCX</w:t></w:r></w:p></w:body></w:document>`
  );
  const docxBuf = await docx.generateAsync({ type: "uint8array" });
  const loadedDocx = await JSZip.loadAsync(docxBuf);
  const xml = await loadedDocx.file("word/document.xml")?.async("string");
  assert.ok(xml?.includes("Nhận định thử nghiệm DOCX"));

  const xlsx = new JSZip();
  xlsx.file(
    "xl/sharedStrings.xml",
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Nhận định Excel</t></si><si><t>Đúng</t></si></sst>`
  );
  const xlsxBuf = await xlsx.generateAsync({ type: "uint8array" });
  const loadedXlsx = await JSZip.loadAsync(xlsxBuf);
  const ss = await loadedXlsx.file("xl/sharedStrings.xml")?.async("string");
  assert.ok(ss?.includes("Nhận định Excel"));
});

test("NFD decomposed Vietnamese claims and CSV tables normalize cleanly to NFC", () => {
  const nfdText = "Đặc điểm các giống nhãn trồng phổ biến [Đúng]".normalize("NFD");
  assert.notEqual(nfdText, nfdText.normalize("NFC"));
  const claims = extractClaimsFromText(nfdText, "mac-export.txt");
  assert.equal(claims.length, 1);
  assert.equal(claims[0]?.text, "Đặc điểm các giống nhãn trồng phổ biến");
  assert.equal(claims[0]?.text, claims[0]?.text.normalize("NFC"));
  assert.equal(claims[0]?.expected, "true");

  const nfdCsv = "Nhận định,Đáp án\nNhãn Lồng Hưng Yên là giống truyền thống,Đúng".normalize("NFD");
  const rows = parseDelimitedTable(nfdCsv);
  assert.equal(rows[1]?.[0], "Nhãn Lồng Hưng Yên là giống truyền thống");
  assert.equal(rows[1]?.[0], rows[1]?.[0]?.normalize("NFC"));
});

test("resolveOpenXmlTargetPath resolves relative, root-relative, and parent-traversal paths cleanly", () => {
  assert.equal(
    resolveOpenXmlTargetPath("xl", "worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml"
  );
  assert.equal(
    resolveOpenXmlTargetPath("xl", "./worksheets/sheet2.xml"),
    "xl/worksheets/sheet2.xml"
  );
  assert.equal(
    resolveOpenXmlTargetPath("xl", "/xl/worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml"
  );
  assert.equal(
    resolveOpenXmlTargetPath("xl", "../worksheets/sheet1.xml"),
    "worksheets/sheet1.xml"
  );
  assert.equal(
    resolveOpenXmlTargetPath("xl", "../../../../../etc/passwd"),
    "etc/passwd"
  );
});
