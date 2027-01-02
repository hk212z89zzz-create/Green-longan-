import assert from "node:assert/strict";
import { test } from "node:test";
import {
  normalizeAndVerifyProbs,
  verifyScreeningInvariant,
} from "../src/shared/contracts.ts";
import { decideStatus, DEFAULT_CONF_THRESHOLD } from "../src/shared/longan.ts";
import {
  detectLocalWebCommand,
  extractCommandMarker,
  formatWebCommandNotice,
  inspectApiKeyValue,
  inspectDevPasscodeStrength,
  normalizeEnvPasscode,
  validateExplainRequest,
  validateExternalBaseUrl,
  validateWebCommand,
} from "../src/shared/webCommands.ts";
import { buildTrainingManifestCsv } from "../src/shared/training.ts";
import { buildUserReportsCsv } from "../src/shared/userReports.ts";
import {
  AUTO_BRIDGE_DEFAULT_ENABLED,
  BASIC_TRAIN_MAX_BATCH,
  DEV_TRAIN_MAX_BATCH,
  resolveTrainBatchTierLimit,
} from "../src/shared/selfPlayTrainer.ts";
import { validateAndScreenLearnedCandidate } from "../src/shared/trainableKnowledge.ts";
import {
  buildXlsxWorksheetXml,
  colIndexToLetters,
  computeColumnStats,
  computeSheetStats,
  createEmptyNote,
  createEmptySheet,
  parseNumericCell,
  parseTsvClipboard,
  parseUiScalePreset,
  resolveEffectiveUiScale,
  serializeDocToCsv,
  serializeDocToMarkdown,
  serializeDocToTxt,
  serializeDocToWordDoc,
} from "../src/shared/workspaceDocs.ts";
import {
  LONGAN_DISEASE_FILTERS,
  LONGAN_DISEASE_GROUPS,
  findLonganDiseaseById,
} from "../src/shared/longanDiseases.ts";
import {
  ANSWERING_TIPS,
  analyzeWorkspaceDocuments,
  clusterOrchardLogsBySimilarity,
  computeNumericSeriesStats,
  detectAgentDataIntent,
  forecastOrchardTrend,
  rankLonganDiseasesByContext,
  runAgentDataAlgorithms,
} from "../src/shared/agentDataEngine.ts";
import { sanitizeWebResults } from "../src/shared/references.ts";

test("validateWebCommand accepts only the 7 allowlisted commands", () => {
  assert.deepEqual(validateWebCommand({ type: "open_camera" }), {
    type: "open_camera",
  });
  assert.deepEqual(validateWebCommand({ type: "open_file_picker" }), {
    type: "open_file_picker",
  });
  assert.deepEqual(validateWebCommand({ type: "open_faq" }), {
    type: "open_faq",
  });
  assert.deepEqual(validateWebCommand({ type: "open_guide" }), {
    type: "open_guide",
  });
  assert.deepEqual(validateWebCommand({ type: "request_clear_chat" }), {
    type: "request_clear_chat",
  });
  assert.deepEqual(
    validateWebCommand({ type: "switch_language", language: "en" }),
    { type: "switch_language", language: "en" }
  );
  assert.deepEqual(
    validateWebCommand({ type: "set_engine_mode", mode: "local" }),
    { type: "set_engine_mode", mode: "local" }
  );

  // Reject unsafe or unknown commands.
  assert.equal(validateWebCommand(null), null);
  assert.equal(validateWebCommand([]), null);
  assert.equal(validateWebCommand({ type: "exec_js", code: "alert(1)" }), null);
  assert.equal(validateWebCommand({ type: "open_url", url: "https://evil.example" }), null);
  assert.equal(validateWebCommand({ type: "__proto__" }), null);
  assert.equal(validateWebCommand({ type: "switch_language", language: "fr" }), null);
  assert.equal(validateWebCommand({ type: "set_engine_mode", mode: "admin" }), null);
});

test("detectLocalWebCommand matches VI (with/without diacritics) & EN, ignores analytical questions", () => {
  assert.deepEqual(detectLocalWebCommand("Mở camera chụp lá giúp tôi"), {
    type: "open_camera",
  });
  assert.deepEqual(detectLocalWebCommand("mo camera chup la"), {
    type: "open_camera",
  });
  assert.deepEqual(detectLocalWebCommand("Open camera please"), {
    type: "open_camera",
  });
  assert.deepEqual(detectLocalWebCommand("Chuyển sang tiếng Anh"), {
    type: "switch_language",
    language: "en",
  });
  assert.deepEqual(detectLocalWebCommand("switch to vietnamese"), {
    type: "switch_language",
    language: "vi",
  });
  assert.deepEqual(detectLocalWebCommand("dùng mobilenet"), {
    type: "set_engine_mode",
    mode: "local",
  });
  assert.deepEqual(detectLocalWebCommand("chuyển sang AI ngoài"), {
    type: "set_engine_mode",
    mode: "cloud",
  });
  assert.deepEqual(detectLocalWebCommand("che do tu dong"), {
    type: "set_engine_mode",
    mode: "auto",
  });
  assert.deepEqual(detectLocalWebCommand("xóa cuộc trò chuyện"), {
    type: "request_clear_chat",
  });

  // Never fire UI actions for genuine disease questions.
  assert.equal(
    detectLocalWebCommand("Tại sao lá nhãn non bị xoăn khi mở camera chụp?"),
    null
  );
  assert.equal(
    detectLocalWebCommand("Bệnh chổi rồng khác gì với cháy lá do nắng?"),
    null
  );
  assert.equal(
    detectLocalWebCommand("Why do young longan leaves curl in witches broom?"),
    null
  );

  // Notice messages stay warm and bilingual.
  assert.match(formatWebCommandNotice({ type: "open_camera" }, "vi"), /tôi/i);
  assert.match(formatWebCommandNotice({ type: "open_camera" }, "en"), /camera/i);
});

test("extractCommandMarker strips [[CMD:...]] cleanly and rejects invalid markers", () => {
  const valid = extractCommandMarker(
    'Tôi mở camera ngay nhé. [[CMD:{"type":"open_camera"}]]'
  );
  assert.equal(valid.cleanText, "Tôi mở camera ngay nhé.");
  assert.deepEqual(valid.command, { type: "open_camera" });

  const disallowed = extractCommandMarker(
    'Chào bạn [[CMD:{"type":"delete_database"}]]'
  );
  assert.equal(disallowed.cleanText, "Chào bạn");
  assert.equal(disallowed.command, null);

  const malformed = extractCommandMarker('Xin chào [[CMD:{not json}]]');
  assert.equal(malformed.cleanText, "Xin chào");
  assert.equal(malformed.command, null);

  const plain = extractCommandMarker("Lá nhãn này nhìn xanh đều.");
  assert.equal(plain.cleanText, "Lá nhãn này nhìn xanh đều.");
  assert.equal(plain.command, null);
});

test("validateExternalBaseUrl blocks SSRF / plaintext / credential URLs and allows OpenRouter HTTPS", () => {
  assert.equal(
    validateExternalBaseUrl("https://openrouter.ai/api/v1/"),
    "https://openrouter.ai/api/v1"
  );
  assert.equal(validateExternalBaseUrl("http://openrouter.ai/api/v1"), null);
  assert.equal(validateExternalBaseUrl("https://localhost:3000/v1"), null);
  assert.equal(validateExternalBaseUrl("https://127.0.0.1/v1"), null);
  assert.equal(validateExternalBaseUrl("https://10.0.0.5/v1"), null);
  assert.equal(validateExternalBaseUrl("https://169.254.169.254/latest"), null);
  assert.equal(validateExternalBaseUrl("https://192.168.1.1/v1"), null);
  assert.equal(validateExternalBaseUrl("https://user:pass@openrouter.ai/api/v1"), null);
  assert.equal(validateExternalBaseUrl("not-a-url"), null);
});

test("validateExplainRequest enforces 3-class contract and clamps values safely", () => {
  const bad = validateExplainRequest({ label: "benh_la", confidence: 0.9 });
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.equal(bad.error.status, 400);
  }

  const good = validateExplainRequest({
    language: "vi",
    label: "choi_rong",
    confidence: 1.8,
    threshold: 0.1,
    source: "mobilenet_tfjs",
    probs: { choi_rong: 0.82, healthy: 0.12, khong_phai_la_nhan: 0.06 },
    observations: ["a", "b", "c", "d", "e"],
    chatContext: Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `msg ${i}`,
    })),
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.value.confidence, 1);
    assert.equal(good.value.threshold, DEFAULT_CONF_THRESHOLD);
    assert.equal(good.value.observations.length, 4);
    assert.ok(good.value.chatContext.length <= 12);
    const sum =
      good.value.probs.choi_rong +
      good.value.probs.healthy +
      good.value.probs.khong_phai_la_nhan;
    assert.ok(Math.abs(sum - 1) < 1e-6);
  }
});

test("MobileNetV2 JSON and external AI JSON yield identical threshold decisions and satisfy invariants", () => {
  const sampleProbs = { choi_rong: 0.64, healthy: 0.3, khong_phai_la_nhan: 0.06 };
  const pLocal = normalizeAndVerifyProbs(sampleProbs, "choi_rong", 0.64);
  const pCloud = normalizeAndVerifyProbs(sampleProbs, "choi_rong", 0.64);
  assert.deepEqual(pLocal, pCloud);

  const dLocal = decideStatus("choi_rong", pLocal.choi_rong, DEFAULT_CONF_THRESHOLD);
  const dCloud = decideStatus("choi_rong", pCloud.choi_rong, DEFAULT_CONF_THRESHOLD);
  assert.equal(dLocal.status, "uncertain");
  assert.equal(dLocal.status, dCloud.status);

  const inv = verifyScreeningInvariant({
    label: "choi_rong",
    confidence: pLocal.choi_rong,
    status: dLocal.status,
    probs: pLocal,
    threshold: DEFAULT_CONF_THRESHOLD,
  });
  assert.equal(inv.ok, true);
});

test("inspectApiKeyValue rejects empty, placeholders, short strings, and reused Dev Mode passcodes", () => {
  assert.equal(inspectApiKeyValue(""), "missing");
  assert.equal(inspectApiKeyValue("   "), "missing");
  assert.equal(inspectApiKeyValue("MY_GEMINI_API_KEY"), "placeholder");
  assert.equal(inspectApiKeyValue("MY_EXTERNAL_API_KEY"), "placeholder");
  assert.equal(inspectApiKeyValue("placeholder"), "placeholder");
  assert.equal(inspectApiKeyValue("my-passcode-1234", "my-passcode-1234"), "matches_dev_passcode");
  assert.equal(inspectApiKeyValue("shortword"), "too_short");
  assert.equal(
    inspectApiKeyValue("sk-or-v1-0123456789abcdef0123456789abcdef", "different-pass"),
    "ok"
  );
  assert.equal(
    inspectApiKeyValue("AIzaSyDummyValidLengthKeyValue1234567890", "different-pass"),
    "ok"
  );
});

test("inspectDevPasscodeStrength and normalizeEnvPasscode reject placeholders and handle quotes cleanly", () => {
  assert.equal(normalizeEnvPasscode(""), "");
  assert.equal(normalizeEnvPasscode("MY_DEV_MODE_PASSCODE"), "");
  assert.equal(normalizeEnvPasscode('"MY_DEV_MODE_PASSCODE"'), "");
  assert.equal(normalizeEnvPasscode("YOUR_PASSCODE"), "");
  assert.equal(normalizeEnvPasscode("changeme"), "");
  assert.equal(normalizeEnvPasscode('  "StrongPass#2027"  '), "StrongPass#2027");

  assert.equal(inspectDevPasscodeStrength(""), "missing");
  assert.equal(inspectDevPasscodeStrength("   "), "missing");
  assert.equal(inspectDevPasscodeStrength("MY_DEV_MODE_PASSCODE"), "missing");
  assert.equal(inspectDevPasscodeStrength("abc123"), "weak");
  assert.equal(inspectDevPasscodeStrength("onlyletterslongenough"), "weak");
  assert.equal(inspectDevPasscodeStrength("123456789012345"), "weak");
  assert.equal(inspectDevPasscodeStrength("devsampleword"), "weak");
  assert.equal(inspectDevPasscodeStrength("StrongPass#2027"), "ok");
  assert.equal(inspectDevPasscodeStrength('"StrongPass#2027"'), "ok");
  assert.equal(inspectDevPasscodeStrength("longan-tree-2027!"), "ok");
});

test("Training manifest and user report CSV exports neutralize formula triggers including leading whitespace", () => {
  const manifestCsv = buildTrainingManifestCsv([
    {
      id: "id_1",
      fileName: "=CMD|' /C calc'!A0.jpg",
      relativePath: " =SUM(1,2)/img.jpg",
      contentHash: "hash1",
      sizeBytes: 1024,
      label: "choi_rong",
      originalLabel: "choi_rong",
      split: "train",
      labelSource: "folder",
      stemValid: true,
      reviewStatus: "pending",
      reviewNote: "+1+2",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ]);
  assert.ok(manifestCsv.includes("'=CMD|"), "Leading '=' in fileName must be quoted/prefixed");
  assert.ok(manifestCsv.includes("' =SUM(1,2)"), "Leading whitespace before '=' must be neutralized");
  assert.ok(manifestCsv.includes("'+1+2"), "Leading '+' in reviewNote must be neutralized");

  const reportCsv = buildUserReportsCsv([
    {
      id: "rep_1",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      category: "bug",
      rating: 4,
      message: ' =HYPERLINK("https://example.com","click")',
      language: "vi",
      deviceKind: "desktop",
      includeContext: false,
      consentGiven: true,
      receiverInbox: "project_inbox",
      receiverStatus: "new",
      receiverNote: "@SUM(1,1)",
      syncStatus: "local_only",
    },
  ]);
  assert.ok(reportCsv.includes("' =HYPERLINK"), "Whitespace-prefixed formula in report message must be neutralized");
  assert.ok(reportCsv.includes("'@SUM(1,1)"), "Leading '@' in receiverNote must be neutralized");
});

test("Wi-Fi auto-bridge defaults ON and tiered self-play batch limits enforce public vs Dev caps", () => {
  assert.equal(AUTO_BRIDGE_DEFAULT_ENABLED, true);
  assert.equal(BASIC_TRAIN_MAX_BATCH, 5);
  assert.equal(DEV_TRAIN_MAX_BATCH, 8);

  assert.deepEqual(resolveTrainBatchTierLimit(false, 8), {
    tier: "basic",
    maxBatch: 5,
    effectiveCount: 5,
  });
  assert.deepEqual(resolveTrainBatchTierLimit(false, 3), {
    tier: "basic",
    maxBatch: 5,
    effectiveCount: 3,
  });
  assert.deepEqual(resolveTrainBatchTierLimit(false, 0), {
    tier: "basic",
    maxBatch: 5,
    effectiveCount: 1,
  });
  assert.deepEqual(resolveTrainBatchTierLimit(true, 12), {
    tier: "dev",
    maxBatch: 8,
    effectiveCount: 8,
  });
  assert.deepEqual(resolveTrainBatchTierLimit(true, 6), {
    tier: "dev",
    maxBatch: 8,
    effectiveCount: 6,
  });
});

test("Learned candidate safety screening routes Google AI drafts to pending and blocks pesticide dosages", () => {
  const safeDraft = validateAndScreenLearnedCandidate(
    {
      category: "disease",
      qVi: "Dấu hiệu sớm của bệnh chổi rồng trên cây nhãn?",
      aVi:
        "Đọt non thường mọc chùm dày, lá nhỏ biến dạng và xanh nhạt. Bạn nên liên hệ cán bộ khuyến nông địa phương để kiểm tra chính xác.",
      synonyms: ["choi rong", "dot non xoan"],
    },
    { defaultSource: "gemini_bridge", defaultStatus: "pending" }
  );
  assert.equal(safeDraft.ok, true);
  assert.equal(safeDraft.record.status, "pending");
  assert.equal(safeDraft.record.source, "gemini_bridge");

  const unsafeDosage = validateAndScreenLearnedCandidate(
    {
      category: "disease",
      qVi: "Cách pha thuốc trị chổi rồng?",
      aVi: "Bạn pha 20 ml thuốc sâu vào 16 lít nước rồi phun khắp vườn.",
    },
    { defaultSource: "gemini_bridge", defaultStatus: "pending" }
  );
  assert.equal(unsafeDosage.ok, false);
  assert.equal(unsafeDosage.record.status, "blocked");

  const wrongSpelling = validateAndScreenLearnedCandidate(
    {
      category: "guidance",
      qVi: "Khi nghi ngờ bệnh chổi rồng nên làm gì?",
      aVi: "Tôi khuyên dùng cách đánh dấu cành sớm rồi hỏi cán bộ xã.",
    },
    { defaultSource: "gemini_bridge", defaultStatus: "pending" }
  );
  assert.equal(wrongSpelling.ok, false);
  assert.equal(wrongSpelling.record.status, "blocked");
});

test("resolveEffectiveUiScale adapts auto mode cleanly across viewports and honors 85-115% presets", () => {
  assert.equal(parseUiScalePreset("auto"), "auto");
  assert.equal(parseUiScalePreset("95"), 95);
  assert.equal(parseUiScalePreset("115"), 115);
  assert.equal(parseUiScalePreset("999"), "auto");

  assert.equal(resolveEffectiveUiScale("auto", 320, 700), 90);
  assert.equal(resolveEffectiveUiScale("auto", 375, 812), 94);
  assert.equal(resolveEffectiveUiScale("auto", 768, 1024), 96);
  assert.equal(resolveEffectiveUiScale("auto", 1280, 720), 98);
  assert.equal(resolveEffectiveUiScale("auto", 1440, 900), 100);
  assert.equal(resolveEffectiveUiScale("auto", 1920, 1080), 103);

  assert.equal(resolveEffectiveUiScale(85, 1920, 1080), 85);
  assert.equal(resolveEffectiveUiScale(115, 320, 600), 115);
});

test("spreadsheet helpers compute column stats, convert column letters, and parse TSV pastes", () => {
  assert.equal(colIndexToLetters(0), "A");
  assert.equal(colIndexToLetters(25), "Z");
  assert.equal(colIndexToLetters(26), "AA");

  assert.equal(parseNumericCell("1,250.5"), 1250.5);
  assert.equal(parseNumericCell("120"), 120);
  assert.equal(parseNumericCell("  -4.5  "), -4.5);
  assert.equal(parseNumericCell("Khỏe mạnh"), null);

  const tsv = parseTsvClipboard("Cây\tSản lượng\r\nC1\t10\nC2\t20\n");
  assert.equal(tsv.length, 3);
  assert.deepEqual(tsv[1], ["C1", "10"]);

  const sheet = createEmptySheet("vi", 3, 3);
  sheet.title = "Bảng thử";
  sheet.columns = ["Cây", "Điểm", "Ghi chú"];
  sheet.rows = [
    ["A1", "10", "ổn"],
    ["A2", "20", "tốt"],
    ["A3", "", "chưa rõ"],
  ];
  const col1 = computeColumnStats(sheet, 1);
  assert.equal(col1.numericCount, 2);
  assert.equal(col1.sum, 30);
  assert.equal(col1.avg, 15);
  assert.equal(col1.nonEmptyCount, 2);

  const allStats = computeSheetStats(sheet);
  assert.equal(allStats.sum, 30);
  assert.equal(allStats.numericCount, 2);
  assert.equal(allStats.filledCells, 8);
});

test("workspace exporters neutralize formula injection and escape XML properly", () => {
  const sheet = createEmptySheet("vi", 2, 3);
  sheet.title = "Báo cáo <A&B>";
  sheet.columns = ["Tên", "Công thức"];
  sheet.rows = [
    ["=SUM(1,2)", " =HYPERLINK(\"http://x\")"],
    ["+cmd", "@risk"],
    ["12.5", "An toàn & <rõ>"],
  ];

  const csv = serializeDocToCsv(sheet);
  assert.ok(csv.includes("'=SUM(1,2)"), "CSV must neutralize leading =");
  assert.ok(csv.includes("' =HYPERLINK"), "CSV must neutralize whitespace + =");
  assert.ok(csv.includes("'+cmd"), "CSV must neutralize leading +");
  assert.ok(csv.includes("'@risk"), "CSV must neutralize leading @");

  const xml = buildXlsxWorksheetXml(sheet);
  assert.ok(xml.includes("&lt;rõ&gt;"), "XLSX XML must escape angle brackets");
  assert.ok(xml.includes("&apos;=SUM(1,2)"), "XLSX XML must neutralize leading = with XML-escaped apostrophe");
  assert.ok(xml.includes('<c r="A4"><v>12.5</v></c>'), "Numeric cells should export as numeric value nodes");

  const note = createEmptyNote("vi");
  note.title = "Ghi chú kiểm tra <script>alert(1)</script>";
  note.content = "Dòng 1: Đọt non ổn.\nDòng 2: <b>An toàn</b>";
  assert.ok(serializeDocToTxt(note).includes("Ghi chú kiểm tra"));
  assert.ok(serializeDocToMarkdown(note).startsWith("# Ghi chú kiểm tra"));
  assert.ok(serializeDocToMarkdown(sheet).includes("| Tên | Công thức |"));

  const wordNote = serializeDocToWordDoc(note);
  assert.ok(wordNote.includes("Times New Roman"), "Word .doc export must declare Times New Roman");
  assert.ok(wordNote.includes("&lt;script&gt;"), "Word .doc export must escape HTML/script tags");
  assert.ok(wordNote.includes("&lt;b&gt;An toàn&lt;/b&gt;"), "Word .doc export must escape body HTML tags");

  const wordSheet = serializeDocToWordDoc(sheet);
  assert.ok(wordSheet.includes("<table"), "Word .doc export of sheet must include table");
  assert.ok(wordSheet.includes("&apos;=SUM(1,2)"), "Word .doc export of sheet must neutralize formula triggers");
});

test("LONGAN_DISEASE_GROUPS covers 5 safe bilingual disease/pest categories with no dosages", () => {
  const expectedIds = ["choi_rong", "moc_suong", "than_thu", "dom_la", "sau_hai"];
  assert.deepEqual(
    LONGAN_DISEASE_GROUPS.map((g) => g.id),
    expectedIds
  );
  assert.equal(LONGAN_DISEASE_FILTERS.length, 6);
  const dosagePattern = /\d+\s*(ml|g|cc)\s*\/?\s*(l|lít|lit|binh|bình)/i;
  for (const group of LONGAN_DISEASE_GROUPS) {
    assert.ok(group.nameVi.length > 0 && group.nameEn.length > 0);
    assert.ok(group.symptomsVi.length >= 2 && group.symptomsEn.length >= 2);
    assert.ok(group.preventionVi.length >= 2 && group.preventionEn.length >= 2);
    const combined = [
      ...group.symptomsVi,
      ...group.preventionVi,
      group.weatherRiskVi,
      group.lookalikeVi,
    ].join(" ");
    assert.equal(
      dosagePattern.test(combined),
      false,
      `Group ${group.id} must not prescribe chemical dosages`
    );
    assert.equal(findLonganDiseaseById(group.id).id, group.id);
  }
  assert.ok(ANSWERING_TIPS.length >= 5);
  for (const tip of ANSWERING_TIPS) {
    assert.ok(tip.textVi.length > 10 && tip.textEn.length > 10);
  }
});

test("Agent data algorithms compute stats, IQR outliers, ranking, clustering, and trends", () => {
  const stats = computeNumericSeriesStats([10, 12, 11, 13, 12, 95]);
  assert.ok(stats !== null);
  if (stats) {
    assert.equal(stats.count, 6);
    assert.equal(stats.min, 10);
    assert.equal(stats.max, 95);
    assert.equal(stats.median, 12);
    assert.ok(stats.stdDev > 25);
    assert.deepEqual(stats.outlierIndices, [5]);
  }

  const sheet = createEmptySheet("vi", 3, 6);
  sheet.title = "Sổ sản lượng";
  sheet.columns = ["Cây", "Kg", "Ghi chú"];
  sheet.rows = [
    ["A1", "10", "ổn"],
    ["A2", "12", "ổn"],
    ["A3", "11", "ổn"],
    ["A4", "13", "tốt"],
    ["A5", "12", "tốt"],
    ["A6", "95", "đột biến"],
  ];
  const docAnalysis = analyzeWorkspaceDocuments([sheet, createEmptyNote("vi")]);
  assert.equal(docAnalysis.sheetCount, 1);
  assert.equal(docAnalysis.noteCount, 1);
  assert.equal(docAnalysis.columns.length, 1);
  assert.equal(docAnalysis.columns[0]?.topRowLabel, "A6");
  assert.deepEqual(docAnalysis.columns[0]?.outlierLabels, ["A6"]);

  const ranked = rankLonganDiseasesByContext(
    "quả non bị tơ trắng mốc sương rụng nhiều khi ẩm",
    {
      regionId: "hung_yen",
      regionNameVi: "Hưng Yên",
      regionNameEn: "Hung Yen",
      temperatureC: 25,
      humidityPct: 88,
      precipitationMm: 14,
      rainChancePct: 75,
      windKmh: 10,
      fetchedAt: "2027-01-01T00:00:00.000Z",
      isCached: false,
      isSeasonalFallback: false,
      riskLevel: "elevated",
      noteVi: "Ẩm cao",
      noteEn: "Humid",
      sourceLabel: "Open-Meteo",
    },
    []
  );
  assert.equal(ranked[0]?.id, "moc_suong");
  assert.ok((ranked[0]?.score ?? 0) >= 60);

  const logs = [
    {
      id: "l1",
      treeTag: "A1",
      normalizedTag: "a1",
      variety: "Nhãn lồng",
      statusLabel: "binh_thuong" as const,
      confidence: 0.9,
      note: "la xanh tot",
      weatherRisk: "low" as const,
      createdAt: "2027-01-01T00:00:00.000Z",
    },
    {
      id: "l2",
      treeTag: "A2",
      normalizedTag: "a2",
      variety: "Nhãn lồng",
      statusLabel: "theo_doi" as const,
      confidence: 0.65,
      note: "dot non hoi xoan",
      weatherRisk: "moderate" as const,
      createdAt: "2027-01-02T00:00:00.000Z",
    },
    {
      id: "l3",
      treeTag: "A3",
      normalizedTag: "a3",
      variety: "Nhãn lồng",
      statusLabel: "choi_rong_nghi" as const,
      confidence: 0.85,
      note: "dot non xoan bo choi",
      weatherRisk: "elevated" as const,
      createdAt: "2027-01-03T00:00:00.000Z",
    },
    {
      id: "l4",
      treeTag: "A4",
      normalizedTag: "a4",
      variety: "Nhãn lồng",
      statusLabel: "choi_rong_nghi" as const,
      confidence: 0.82,
      note: "dot non xoan bo choi chum",
      weatherRisk: "elevated" as const,
      createdAt: "2027-01-04T00:00:00.000Z",
    },
  ];
  const clusters = clusterOrchardLogsBySimilarity(logs);
  assert.ok(clusters.length >= 2);
  assert.equal(clusters[0]?.dominantStatus, "choi_rong_nghi");
  assert.equal(clusters[0]?.count, 2);

  const incTrend = forecastOrchardTrend(logs);
  assert.equal(incTrend.direction, "increasing");
  assert.ok(incTrend.slope > 0.5);

  const shortTrend = forecastOrchardTrend(logs.slice(0, 2));
  assert.equal(shortTrend.direction, "insufficient");

  assert.equal(
    detectAgentDataIntent("Phân tích bảng tính và xu hướng sổ vườn").anyTriggered,
    true
  );
  assert.equal(detectAgentDataIntent("Xin chào bạn").anyTriggered, false);

  const exec = runAgentDataAlgorithms({
    query: "Phân tích bảng tính hiện tại, dự báo xu hướng và xếp hạng bệnh mốc sương",
    workspaceDocs: [sheet],
    orchardLogs: logs,
    weather: null,
  });
  assert.equal(exec.triggered, true);
  assert.ok(exec.responseVi.includes("A6"));
  assert.ok(exec.responseVi.includes("Mốc sương") || exec.responseVi.includes("mốc sương"));
  assert.ok(exec.stepsVi.length === 3);
  assert.ok(exec.stepsEn.length === 3);
});

test("sanitizeWebResults filters unsafe URLs, deduplicates, derives displayDomain, and caps at 6", () => {
  const cleaned = sanitizeWebResults([
    { url: "javascript:alert(1)", title: "Bad JS" },
    { url: "http://127.0.0.1:3000/admin", title: "Local SSRF" },
    { url: "https://localhost/secret", title: "Localhost" },
    {
      id: "g1",
      url: "https://www.khuyennongvn.gov.vn/benh-choi-rong",
      title: "Bệnh chổi rồng hại nhãn",
      snippet: "Hướng dẫn cắt bỏ cành bệnh và vệ sinh vườn.",
      provider: "google_search",
    },
    {
      id: "g1_dup",
      url: "https://www.khuyennongvn.gov.vn/benh-choi-rong",
      title: "Duplicate URL",
      provider: "google_search",
    },
    {
      url: "https://vi.wikipedia.org/wiki/Nh%C3%A3n",
      title: "Nhãn – Wikipedia",
      displayDomain: "vi.wikipedia.org › wiki",
      snippet: "Cây nhãn (Dimocarpus longan) thuộc họ Bồ hòn.",
      provider: "wikipedia",
    },
    { url: "https://example.org/a", title: "Res 3", provider: "web_search" },
    { url: "https://example.org/b", title: "Res 4", provider: "unknown_provider" },
    { url: "https://example.org/c", title: "Res 5" },
    { url: "https://example.org/d", title: "Res 6" },
    { url: "https://example.org/e", title: "Res 7 should drop" },
  ]);

  assert.equal(cleaned.length, 6);
  assert.equal(cleaned[0]?.displayDomain, "khuyennongvn.gov.vn");
  assert.equal(cleaned[0]?.provider, "google_search");
  assert.equal(cleaned[1]?.displayDomain, "vi.wikipedia.org › wiki");
  assert.equal(cleaned[1]?.provider, "wikipedia");
  assert.equal(cleaned[3]?.provider, "web_search");
  assert.ok(!cleaned.some((r) => r.title.includes("Res 7")));
});