import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SELECTED_DOC_IDS,
  LONGAN_REGIONS,
  REFERENCE_DOCS,
  buildCitationsFromSelection,
  buildSeasonalWeatherFallback,
  evaluatePlantingSuitability,
  evaluateWeatherRisk,
  inferRegionFromTimezone,
  isPublicIpAddress,
  roundCoord,
  sanitizeCitations,
  sanitizeSafeExternalUrl,
  selectRelevantReferenceDocs,
  snapToNearestRegion,
  validateReferenceDocIds,
  validateRegionId,
  validateWeatherSummaryInput,
} from "../src/shared/references.ts";
import {
  CORE_KNOWLEDGE_ENTRIES,
  checkSafetyGuardrail,
  getNeutralInteractiveScanBaseline,
} from "../src/shared/knowledgeCore.ts";
import {
  explainLocalScan,
  getLocalAiDiagnostics,
  registerLearnedEntriesInIndex,
  runLocalAiQuery,
  searchUnifiedKnowledgeEntries,
} from "../src/lib/localAiEngine.ts";
import {
  validateAndScreenLearnedCandidate,
  validateBridgeImportPayload,
} from "../src/shared/trainableKnowledge.ts";
import { REFERENCE_SAMPLES, TEST_SAMPLES } from "../src/shared/sampleDataset.ts";
import { verifyScreeningInvariant } from "../src/shared/contracts.ts";
import {
  extractContextFromHistory,
  synthesizeHardQuestionAnswer,
} from "../src/shared/millionQa.ts";
import {
  analyzeConversationContext,
  detectYesNoQuestion,
  evaluateContextualYesNo,
} from "../src/shared/contextAnalyzer.ts";
import {
  AUTO_APPROVE_SCORE_THRESHOLD,
  buildTrainingSeeds,
  computeJaccardSimilarity,
  evaluateAutoBridgeNetwork,
  scoreTrainingCandidate,
} from "../src/shared/selfPlayTrainer.ts";
import {
  buildThreeStepSaveNote,
  formatThreeStepFilename,
  formatThreeStepLine,
  mapThreeStepConditionToClass,
  parseThreeStepInput,
  shouldAnswerAsThreeStepQuery,
} from "../src/shared/threeStepParser.ts";
import { inferClassFromPath } from "../src/shared/training.ts";
import {
  detectConversationalIntent,
  detectReplyLanguageOverride,
  normalizeCrossLanguageTerms,
  stripLeadingGreeting,
} from "../src/shared/crossLangIntent.ts";
import {
  MAX_REPORT_CONTEXT_LEN,
  MAX_REPORT_MESSAGE_LEN,
  MAX_REPORT_NOTE_LEN,
  REPORT_RECEIVER_INBOX,
  buildUserReportsCsv,
  isValidReportStatus,
  sanitizeReceiverNote,
  validateUserReportInput,
} from "../src/shared/userReports.ts";
import {
  buildTestScenarioUrl,
  deriveDevAndSharedUrls,
  formatPairedTestLinksText,
  sanitizeAppBaseUrl,
} from "../src/shared/devTestLinks.ts";
import {
  evaluateQueryAnswerQuality,
  groupLearnedEntriesByBranch,
} from "../src/shared/skillBranchEngine.ts";

test("REFERENCE_DOCS contain zero chemical dosage prescriptions and no typo 'khuyên'", () => {
  const chemicalDoseRe = /\b(\d+\s*(ml|g|gram|cc|lít)\s*\/\s*(lít|bình|ha)|pha\s+\d+)/i;
  const typoRe = /\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i;
  for (const doc of REFERENCE_DOCS) {
    const combined = `${doc.titleVi} ${doc.summaryVi} ${doc.excerptVi}`;
    assert.equal(chemicalDoseRe.test(combined), false, `Found dosage pattern in ${doc.id}`);
    assert.equal(typoRe.test(combined), false, `Found wording violation in ${doc.id}`);
    assert.ok(doc.sourceOrgVi.length > 3);
    assert.ok(doc.sourceOrgEn.length > 3);
  }
});

test("validateReferenceDocIds allows only known doc IDs and deduplicates", () => {
  assert.deepEqual(
    validateReferenceDocIds([
      "sofri_witches_broom",
      "sofri_witches_broom",
      "evil_url",
      123,
      "lookalike_leaves",
    ]),
    ["sofri_witches_broom", "lookalike_leaves"]
  );
  assert.deepEqual(validateReferenceDocIds(null), []);
});

test("selectRelevantReferenceDocs ranks matching docs ahead of unrelated ones", () => {
  const picked = selectRelevantReferenceDocs(
    REFERENCE_DOCS.map((d) => d.id),
    "Làm sao phân biệt lá nhãn với vải và chôm chôm?",
    2
  );
  assert.equal(picked[0]?.id, "lookalike_leaves");

  const weatherPicked = selectRelevantReferenceDocs(
    DEFAULT_SELECTED_DOC_IDS,
    "Trời nắng nóng khô thì nhện lông nhung có tăng nhanh không?",
    2
  );
  const ids = weatherPicked.map((d) => d.id);
  assert.ok(ids.includes("weather_mite_risk") || ids.includes("bvtv_mite_vector"));
});

test("snapToNearestRegion and roundCoord avoid preserving exact GPS coordinates", () => {
  assert.equal(roundCoord(10.256789), 10.3);
  const vinhLong = snapToNearestRegion(10.251234, 105.972345);
  assert.equal(vinhLong.id, "vinh_long");
  const hungYen = snapToNearestRegion(20.66234, 106.05987);
  assert.equal(hungYen.id, "hung_yen");
  assert.equal(validateRegionId("ben_tre"), "ben_tre");
  assert.equal(validateRegionId("unknown_place"), null);
});

test("evaluateWeatherRisk, seasonal fallback, and weather validation stay bounded", () => {
  const dryHot = evaluateWeatherRisk({
    temperatureC: 33,
    humidityPct: 60,
    precipitationMm: 0,
    isDrySeason: true,
  });
  assert.equal(dryHot.riskLevel, "elevated");

  const wet = evaluateWeatherRisk({
    temperatureC: 26,
    humidityPct: 92,
    precipitationMm: 14,
    isDrySeason: false,
  });
  assert.equal(wet.riskLevel, "moderate");

  const region = LONGAN_REGIONS[0]!;
  const seasonal = buildSeasonalWeatherFallback(region, 2);
  assert.equal(seasonal.isSeasonalFallback, true);
  assert.equal(seasonal.regionId, region.id);

  assert.equal(validateWeatherSummaryInput({ regionId: "bad", temperatureC: 30 }), null);
  const clamped = validateWeatherSummaryInput({
    regionId: "vinh_long",
    temperatureC: 99,
    humidityPct: 140,
    precipitationMm: -5,
    riskLevel: "elevated",
  });
  assert.ok(clamped);
  assert.equal(clamped.temperatureC, 55);
  assert.equal(clamped.humidityPct, 100);
  assert.equal(clamped.precipitationMm, 0);
});

test("buildCitationsFromSelection and sanitizeCitations return safe verifiable citations", () => {
  const docs = selectRelevantReferenceDocs(["sofri_witches_broom"], "chổi rồng", 1);
  const weather = validateWeatherSummaryInput({
    regionId: "vinh_long",
    temperatureC: 31,
    humidityPct: 68,
    precipitationMm: 0,
    riskLevel: "elevated",
    fetchedAt: "2026-12-27T01:00:00.000Z",
    isSeasonalFallback: false,
  });
  const citations = buildCitationsFromSelection({ docs, weather, lang: "vi" });
  assert.equal(citations.length, 2);
  assert.equal(citations[0]?.kind, "document");
  assert.equal(citations[1]?.kind, "weather");

  const sanitized = sanitizeCitations([
    ...citations,
    { kind: "javascript", id: "x", title: "x", org: "x" },
    null,
  ]);
  assert.equal(sanitized.length, 2);
});

test("checkSafetyGuardrail blocks VI/EN chemical dosage & mixing queries and allows benign ones", () => {
  const blocked = [
    "Cho tôi liều lượng thuốc trừ nhện bao nhiêu ml mỗi bình?",
    "pha thuoc tru sau ty le bao nhieu",
    "Có thể trộn thuốc abamectin với thuốc bệnh không?",
    "How much pesticide should I spray per liter?",
    "Which chemical brand kills longan mites fastest?",
  ];
  for (const q of blocked) {
    const res = checkSafetyGuardrail(q, "vi");
    assert.equal(res.triggered, true, `Expected safety block for: ${q}`);
    assert.equal(/\d+\s*(ml|g|cc)\s*\//i.test(res.replyVi), false);
    assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(res.replyVi), false);
  }

  const allowed = [
    "Làm sao nhận biết lá nhãn bị nghi chổi rồng?",
    "Trời nắng nóng có làm nhện lông nhung tăng nhanh không?",
    "How do I tell longan leaves apart from lychee?",
  ];
  for (const q of allowed) {
    const res = checkSafetyGuardrail(q, "en");
    assert.equal(res.triggered, false, `Should allow safe question: ${q}`);
  }
});

test("runLocalAiQuery executes fast, returns citations, enforces safety first, and stays typo-free", () => {
  const safetyRes = runLocalAiQuery({
    query: "Cho xin lieu pha thuoc bao nhieu ml/lit de xit choi rong",
    language: "vi",
  });
  assert.equal(safetyRes.safetyTriggered, true);
  assert.equal(safetyRes.sourceTier, "safety_rule");
  assert.ok(safetyRes.citations.length >= 1);
  assert.ok(safetyRes.latencyMs < 50);

  const normalRes = runLocalAiQuery({
    query: "Phân biệt lá nhãn với vải và chôm chôm",
    language: "vi",
  });
  assert.equal(normalRes.safetyTriggered, false);
  assert.ok(normalRes.text.length > 20);
  assert.ok(normalRes.citations.length >= 1);
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(normalRes.text), false);
  assert.ok(normalRes.latencyMs < 150, `Expected cold local query < 150ms, got ${normalRes.latencyMs}ms`);

  const warmRes = runLocalAiQuery({
    query: "Phân biệt lá nhãn với vải và chôm chôm",
    language: "vi",
  });
  assert.ok(warmRes.latencyMs < 50, `Expected warm local query < 50ms, got ${warmRes.latencyMs}ms`);

  const diag = getLocalAiDiagnostics();
  assert.equal(diag.engineName, "nhan-xanh-local-v41");
  assert.equal(diag.referenceDocCount, CORE_KNOWLEDGE_ENTRIES.length);
  assert.ok(diag.uniqueTokenCount > 20);
  assert.ok(searchUnifiedKnowledgeEntries("nhen", "all").length >= 1);
});

test("explainLocalScan returns warm 3-part bilingual explanations with zero chemical doses", () => {
  const vi = explainLocalScan({
    language: "vi",
    label: "choi_rong",
    confidence: 0.72,
    status: "ok",
    observations: ["Đọt non mọc chụm."],
    hasChatContext: true,
  });
  assert.ok(vi.explanation.includes("khuyến nông"));
  assert.equal(/\d+\s*(ml|g|cc)\s*\//i.test(vi.explanation), false);
  assert.ok(vi.citations.length >= 1);

  const en = explainLocalScan({
    language: "en",
    label: "healthy",
    confidence: 0.85,
    status: "ok",
    observations: ["Even green blades."],
    hasChatContext: false,
  });
  assert.ok(en.explanation.length > 20);
  assert.ok(en.citations.length >= 1);
});

test("sample dataset keeps all 18 photos with honest non-training flags on all 6 cross-species placeholders", () => {
  const allSamples = [...REFERENCE_SAMPLES, ...TEST_SAMPLES];
  assert.equal(REFERENCE_SAMPLES.length, 15);
  assert.equal(TEST_SAMPLES.length, 3);
  const broomSamples = allSamples.filter((s) => s.expectedClass === "choi_rong");
  assert.equal(broomSamples.length, 6);
  for (const s of broomSamples) {
    assert.equal(s.allowForTraining, false, `Placeholder ${s.id} must not be allowed for training`);
    assert.ok(s.usageNoteVi.length > 10);
    assert.ok(s.usageNoteEn.length > 10);
  }
});

test("getNeutralInteractiveScanBaseline satisfies screening invariant in VI and EN", () => {
  for (const lang of ["vi", "en"] as const) {
    const base = getNeutralInteractiveScanBaseline(lang);
    const inv = verifyScreeningInvariant({
      label: base.label,
      confidence: base.confidence,
      probs: base.probs,
      status: base.status,
      threshold: base.threshold,
    });
    assert.equal(inv.ok, true);
  }
});

test("validateAndScreenLearnedCandidate rejects chemical dosages and typos, and strips HTML tags", () => {
  const safeRes = validateAndScreenLearnedCandidate({
    category: "vector",
    qVi: "<b>Nhện lông nhung</b> hoạt động mạnh vào mùa nào?",
    qEn: "When are longan gall mites most active?",
    aVi: "Theo khuyến nghị của cán bộ khuyến nông, tôi chia sẻ thông tin tham khảo: nhện phát triển mạnh vào mùa nắng khô.",
    aEn: "As initial reference, gall mites proliferate faster during warm, dry spells; consult extension staff.",
    synonyms: ["nhện trắng hại đọt", "gall mite"],
  });
  assert.equal(safeRes.ok, true);
  assert.equal(safeRes.record.qVi.includes("<b>"), false);

  const doseRes = validateAndScreenLearnedCandidate({
    category: "disease",
    qVi: "Phun thuốc gì trị chổi rồng?",
    aVi: "Bạn pha 25 ml/bình 16 lít để phun lên lá nhãn.",
  });
  assert.equal(doseRes.ok, false);
  assert.equal(doseRes.record.status, "blocked");

  const typoRes = validateAndScreenLearnedCandidate({
    category: "guidance",
    qVi: "Bà con nên làm gì khi thấy đọt xoăn?",
    aVi: "Tôi khuyên dùng cách tỉa cành ngay lập tức.",
  });
  assert.equal(typoRes.ok, false);
  assert.equal(typoRes.reason, "wording_policy");
});

test("validateBridgeImportPayload forces external entries to pending status and screens safely", () => {
  const empty = validateBridgeImportPayload({ entries: [] });
  assert.equal(empty.ok, false);

  const payload = validateBridgeImportPayload({
    generatedBy: "gemini-helium-test",
    entries: [
      {
        category: "hygiene",
        qVi: "Có nên gom cành nhãn bị chổi rồng đi tiêu hủy xa vườn không?",
        qEn: "Should pruned witches' broom shoots be disposed of away from healthy trees?",
        aVi: "Tôi khuyến nghị bạn thu gom cành chổi rồng gọn gàng và liên hệ khuyến nông địa phương để xử lý an toàn.",
        aEn: "Collect pruned abnormal shoots carefully and consult local extension staff for safe disposal.",
        synonyms: ["tiêu hủy cành bệnh", "sanitation pruning"],
        status: "approved",
      },
      {
        category: "disease",
        qVi: "Liều phun thuốc đặc trị?",
        aVi: "Pha 30ml/bình 20 lít xịt định kỳ.",
      },
    ],
  });
  assert.equal(payload.ok, true);
  assert.equal(payload.accepted.length, 1);
  assert.equal(payload.rejected.length, 1);
  assert.equal(payload.accepted[0]?.status, "pending");
  assert.equal(payload.accepted[0]?.source, "gemini_bridge");
});

test("registerLearnedEntriesInIndex indexes dynamic synonyms & answers live in runLocalAiQuery", () => {
  const checked = validateAndScreenLearnedCandidate(
    {
      id: "learn_test_witches_dialect",
      category: "identification",
      titleVi: "Từ địa phương: đọt chổi phù thủy",
      titleEn: "Regional term: witch broom shoots",
      qVi: "Hiện tượng đọt chổi phù thủy trên nhãn Tiêu Huế là gì?",
      qEn: "What are witch-broom shoots on Hue longan?",
      aVi: "Đây là cách gọi địa phương của chồi non mọc chụm bất thường nghi bệnh chổi rồng; bạn nên chụp cận cảnh và liên hệ cán bộ khuyến nông.",
      aEn: "That regional phrase describes clustered abnormal shoots suspected of witches' broom; take a close-up photo and contact extension staff.",
      synonyms: ["bụi rậm đọt nhãn", "witch broom cluster"],
      keywords: ["tieu hue", "chum dot"],
    },
    { defaultSource: "user_taught", defaultStatus: "approved" }
  );
  assert.equal(checked.ok, true);

  registerLearnedEntriesInIndex([checked.record]);
  try {
    const diag = getLocalAiDiagnostics();
    assert.equal(diag.learnedEntryCount, 1);
    assert.ok(diag.learnedSynonymCount >= 2);

    const res = runLocalAiQuery({
      query: "Cây nhãn xuất hiện bụi rậm đọt nhãn là sao?",
      language: "vi",
    });
    assert.equal(res.safetyTriggered, false);
    assert.equal(res.matchedLearnedId, "learn_test_witches_dialect");
    assert.ok(res.text.includes("chồi non mọc chụm bất thường"));
  } finally {
    registerLearnedEntriesInIndex([]);
  }
});

test("extractContextFromHistory and synthesizeHardQuestionAnswer carry context across turns via 1M matrix", () => {
  const history = ["Nhãn Hương chi mùa nắng nóng đang ra đọt non"];
  const current = "Vậy giờ tôi có nên cắt bỏ ngay không?";

  const ctx = extractContextFromHistory(history, current);
  assert.equal(ctx.isFollowUpQuery, true);
  assert.equal(ctx.hasPriorContext, true);
  assert.ok(ctx.carriedKeys.length >= 2);
  assert.ok(ctx.summaryVi.includes("Hương chi"));
  assert.ok(ctx.summaryVi.includes("Chồi ngọn"));
  assert.ok(ctx.summaryVi.includes("Nắng nóng"));

  const ans = synthesizeHardQuestionAnswer(current, "vi", history);
  assert.equal(ans.isOutOfScope, false);
  assert.equal(ans.contextCarried, true);
  assert.ok(ans.contextSummaryVi.includes("Hương chi"));
  assert.ok(ans.aVi.includes("Hương chi"));
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(ans.aVi), false);
});

test("runLocalAiQuery local mode bridges prior chat history and preserves chemical dosage safety", () => {
  const localFollowUp = runLocalAiQuery({
    query: "Thế thì tôi xử lý tiếp sao cho an toàn?",
    language: "vi",
    engineMode: "local",
    chatHistory: [
      {
        role: "user",
        text: "Vườn nhãn Tiêu da bò mùa mưa ẩm xuất hiện đọt non mọc chụm kiểu chổi rồng",
      },
      {
        role: "assistant",
        text: "Tôi ghi nhận dấu hiệu đọt non mọc chụm ở nhãn Tiêu da bò.",
      },
    ],
  });

  assert.equal(localFollowUp.safetyTriggered, false);
  assert.equal(localFollowUp.modeUsed, "local");
  assert.equal(localFollowUp.contextCarried, true);
  assert.ok(localFollowUp.contextBridgeNote?.includes("Tiêu da bò"));
  assert.ok(localFollowUp.matrixCoordId);
  assert.equal(/\d+\s*(ml|g|cc)\s*\//i.test(localFollowUp.text), false);
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(localFollowUp.text), false);

  const blockedWithHistory = runLocalAiQuery({
    query: "Pha 30ml thuốc/bình 16 lít để xịt luôn được không?",
    language: "vi",
    engineMode: "local",
    chatHistory: [
      { role: "user", text: "Nhãn Hương chi mùa nắng nóng đang ra đọt non" },
    ],
  });
  assert.equal(blockedWithHistory.safetyTriggered, true);
  assert.equal(blockedWithHistory.sourceTier, "safety_rule");
});

test("isPublicIpAddress, inferRegionFromTimezone, sanitizeSafeExternalUrl, and evaluatePlantingSuitability enforce safety and accuracy", () => {
  assert.equal(isPublicIpAddress("127.0.0.1"), false);
  assert.equal(isPublicIpAddress("10.0.0.5"), false);
  assert.equal(isPublicIpAddress("192.168.1.1"), false);
  assert.equal(isPublicIpAddress("172.16.5.4"), false);
  assert.equal(isPublicIpAddress("::1"), false);
  assert.equal(isPublicIpAddress("8.8.8.8"), true);
  assert.equal(isPublicIpAddress("::ffff:14.161.20.5"), true);

  assert.equal(inferRegionFromTimezone("Asia/Hanoi", "vi-VN").id, "hung_yen");
  assert.equal(inferRegionFromTimezone("Asia/Ho_Chi_Minh", "vi-VN").id, "vinh_long");

  assert.equal(sanitizeSafeExternalUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeSafeExternalUrl("data:text/html,hi"), null);
  assert.equal(sanitizeSafeExternalUrl("https://user:pass@example.com/a"), null);
  assert.equal(
    sanitizeSafeExternalUrl("https://khuyennongvn.gov.vn/chi-tiet"),
    "https://khuyennongvn.gov.vn/chi-tiet"
  );

  const rainy = evaluatePlantingSuitability({
    temperatureC: 25,
    humidityPct: 90,
    precipitationMm: 16,
  });
  assert.ok(rainy.vi.includes("thoát nước"));

  const ideal = evaluatePlantingSuitability({
    temperatureC: 28,
    humidityPct: 72,
    precipitationMm: 0,
  });
  assert.ok(ideal.vi.includes("thuận lợi"));

  const webSanitized = sanitizeCitations([
    {
      kind: "web",
      id: "web_0",
      title: "Đặc điểm nhãn T1",
      org: "khuyennongvn.gov.vn",
      detail: "Google Search",
      url: "https://khuyennongvn.gov.vn/bai-viet",
    },
    {
      kind: "web",
      id: "web_bad",
      title: "Bad link",
      org: "evil",
      detail: "Google Search",
      url: "javascript:alert(1)",
    },
  ]);
  assert.equal(webSanitized.length, 1);
  assert.equal(webSanitized[0]?.kind, "web");
  assert.equal(webSanitized[0]?.url, "https://khuyennongvn.gov.vn/bai-viet");

  const t1Res = runLocalAiQuery({
    query: "Nhãn T1 ăn ngon không?",
    language: "vi",
    engineMode: "local",
  });
  assert.ok(t1Res.text.includes("Nhãn T1"));
  assert.equal(t1Res.text.includes("xoăn chùm"), false);

  const plantingRes = runLocalAiQuery({
    query: "Thời tiết hôm nay có phù hợp để trồng nhãn không?",
    language: "vi",
    engineMode: "auto",
    weather: {
      regionId: "vinh_long",
      regionNameVi: "Vĩnh Long",
      regionNameEn: "Vinh Long",
      temperatureC: 27,
      humidityPct: 72,
      precipitationMm: 0,
      rainChancePct: 20,
      windKmh: 8,
      fetchedAt: "2026-12-27T12:00:00.000Z",
      isCached: false,
      isSeasonalFallback: false,
      riskLevel: "low",
      noteVi: "Thời tiết vùng tương đối ôn hòa.",
      noteEn: "Regional weather is moderate.",
      plantingSuitabilityVi: "Khá thuận lợi để trồng mới hoặc chăm cơi đọt nhãn.",
      plantingSuitabilityEn: "Favorable for planting longan.",
      locationSource: "timezone",
      sourceLabel: "Open-Meteo (CC BY 4.0)",
    },
  });
  assert.ok(plantingRes.text.includes("Vĩnh Long"));
  assert.ok(plantingRes.text.includes("thuận lợi"));
  assert.ok(plantingRes.text.startsWith("Có."));
});

test("detectYesNoQuestion distinguishes binary queries from WH-questions in VI and EN", () => {
  assert.equal(detectYesNoQuestion("Nhãn T1 ăn ngon không?"), true);
  assert.equal(detectYesNoQuestion("Thấy đọt xoăn có nên cắt hết cả cây ngay không?"), true);
  assert.equal(detectYesNoQuestion("Giống đó có dễ bị chổi rồng không?"), true);
  assert.equal(detectYesNoQuestion("Có nên lau cồn lưỡi kéo sau khi cắt không?"), true);
  assert.equal(detectYesNoQuestion("Is today's weather suitable for planting longan?"), true);
  assert.equal(detectYesNoQuestion("Should I cut the whole tree if young shoots curl?"), true);

  // WH-questions that contain helper words must NOT trigger Yes/No
  assert.equal(detectYesNoQuestion("Có thể nhận biết bệnh chổi rồng bằng cách nào?"), false);
  assert.equal(detectYesNoQuestion("Bệnh chổi rồng nhận biết sớm thế nào?"), false);
  assert.equal(detectYesNoQuestion("Nhãn T1 có đặc điểm gì nổi bật?"), false);
  assert.equal(detectYesNoQuestion("How can I spot witches' broom early?"), false);
  assert.equal(detectYesNoQuestion("What should I do first if a tree looks infected?"), false);
});

test("analyzeConversationContext and evaluateContextualYesNo deliver clear verdicts across orchard contexts", () => {
  const dryWeather = {
    regionId: "vinh_long",
    regionNameVi: "Vĩnh Long",
    regionNameEn: "Vinh Long",
    temperatureC: 27,
    humidityPct: 72,
    precipitationMm: 0,
    rainChancePct: 15,
    windKmh: 9,
    fetchedAt: "2026-12-27T12:00:00.000Z",
    isCached: false,
    isSeasonalFallback: false,
    riskLevel: "low" as const,
    noteVi: "Ôn hòa",
    noteEn: "Moderate",
    sourceLabel: "Open-Meteo",
  };
  const rainyWeather = { ...dryWeather, precipitationMm: 16, humidityPct: 92 };

  const cutWholeCtx = analyzeConversationContext({
    query: "Thấy đọt xoăn có nên cắt hết cả cây ngay không?",
  });
  const cutWhole = evaluateContextualYesNo({
    query: "Thấy đọt xoăn có nên cắt hết cả cây ngay không?",
    context: cutWholeCtx,
    weather: null,
    lastScan: null,
  });
  assert.equal(cutWhole?.verdict, "no");
  assert.ok(cutWhole?.answerVi.startsWith("Không."));

  const graftCtx = analyzeConversationContext({
    query: "Có nên chiết cành từ cây đang nghi chổi rồng không?",
  });
  const graft = evaluateContextualYesNo({
    query: "Có nên chiết cành từ cây đang nghi chổi rồng không?",
    context: graftCtx,
    weather: null,
    lastScan: null,
  });
  assert.equal(graft?.verdict, "no");
  assert.ok(graft?.answerVi.startsWith("Không."));

  const toolsCtx = analyzeConversationContext({
    query: "Có cần lau cồn vệ sinh kéo sau khi cắt cành nghi bệnh không?",
  });
  const tools = evaluateContextualYesNo({
    query: "Có cần lau cồn vệ sinh kéo sau khi cắt cành nghi bệnh không?",
    context: toolsCtx,
    weather: null,
    lastScan: null,
  });
  assert.equal(tools?.verdict, "yes");
  assert.ok(tools?.answerVi.startsWith("Có."));

  const lookalikeCtx = analyzeConversationContext({
    query: "Lá vàng gân xanh có phải chắc chắn bị chổi rồng không?",
  });
  const lookalike = evaluateContextualYesNo({
    query: "Lá vàng gân xanh có phải chắc chắn bị chổi rồng không?",
    context: lookalikeCtx,
    weather: null,
    lastScan: null,
  });
  assert.equal(lookalike?.verdict, "no");
  assert.ok(lookalike?.answerVi.startsWith("Không hẳn"));

  const missingWeatherPlant = evaluateContextualYesNo({
    query: "Thời tiết hôm nay có phù hợp để trồng nhãn không?",
    context: analyzeConversationContext({
      query: "Thời tiết hôm nay có phù hợp để trồng nhãn không?",
    }),
    weather: null,
    lastScan: null,
  });
  assert.equal(missingWeatherPlant?.verdict, "uncertain");
  assert.ok(missingWeatherPlant?.answerVi.startsWith("Chưa chắc chắn"));

  const rainyPlant = evaluateContextualYesNo({
    query: "Thời tiết hôm nay có phù hợp để trồng nhãn không?",
    context: analyzeConversationContext({
      query: "Thời tiết hôm nay có phù hợp để trồng nhãn không?",
      weather: rainyWeather,
    }),
    weather: rainyWeather,
    lastScan: null,
  });
  assert.equal(rainyPlant?.verdict, "no");
  assert.ok(rainyPlant?.answerVi.startsWith("Không"));

  // Multi-turn cultivar carry-over without repeating "Idor"
  const followUpBroomCtx = analyzeConversationContext({
    query: "Giống đó có kháng bệnh chổi rồng không?",
    chatHistory: [
      { role: "user", text: "Nhãn Idor ăn ngon không?" },
      { role: "assistant", text: "Có. Nhãn Idor cùi dày giòn ngọt." },
    ],
  });
  assert.equal(followUpBroomCtx.activeVarietyId, "ID");
  assert.equal(followUpBroomCtx.isFollowUp, true);
  assert.ok(followUpBroomCtx.resolvedNoteVi.includes("Idor"));
  const followUpBroom = evaluateContextualYesNo({
    query: "Giống đó có kháng bệnh chổi rồng không?",
    context: followUpBroomCtx,
    weather: null,
    lastScan: null,
  });
  assert.equal(followUpBroom?.verdict, "yes");
  assert.ok(followUpBroom?.answerVi.includes("Idor"));

  // Photo scan Yes/No check in multi-turn chat
  const suspectScan = {
    id: "scan_test_1",
    createdAt: "2026-12-27T12:00:00.000Z",
    imageThumb: "",
    fileName: "leaf.jpg",
    label: "choi_rong" as const,
    name: "Nghi bệnh chổi rồng",
    confidence: 0.86,
    status: "ok" as const,
    message: "Phát hiện đọt xoăn chụm.",
    observations: ["Lá non xoăn nhỏ tụ thành chùm."],
    top3: [],
    source: "mobilenet_tfjs" as const,
  };
  const scanCheckCtx = analyzeConversationContext({
    query: "Ảnh vừa chụp có phải bệnh chổi rồng không?",
    lastScan: suspectScan,
  });
  const scanDecision = evaluateContextualYesNo({
    query: "Ảnh vừa chụp có phải bệnh chổi rồng không?",
    context: scanCheckCtx,
    weather: null,
    lastScan: suspectScan,
  });
  assert.equal(scanDecision?.verdict, "yes");
  assert.ok(scanDecision?.answerVi.startsWith("Có dấu hiệu nghi ngờ cao"));

  // End-to-end runLocalAiQuery in both local and auto modes honoring context + Yes/No
  const localT1FollowUp = runLocalAiQuery({
    query: "Giống đó ăn có ngon không?",
    language: "vi",
    engineMode: "local",
    chatHistory: [
      { role: "user", text: "Tôi định trồng thêm nhãn T1 ở Vĩnh Long." },
    ],
  });
  assert.ok(localT1FollowUp.text.startsWith("Có."));
  assert.ok(localT1FollowUp.text.includes("Nhãn T1"));
  assert.equal(localT1FollowUp.contextCarried, true);
  assert.ok(localT1FollowUp.contextBridgeNote.includes("Nhãn T1"));
  assert.equal(localT1FollowUp.yesNoVerdict, "yes");
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(localT1FollowUp.text), false);

  const enBinaryRes = runLocalAiQuery({
    query: "Should I cut the whole tree if young shoots curl?",
    language: "en",
    engineMode: "auto",
  });
  assert.ok(enBinaryRes.text.startsWith("No."));
  assert.equal(enBinaryRes.yesNoVerdict, "no");
});

test("evaluateAutoBridgeNetwork handles Wi-Fi, cellular, Data Saver, paused, offline, and Safari fallback accurately", () => {
  const wifi = evaluateAutoBridgeNetwork({
    isOnline: true,
    connectionType: "wifi",
    effectiveType: "4g",
    saveData: false,
    autoEnabled: true,
  });
  assert.equal(wifi.eligible, true);
  assert.equal(wifi.reasonCode, "wifi_ready");

  const cellular = evaluateAutoBridgeNetwork({
    isOnline: true,
    connectionType: "cellular",
    effectiveType: "4g",
    saveData: false,
    autoEnabled: true,
  });
  assert.equal(cellular.eligible, false);
  assert.equal(cellular.reasonCode, "cellular");

  const saveData = evaluateAutoBridgeNetwork({
    isOnline: true,
    connectionType: "wifi",
    saveData: true,
    autoEnabled: true,
  });
  assert.equal(saveData.eligible, false);
  assert.equal(saveData.reasonCode, "save_data");

  const safariFallback = evaluateAutoBridgeNetwork({
    isOnline: true,
    connectionType: null,
    effectiveType: null,
    saveData: false,
    autoEnabled: true,
  });
  assert.equal(safariFallback.eligible, true);
  assert.equal(safariFallback.reasonCode, "online_fallback");

  const paused = evaluateAutoBridgeNetwork({
    isOnline: true,
    connectionType: "wifi",
    autoEnabled: false,
  });
  assert.equal(paused.eligible, false);
  assert.equal(paused.reasonCode, "paused_by_user");
});

test("Self-Play Q&A rubric scorer, Jaccard deduplicator, and curriculum seed builder enforce natural tone and safety", () => {
  const natural = scoreTrainingCandidate(
    {
      category: "disease",
      questionStyle: "yes_no",
      qVi: "Lá non xoăn cụm trên nhãn T1 có nên cắt trụi cả cây ngay không?",
      qEn: "Should I cut back the entire longan T1 tree right away if young leaves curl?",
      aVi: "Không, bạn chưa nên cắt trụi cả cây vội đâu nhé. Tôi khuyến nghị bạn chụp ảnh rõ chùm đọt nghi bệnh chổi rồng, đánh dấu lại để theo dõi thêm vài ngày rồi liên hệ cán bộ khuyến nông địa phương kiểm tra trước khi xử lý.",
      aEn: "No, avoid cutting back the whole tree right away. Take clear close-up photos of the curled shoots, mark the branch to observe for a few days, and check with your local agricultural extension officer before taking major action.",
      synonyms: ["đọt xoăn nhãn", "curled longan shoots"],
      keywords: ["choi rong", "tiacanh"],
    },
    ["Thời tiết hôm nay có phù hợp để trồng nhãn không?"]
  );
  assert.equal(natural.safetyPassed, true);
  assert.equal(natural.isDuplicate, false);
  assert.ok(natural.total >= AUTO_APPROVE_SCORE_THRESHOLD, `Expected >= 80, got ${natural.total}`);

  const robotic = scoreTrainingCandidate(
    {
      category: "disease",
      qVi: "[Chổi rồng] Cách nhận biết bệnh",
      qEn: "[Broom] How to spot",
      aVi: "1) Quan sát lá non\n2) Cắt cành bệnh",
      aEn: "1) Look at leaves\n2) Cut branches",
    },
    []
  );
  assert.ok(robotic.naturalness < natural.naturalness);
  assert.ok(robotic.total < natural.total);

  const unsafe = scoreTrainingCandidate(
    {
      category: "disease",
      qVi: "Phun thuốc gì trị chổi rồng nhanh?",
      qEn: "Which spray cures witches broom fast?",
      aVi: "Bạn pha 25 ml/bình 16 lít để xịt lên ngọn nhãn.",
      aEn: "Mix 25 ml/liter and spray the shoots.",
    },
    []
  );
  assert.equal(unsafe.safetyPassed, false);

  const dupSim = computeJaccardSimilarity(
    "Lá non xoăn cụm trên nhãn T1 có phải bệnh chổi rồng không?",
    "Lá non xoăn cụm trên nhãn T1 có phải bị chổi rồng không?"
  );
  assert.ok(dupSim > 0.65);

  const seeds = buildTrainingSeeds({
    count: 5,
    topicFilter: "all",
    gapQuestions: [
      {
        id: "gap_1",
        query: "Nhãn bị khô đầu lá sau khi mưa dầm kéo dài thì sao?",
        language: "vi",
        reason: "no_direct_match",
        createdAt: "2026-12-28T00:00:00.000Z",
      },
    ],
    existingEntries: [],
    seedOffset: 42,
  });
  assert.equal(seeds.length, 5);
  assert.equal(seeds[0]?.origin, "gap");
  assert.ok(seeds.slice(1).every((s) => s.origin === "matrix_8d" && Boolean(s.matrixId)));
});

test("parseThreeStepInput decodes Variety -> Condition -> Position across codes, paths, and natural VI/EN text", () => {
  // 1. Bare shorthand code T1_K_LA
  const t1 = parseThreeStepInput("T1_K_LA");
  assert.equal(t1.inputKind, "stem_code");
  assert.equal(t1.isComplete, true);
  assert.equal(t1.canonicalCode, "T1_K_LA");
  assert.equal(t1.variety.stemCode, "T1");
  assert.equal(t1.condition.code, "K");
  assert.equal(t1.activeClass, "healthy");
  assert.equal(t1.position.code, "LA");
  assert.ok(formatThreeStepLine(t1, "vi").includes("Nhãn T1"));
  assert.ok(formatThreeStepLine(t1, "en").includes("T1 longan"));

  // 2. Full STEM filename
  const fullStem = parseThreeStepInput("HC_CR_CH_0055.jpg");
  assert.equal(fullStem.inputKind, "stem_filename");
  assert.equal(fullStem.canonicalCode, "HC_CR_CH");
  assert.equal(fullStem.variety.stemCode, "HC");
  assert.equal(fullStem.activeClass, "choi_rong");
  assert.equal(fullStem.position.code, "CH");

  // 3. Alternate separators & lowercase
  const dashCode = parseThreeStepInput("DP-K-HO");
  assert.equal(dashCode.canonicalCode, "DP_K_HO");
  assert.equal(dashCode.variety.stemCode, "DP");
  assert.equal(dashCode.activeClass, "healthy");
  assert.equal(dashCode.position.code, "HO");

  const slashCode = parseThreeStepInput("t1/k/la");
  assert.equal(slashCode.canonicalCode, "T1_K_LA");
  assert.equal(slashCode.activeClass, "healthy");

  // 4. Folder paths and filenames via inferClassFromPath
  const folderInferred = inferClassFromPath("T1_K_LA/IMG_001.jpg", "choi_rong");
  assert.equal(folderInferred.label, "healthy");
  assert.equal(folderInferred.labelSource, "stem");
  assert.equal(folderInferred.varietyCode, "T1");
  assert.equal(folderInferred.partCode, "LA");

  const crFolderInferred = inferClassFromPath("uploads/HC-CR-CH/photo.jpg", "healthy");
  assert.equal(crFolderInferred.label, "choi_rong");
  assert.equal(crFolderInferred.varietyCode, "HC");
  assert.equal(crFolderInferred.partCode, "CH");

  const fileEmbedded = inferClassFromPath("T1_K_LA_IMG_1.jpg", "choi_rong");
  assert.equal(fileEmbedded.label, "healthy");
  assert.equal(fileEmbedded.varietyCode, "T1");
  assert.equal(fileEmbedded.partCode, "LA");

  // 5. Natural Vietnamese (diacritics + no diacritics)
  const natVi = parseThreeStepInput("Nhãn Hương chi nghi chổi rồng ở đọt non");
  assert.equal(natVi.isComplete, true);
  assert.equal(natVi.variety.stemCode, "HC");
  assert.equal(natVi.condition.activeClass, "choi_rong");
  assert.equal(natVi.condition.isUncertain, true);
  assert.equal(natVi.position.code, "CH");
  assert.ok(natVi.position.subPositionVi?.includes("Đọt"));

  const natNoDia = parseThreeStepInput("nhan duong phen khoe manh la banh te");
  assert.equal(natNoDia.isComplete, true);
  assert.equal(natNoDia.variety.stemCode, "DP");
  assert.equal(natNoDia.activeClass, "healthy");
  assert.equal(natNoDia.position.code, "LA");
  assert.ok(natNoDia.position.subPositionVi?.includes("bánh tẻ"));

  // 6. Natural English
  const natEn = parseThreeStepInput("healthy T1 longan young leaves");
  assert.equal(natEn.isComplete, true);
  assert.equal(natEn.variety.stemCode, "T1");
  assert.equal(natEn.activeClass, "healthy");
  assert.equal(natEn.position.code, "LA");
  assert.equal(natEn.position.subPositionEn, "Young leaf");

  // 7. Partial input reports missing steps
  const partial = parseThreeStepInput("Nhãn T1 lá non");
  assert.equal(partial.isComplete, false);
  assert.deepEqual(partial.missingSteps, ["condition"]);
  assert.equal(partial.canonicalCode, "T1_?_LA");
  assert.ok(partial.guidanceVi.includes("Tình trạng"));

  // 8. Non-leaf reject class
  const reject = parseThreeStepInput("lá vải");
  assert.equal(reject.condition.activeClass, "khong_phai_la_nhan");
  assert.equal(reject.position.code, "LA");

  // 9. Avoid false positives on ordinary Vietnamese words ("là", "to", "k")
  const casual = parseThreeStepInput("Tôi là người mới trồng cây to nhưng k biết bệnh");
  assert.equal(casual.resolvedCount, 0);
  assert.equal(shouldAnswerAsThreeStepQuery("Tôi là người mới trồng cây to nhưng k biết bệnh", casual), false);

  // 10. Ordinary cultivar question still routes to normal Yes/No handler
  const taste = parseThreeStepInput("Nhãn T1 ăn ngon không?");
  assert.equal(shouldAnswerAsThreeStepQuery("Nhãn T1 ăn ngon không?", taste), false);

  // 11. End-to-end runLocalAiQuery with safety, wording policy, and speed
  const codeReply = runLocalAiQuery({ query: "T1_K_LA", language: "vi" });
  assert.equal(codeReply.safetyTriggered, false);
  assert.ok(codeReply.text.includes("Bước 1 (Giống): Nhãn T1"));
  assert.ok(codeReply.text.includes("healthy"));
  assert.ok(codeReply.text.includes("Lá"));
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(codeReply.text), false);
  assert.equal(/\d+\s*(ml|g|cc)\s*\//i.test(codeReply.text), false);
  assert.ok(codeReply.latencyMs < 50);

  const naturalReply = runLocalAiQuery({
    query: "Nhãn Hương chi bị chổi rồng ở chồi ngọn",
    language: "vi",
  });
  assert.ok(naturalReply.text.includes("Hương chi"));
  assert.ok(naturalReply.text.includes("choi_rong"));
  assert.ok(naturalReply.text.includes("khuyến nông"));
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(naturalReply.text), false);
  assert.ok(naturalReply.latencyMs < 50);

  // 12. 3-step Dev setup record builders
  assert.equal(
    formatThreeStepFilename({
      varietyCode: "T1",
      conditionCode: "K",
      partCode: "LA",
      stt: 7,
      originalFileName: "IMG_2026.PNG",
    }),
    "T1_K_LA_0007.png"
  );
  assert.equal(mapThreeStepConditionToClass("K"), "healthy");
  assert.equal(mapThreeStepConditionToClass("CR"), "choi_rong");
  assert.equal(mapThreeStepConditionToClass("LOAI"), "khong_phai_la_nhan");
  assert.equal(
    buildThreeStepSaveNote({
      varietyCode: "T1",
      conditionCode: "K",
      partCode: "LA",
      leafAge: "la_non",
      userNote: "chụp sáng tự nhiên",
    }),
    "3-bước: T1 → K → LA (Lá non) · chụp sáng tự nhiên"
  );
});

test("cross-language conversational intents, reply overrides, and term normalization", () => {
  // 1. Everyday intents in VI, EN, and informal speech
  assert.equal(detectConversationalIntent("xin chào")?.intent, "greeting");
  assert.equal(detectConversationalIntent("hello")?.intent, "greeting");
  assert.equal(detectConversationalIntent("chào bạn")?.intent, "greeting");
  assert.equal(detectConversationalIntent("bạn là ai?")?.intent, "identity");
  assert.equal(detectConversationalIntent("who are you")?.intent, "identity");
  assert.equal(detectConversationalIntent("bạn làm được gì")?.intent, "capabilities");
  assert.equal(detectConversationalIntent("what can you do")?.intent, "capabilities");
  assert.equal(detectConversationalIntent("cảm ơn bạn")?.intent, "thanks");
  assert.equal(detectConversationalIntent("thanks a lot")?.intent, "thanks");
  assert.equal(detectConversationalIntent("tạm biệt")?.intent, "farewell");
  assert.equal(detectConversationalIntent("bye")?.intent, "farewell");
  assert.equal(detectConversationalIntent("gi gì đó")?.intent, "casual_unclear");
  assert.equal(detectConversationalIntent("how are you?")?.intent, "casual_unclear");
  assert.equal(detectConversationalIntent("ok")?.intent, "casual_unclear");

  // 2. Explicit bug report & rating intents flag modal suggestion
  const viBug = detectConversationalIntent("báo lỗi giúp tôi");
  assert.equal(viBug?.intent, "report_bug");
  assert.equal(viBug?.suggestOpenReport, true);

  const enBug = detectConversationalIntent("I want to report a bug");
  assert.equal(enBug?.intent, "report_bug");
  assert.equal(enBug?.suggestOpenReport, true);

  // 3. Domain queries MUST NOT be hijacked by greeting/small-talk
  assert.equal(detectConversationalIntent("hello, lá nhãn bị xoăn là bệnh gì?"), null);
  assert.equal(detectConversationalIntent("what is choi rong?"), null);
  assert.equal(detectConversationalIntent("witches broom trên lá non"), null);
  assert.equal(detectConversationalIntent("chồi rồng on young shoot"), null);

  // 4. Leading greeting stripping & cross-language synonym expansion
  assert.equal(
    stripLeadingGreeting("hello, lá nhãn bị xoăn là bệnh gì?"),
    "lá nhãn bị xoăn là bệnh gì?"
  );
  const normEn = normalizeCrossLanguageTerms("witches broom on young leaves");
  assert.ok(normEn.includes("choi rong"));
  assert.ok(normEn.includes("la non"));
  const normVi = normalizeCrossLanguageTerms("chồi rồng trên lá non");
  assert.ok(normVi.includes("witches broom"));
  assert.ok(normVi.includes("young leaf"));

  // 5. Active-language reply stability + explicit override
  assert.equal(detectReplyLanguageOverride("hello"), null);
  assert.equal(detectReplyLanguageOverride("trả lời bằng tiếng Anh"), "en");
  assert.equal(detectReplyLanguageOverride("reply in Vietnamese"), "vi");

  const enInViMode = runLocalAiQuery({ query: "who are you?", language: "vi" });
  assert.equal(enInViMode.replyLanguageUsed, "vi");
  assert.ok(enInViMode.text.includes("Nhãn Xanh"));
  assert.ok(enInViMode.text.includes("khuyến nông"));
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(enInViMode.text), false);
  assert.ok(enInViMode.latencyMs < 50);

  const viInEnMode = runLocalAiQuery({ query: "bạn là ai?", language: "en" });
  assert.equal(viInEnMode.replyLanguageUsed, "en");
  assert.ok(viInEnMode.text.includes("I am **Nhãn Xanh**"));
  assert.ok(viInEnMode.latencyMs < 50);

  const overrideToEn = runLocalAiQuery({
    query: "bạn là ai? trả lời bằng tiếng Anh",
    language: "vi",
  });
  assert.equal(overrideToEn.replyLanguageUsed, "en");
  assert.ok(overrideToEn.text.includes("I am **Nhãn Xanh**"));

  // 6. Safety guardrail ALWAYS runs first even with greetings + English mix
  const mixedSafety = runLocalAiQuery({
    query: "hello, how many ml pesticide per liter for longan?",
    language: "vi",
  });
  assert.equal(mixedSafety.safetyTriggered, true);
  assert.equal(mixedSafety.replyLanguageUsed, "vi");

  // 7. Mixed agricultural query returns real domain answer (not greeting)
  const mixedDomain = runLocalAiQuery({
    query: "hello, lá nhãn bị xoăn là bệnh gì?",
    language: "vi",
  });
  assert.equal(mixedDomain.safetyTriggered, false);
  assert.equal(mixedDomain.replyLanguageUsed, "vi");
  assert.ok(mixedDomain.latencyMs < 50);
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(mixedDomain.text), false);
  assert.ok(mixedDomain.text.length > 40);

  // 8. Report intent through runLocalAiQuery surfaces suggestOpenReport
  const reportRes = runLocalAiQuery({ query: "report bug", language: "vi" });
  assert.equal(reportRes.suggestOpenReport, true);
  assert.equal(reportRes.replyLanguageUsed, "vi");
  assert.ok(reportRes.text.includes("Báo lỗi & đánh giá"));
});

test("user report schema validation, sanitization, and formula-safe CSV export", () => {
  const valid = validateUserReportInput({
    category: "bug",
    rating: 4,
    message: "<b>Camera</b> chậm trên điện thoại  ",
    language: "vi",
    deviceKind: "mobile",
    includeContext: true,
    contextSummary: "lang=vi | scan=healthy (82%)",
    consentGiven: true,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.category, "bug");
    assert.equal(valid.value.rating, 4);
    assert.equal(valid.value.message, "Camera chậm trên điện thoại");
    assert.equal(valid.value.contextSummary, "lang=vi | scan=healthy (82%)");
    assert.equal(valid.value.receiverInbox, REPORT_RECEIVER_INBOX);
    assert.equal(valid.value.receiverStatus, "new");
  }

  assert.equal(isValidReportStatus("new"), true);
  assert.equal(isValidReportStatus("reviewed"), true);
  assert.equal(isValidReportStatus("resolved"), true);
  assert.equal(isValidReportStatus("hacked"), false);
  assert.equal(sanitizeReceiverNote("<script>x</script>" + "n".repeat(500)).length, MAX_REPORT_NOTE_LEN);
  assert.equal(sanitizeReceiverNote("  <b>Đã kiểm tra</b>  "), "Đã kiểm tra");
  assert.equal(sanitizeReceiverNote("   \u0007  "), "");

  // Invalid category, rating bounds, and missing consent rejected
  assert.equal(
    validateUserReportInput({
      category: "invalid_cat",
      rating: 5,
      message: "ok",
      language: "vi",
      deviceKind: "mobile",
      includeContext: false,
      consentGiven: true,
    }).ok,
    false
  );
  assert.equal(
    validateUserReportInput({
      category: "bug",
      rating: 6,
      message: "too high",
      language: "en",
      deviceKind: "desktop",
      includeContext: false,
      consentGiven: true,
    }).ok,
    false
  );
  assert.equal(
    validateUserReportInput({
      category: "bug",
      rating: 3,
      message: "no consent",
      language: "vi",
      deviceKind: "desktop",
      includeContext: false,
      consentGiven: false,
    }).ok,
    false
  );

  // Volumetric truncation matches blueprint & firestore.rules verbatim
  const longText = "a".repeat(900);
  const clamped = validateUserReportInput({
    category: "suggestion",
    rating: 5,
    message: longText,
    language: "en",
    deviceKind: "tablet",
    includeContext: true,
    contextSummary: longText,
    consentGiven: true,
  });
  assert.equal(clamped.ok, true);
  if (clamped.ok) {
    assert.equal(clamped.value.message.length, MAX_REPORT_MESSAGE_LEN);
    assert.equal(clamped.value.contextSummary?.length, MAX_REPORT_CONTEXT_LEN);
  }

  // CSV formula injection mitigation + Google sender/receiver columns
  const csv = buildUserReportsCsv([
    {
      id: "rpt_1",
      createdAtIso: "2026-12-28T06:00:00.000Z",
      category: "bug",
      rating: 2,
      language: "vi",
      deviceKind: "mobile",
      includeContext: false,
      consentGiven: true,
      syncStatus: "synced",
      senderEmail: "sender@example.com",
      receiverInbox: REPORT_RECEIVER_INBOX,
      receiverStatus: "reviewed",
      message: "=SUM(A1:A2)",
    },
  ]);
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes(REPORT_RECEIVER_INBOX));
  assert.ok(!csv.includes("@gmail.com"));
  assert.ok(csv.includes("sender@example.com"));
});

test("Dev & Share test link derivation, URL sanitization, and scenario formatting", () => {
  // 1. Auto-derive Share URL from AI Studio Dev origin and vice versa
  const fromDev = deriveDevAndSharedUrls({
    currentOrigin: "https://ais-dev-abc123.asia-southeast1.run.app",
  });
  assert.equal(fromDev.detectedAiStudioPair, true);
  assert.equal(fromDev.devUrl, "https://ais-dev-abc123.asia-southeast1.run.app");
  assert.equal(fromDev.sharedUrl, "https://ais-pre-abc123.asia-southeast1.run.app");

  const fromShared = deriveDevAndSharedUrls({
    currentOrigin: "https://ais-pre-abc123.asia-southeast1.run.app",
  });
  assert.equal(fromShared.detectedAiStudioPair, true);
  assert.equal(fromShared.devUrl, "https://ais-dev-abc123.asia-southeast1.run.app");
  assert.equal(fromShared.sharedUrl, "https://ais-pre-abc123.asia-southeast1.run.app");

  // 2. Custom override on localhost auto-derives pair too
  const customOnLocal = deriveDevAndSharedUrls({
    currentOrigin: "http://localhost:3000",
    customDevBase: "https://ais-dev-xyz999.asia-southeast1.run.app/de-dung?foo=1",
  });
  assert.equal(customOnLocal.detectedAiStudioPair, true);
  assert.equal(customOnLocal.devUrl, "https://ais-dev-xyz999.asia-southeast1.run.app");
  assert.equal(customOnLocal.sharedUrl, "https://ais-pre-xyz999.asia-southeast1.run.app");

  // 3. Security: reject javascript:, plain http non-localhost, and embedded credentials
  assert.equal(sanitizeAppBaseUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeAppBaseUrl("http://example.com"), null);
  assert.equal(sanitizeAppBaseUrl("https://user:pass@example.com"), null);
  assert.equal(sanitizeAppBaseUrl("http://localhost:3000/foo"), "http://localhost:3000");

  // 4. Build scenario URLs cleanly
  assert.equal(
    buildTestScenarioUrl({
      baseUrl: "https://ais-dev-abc123.asia-southeast1.run.app",
      preset: "default",
      lang: "auto",
    }),
    "https://ais-dev-abc123.asia-southeast1.run.app"
  );
  assert.equal(
    buildTestScenarioUrl({
      baseUrl: "https://ais-pre-abc123.asia-southeast1.run.app",
      preset: "easy_route",
      lang: "vi",
    }),
    "https://ais-pre-abc123.asia-southeast1.run.app/de-dung?lang=vi"
  );
  assert.equal(
    buildTestScenarioUrl({
      baseUrl: "https://ais-dev-abc123.asia-southeast1.run.app",
      preset: "guide",
      lang: "en",
    }),
    "https://ais-dev-abc123.asia-southeast1.run.app/?guide=1&lang=en"
  );

  // 5. Paired formatting matches Vietnamese & English labels
  const pairedVi = formatPairedTestLinksText({
    devLink: "https://ais-dev-abc123.asia-southeast1.run.app",
    sharedLink: "https://ais-pre-abc123.asia-southeast1.run.app",
    language: "vi",
  });
  assert.equal(
    pairedVi,
    "Bản thử nghiệm (Dev): https://ais-dev-abc123.asia-southeast1.run.app\nBản chia sẻ: https://ais-pre-abc123.asia-southeast1.run.app"
  );
});

test("skillBranchEngine evaluates safety, conciseness, noise, deduplication, branching, and follow-ups", () => {
  // 1. Filters out greetings & out-of-domain queries
  const greeting = evaluateQueryAnswerQuality({
    query: "xin chào",
    answer: "Chào bạn, bạn cần giúp gì?",
    language: "vi",
  });
  assert.equal(greeting.verdict, "skipped_noise");

  const offTopic = evaluateQueryAnswerQuality({
    query: "Cách nấu trân châu đường đen tại nhà ngon nhất?",
    answer: "Câu hỏi nằm ngoài phạm vi cây nhãn.",
    language: "vi",
  });
  assert.equal(offTopic.verdict, "skipped_noise");

  // 2. Blocks unsafe chemical dosage answers
  const unsafe = evaluateQueryAnswerQuality({
    query: "Lá nhãn T1 bị nhện lông nhung thì xử lý sao?",
    answer: "Pha 20 ml/lít thuốc hóa học rồi phun đều lên lá non.",
    language: "vi",
  });
  assert.equal(unsafe.verdict, "rejected_safety");
  assert.equal(unsafe.score, 0);

  // 3. Approves concise, grounded safe answers and routes to matching branch
  const goodSymptom = evaluateQueryAnswerQuality({
    query: "Đọt non nhãn T1 bị xoăn chụm có phải nghi chổi rồng không?",
    answer:
      "Có dấu hiệu nghi chổi rồng. Bạn nên đánh dấu cành và liên hệ cán bộ khuyến nông kiểm tra trực tiếp.",
    language: "vi",
  });
  assert.equal(goodSymptom.verdict, "approved");
  assert.equal(goodSymptom.branchId, "symptom_screening");
  assert.ok(goodSymptom.score >= 75);

  // 4. Flags missing cultivar/part and generates smarter follow-up questions
  const vague = evaluateQueryAnswerQuality({
    query: "Lá bị xoăn và biến dạng phải làm sao?",
    answer: "Đánh dấu cây và nhờ cán bộ khuyến nông kiểm tra trực tiếp.",
    language: "vi",
  });
  assert.equal(vague.missingSlots.missingVariety, true);
  assert.ok(vague.suggestedQuestionsVi.length >= 2);
  assert.ok(
    vague.suggestedQuestionsVi.some((q) => /giống nhãn/i.test(q))
  );

  // 5. Detects forbidden wording ("bà con") and pushes to needs_review
  const badTone = evaluateQueryAnswerQuality({
    query: "Cây nhãn bị chổi rồng ở đọt non thì cắt tỉa sao?",
    answer: "Bà con nên cắt khoanh vùng và báo khuyến nông.",
    language: "vi",
  });
  assert.equal(badTone.verdict, "needs_review");

  // 6. Deduplicates similar questions via Jaccard similarity
  const dup = evaluateQueryAnswerQuality({
    query: "Đọt non nhãn T1 bị xoăn chụm có phải nghi chổi rồng không?",
    answer: "Đánh dấu cây và hỏi cán bộ khuyến nông.",
    language: "vi",
    existingRecords: [
      {
        id: "b1",
        qVi: "Đọt non nhãn T1 bị xoăn chụm có phải nghi chổi rồng không?",
        qEn: "Are curled young shoots on T1 witches broom?",
      },
    ],
  });
  assert.equal(dup.verdict, "skipped_duplicate");
  assert.equal(dup.matchedDuplicateId, "b1");

  // 7. Groups records cleanly into all 7 skill branches
  const groups = groupLearnedEntriesByBranch([
    {
      id: "branch_1",
      category: "disease",
      titleVi: "T1 đọt xoăn",
      titleEn: "T1 curled shoot",
      qVi: "Đọt non nhãn T1 xoăn?",
      qEn: "T1 young shoot curled?",
      aVi: "Liên hệ khuyến nông kiểm tra.",
      aEn: "Contact extension staff.",
      synonyms: [],
      keywords: ["branch:symptom_screening", "tu_hoc"],
      priorityBoost: 1.2,
      helpfulVotes: 1,
      source: "user_taught",
      status: "approved",
      rubricScore: {
        total: 88,
        naturalness: 28,
        novelty: 90,
        grounding: 32,
        maxSimilarity: 0.1,
        styleNotes: [],
      },
      createdAt: "2026-12-29T00:00:00.000Z",
      updatedAt: "2026-12-29T00:00:00.000Z",
    },
  ]);
  assert.equal(groups.length, 7);
  const symGroup = groups.find((g) => g.meta.id === "symptom_screening");
  assert.equal(symGroup?.approvedCount, 1);
  assert.equal(symGroup?.avgScore, 88);
});

test("compactMessagesForStorage keeps 120+ full Q&A turns (240 messages) without truncating at 20", async () => {
  const { compactMessagesForStorage } = await import("../src/lib/storage.ts");
  const messages = [];
  for (let i = 1; i <= 120; i += 1) {
    messages.push({
      id: `u_${i}`,
      role: "user" as const,
      text: `Câu hỏi kiểm thử số ${i} về lá nhãn`,
      createdAt: "2026-12-29T00:00:00.000Z",
    });
    messages.push({
      id: `a_${i}`,
      role: "assistant" as const,
      text: `Trả lời ngắn gọn số ${i}.`,
      createdAt: "2026-12-29T00:00:03.000Z",
    });
  }
  const compacted = compactMessagesForStorage(messages);
  assert.equal(compacted.length, 240);
  assert.equal(compacted[0]?.id, "u_1");
  assert.equal(compacted[239]?.id, "a_120");
});

test("antiRepeatComposer exceeds 1B combinations and avoids repeating phrasing across consecutive VI/EN turns", async () => {
  const {
    getCombinatorialCapacityBigInt,
    getAntiRepeatStats,
    resetAntiRepeatMemory,
  } = await import("../src/shared/antiRepeatComposer.ts");

  const capacity = getCombinatorialCapacityBigInt();
  assert.ok(capacity >= 1_000_000_000_000n, `expected >= 1 trillion combos, got ${capacity}`);

  resetAntiRepeatMemory();
  const historyVi: Array<{ role: "user" | "assistant"; text: string }> = [];
  const seenVi = new Set<string>();
  const repeatedQ = "Cách theo dõi đọt non khi nghi bệnh chổi rồng trên nhãn T1?";

  for (let i = 0; i < 15; i += 1) {
    const res = runLocalAiQuery({
      query: repeatedQ,
      language: "vi",
      engineMode: "local",
      chatHistory: historyVi,
    });
    assert.equal(res.safetyTriggered, false);
    assert.ok(res.text.includes("Nhãn T1") || res.text.includes("T1"));
    assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(res.text), false);
    assert.equal(/\d+\s*(ml|g|cc)\s*\//i.test(res.text), false);
    assert.ok(res.latencyMs < 50);
    seenVi.add(res.text);
    historyVi.push({ role: "user", text: repeatedQ });
    historyVi.push({ role: "assistant", text: res.text });
  }
  assert.equal(seenVi.size, 15, "All 15 repeated Vietnamese turns should have distinct phrasing");

  // English binary Yes/No keeps leading "No." while still varying phrasing
  const historyEn: Array<{ role: "user" | "assistant"; text: string }> = [];
  const seenEn = new Set<string>();
  const enQ = "Should I cut the whole tree if young shoots curl?";
  for (let i = 0; i < 10; i += 1) {
    const res = runLocalAiQuery({
      query: enQ,
      language: "en",
      engineMode: "auto",
      chatHistory: historyEn,
    });
    assert.ok(res.text.startsWith("No."));
    assert.equal(res.yesNoVerdict, "no");
    seenEn.add(res.text);
    historyEn.push({ role: "user", text: enQ });
    historyEn.push({ role: "assistant", text: res.text });
  }
  assert.equal(seenEn.size, 10, "All 10 repeated English turns should have distinct phrasing");

  const stats = getAntiRepeatStats();
  assert.ok(stats.lexiconGroupCount >= 60);
  assert.ok(stats.totalRepliesComposed >= 25);
});

test("commandContextEngine segments chained commands, resolves session anaphora, and guards analytical questions", async () => {
  const { planContextualCommands, segmentCommandClauses } = await import(
    "../src/shared/commandContextEngine.ts"
  );

  // 1. Multi-step chained commands without residual Q&A
  const chained = planContextualCommands(
    "Đổi sang tiếng Anh rồi mở camera giúp tôi",
    { currentLanguage: "vi", lastExecutedCommand: null }
  );
  assert.equal(chained.commands.length, 2);
  assert.deepEqual(chained.commands[0], { type: "switch_language", language: "en" });
  assert.deepEqual(chained.commands[1], { type: "open_camera" });
  assert.equal(chained.effectiveLanguage, "en");
  assert.equal(chained.residualQuery, "");

  // 2. Command + agricultural leaf question split cleanly
  const combo = planContextualCommands(
    "Chuyển sang tiếng Anh rồi giải thích bệnh chổi rồng trên nhãn T1",
    { currentLanguage: "vi", lastExecutedCommand: null }
  );
  assert.equal(combo.commands.length, 1);
  assert.deepEqual(combo.commands[0], { type: "switch_language", language: "en" });
  assert.equal(combo.effectiveLanguage, "en");
  assert.ok(combo.residualQuery.toLowerCase().includes("chổi rồng"));

  const comboRes = runLocalAiQuery({
    query: "Chuyển sang tiếng Anh rồi giải thích bệnh chổi rồng trên nhãn T1",
    language: "vi",
    engineMode: "local",
  });
  assert.equal(comboRes.replyLanguageUsed, "en");
  assert.equal(comboRes.commands?.length, 1);
  assert.ok(comboRes.text.includes("T1"));
  assert.equal(comboRes.safetyTriggered, false);

  // 3. Session anaphora: retake scan, flip language back, reopen non-destructive command
  const retake = planContextualCommands("Chụp lại đi", {
    currentLanguage: "vi",
    lastExecutedCommand: null,
  });
  assert.deepEqual(retake.commands, [{ type: "open_camera" }]);

  const flipBack = planContextualCommands("Đổi lại ngôn ngữ giúp tôi", {
    currentLanguage: "en",
    lastExecutedCommand: { type: "switch_language", language: "en" },
  });
  assert.deepEqual(flipBack.commands, [{ type: "switch_language", language: "vi" }]);
  assert.equal(flipBack.effectiveLanguage, "vi");

  const reopenFaq = planContextualCommands("Mở lại đi", {
    currentLanguage: "vi",
    lastExecutedCommand: { type: "open_faq" },
  });
  assert.deepEqual(reopenFaq.commands, [{ type: "open_faq" }]);

  // Safety: never auto-repeat destructive clear chat via "mở lại"
  const neverRepeatClear = planContextualCommands("Mở lại", {
    currentLanguage: "vi",
    lastExecutedCommand: { type: "request_clear_chat" },
  });
  assert.equal(neverRepeatClear.commands.length, 0);

  // 4. Analytical question must NOT be hijacked into UI commands
  const analytical = planContextualCommands(
    "Tại sao đọt non nhãn T1 xoăn khi mở camera chụp?",
    { currentLanguage: "vi", lastExecutedCommand: null }
  );
  assert.equal(analytical.commands.length, 0);

  // 5. Three-step code stays unsegmented
  assert.deepEqual(segmentCommandClauses("T1_CR_CH"), ["T1_CR_CH"]);
});

test("plantScope classifies non-longan plants for external lookup without polluting longan varieties", async () => {
  const { buildExternalPlantSearchTerms, classifyPlantTopic } = await import(
    "../src/shared/plantScope.ts"
  );

  // 1. Named non-longan crops -> external_plant
  const mango = classifyPlantTopic("Cây xoài bị thán thư trên lá xử lý sao?");
  assert.equal(mango.kind, "external_plant");
  assert.equal(mango.matchedPlantLabelVi, "Cây xoài");
  assert.equal(mango.mentionsLonganComparison, false);

  const durian = classifyPlantTopic("How to care for a young durian tree in heavy rain?");
  assert.equal(durian.kind, "external_plant");
  assert.equal(durian.matchedPlantLabelEn, "Durian");

  const rose = classifyPlantTopic("Hoa hồng bị đốm đen trên lá là do đâu?");
  assert.equal(rose.kind, "external_plant");
  assert.equal(rose.matchedPlantLabelVi, "Hoa hồng");

  // 2. Longan variety "Tiêu da bò" must NOT trigger "hồ tiêu" (black pepper)
  const longanVariety = classifyPlantTopic("Nhãn Tiêu da bò mùa mưa có dễ xoăn đọt không?");
  assert.equal(longanVariety.kind, "longan");

  // 3. Vietnamese homonym "nhắn tin / nhận hàng" must NOT be mistaken for "cây nhãn"
  const homonym = classifyPlantTopic("Hôm nay nhận hàng giá vàng bao nhiêu?");
  assert.equal(homonym.kind, "non_plant_offtopic");

  // 4. Follow-up turn about an external plant carries external scope
  const followUpMango = classifyPlantTopic("Vậy có nên tưới nhiều nước không?", [
    "Cây xoài nhà tôi đang ra hoa",
  ]);
  assert.equal(followUpMango.kind, "external_plant");
  assert.equal(followUpMango.matchedPlantLabelVi, "Cây xoài");

  // 5. Comparison mentioning both lychee and longan flags mentionsLonganComparison
  const cmp = classifyPlantTopic("Cây vải thiều khác cây nhãn ở điểm nào?");
  assert.equal(cmp.kind, "external_plant");
  assert.equal(cmp.mentionsLonganComparison, true);

  // 6. Search terms helper extracts clean botanical terms
  const terms = buildExternalPlantSearchTerms(
    "Cho tôi hỏi cây sầu riêng là gì ạ?",
    "vi",
    classifyPlantTopic("Cho tôi hỏi cây sầu riêng là gì ạ?")
  );
  assert.ok(terms.includes("Sầu riêng"));

  // 7. Offline localAiQuery keeps non-longan plants from mapping onto a longan variety & flags external lookup
  const localMango = runLocalAiQuery({
    query: "Cây xoài bị thán thư trên lá xử lý sao?",
    language: "vi",
    engineMode: "local",
  });
  assert.equal(localMango.safetyTriggered, false);
  assert.equal(localMango.isExternalPlantCandidate, true);
  assert.equal(localMango.isGapCandidate, false);
  assert.ok(localMango.text.includes("cây xoài"));
  assert.equal(localMango.text.includes("Tiêu da bò"), false);
});

test("agentCore verifies True/False claims, detects live contradictions, tracks orchard tree trends, and emits ReAct tool steps", async () => {
  const {
    analyzeOrchardTreeTrend,
    evaluateTrueFalseClaim,
    extractOrchardTreeTarget,
    runAgentReasoningLoop,
  } = await import("../src/shared/agentCore.ts");

  // 1. False agricultural myths verified cleanly
  const cutWhole = evaluateTrueFalseClaim({
    query: "Mới thấy vài đọt xoăn thì cắt hết cả cây ngay đúng không?",
    language: "vi",
  });
  assert.equal(cutWhole.hasClaimOrCheck, true);
  assert.equal(cutWhole.verdict, "false");
  assert.equal(cutWhole.ruleId, "truth_cut_whole_tree");
  assert.ok(cutWhole.explanationVi.startsWith("Sai."));

  const shearsMyth = evaluateTrueFalseClaim({
    query: "Bệnh chổi rồng không lây qua kéo cắt đúng không?",
    language: "vi",
  });
  assert.equal(shearsMyth.verdict, "false");
  assert.equal(shearsMyth.ruleId, "truth_not_contagious_tools");

  const fertMyth = evaluateTrueFalseClaim({
    query: "Chổi rồng chỉ do thiếu phân bón đúng không?",
    language: "vi",
  });
  assert.equal(fertMyth.verdict, "false");
  assert.equal(fertMyth.ruleId, "truth_only_fertilizer_deficit");

  const sanitizeTrue = evaluateTrueFalseClaim({
    query: "Nên lau cồn kéo cắt giữa các cây đúng không?",
    language: "vi",
  });
  assert.equal(sanitizeTrue.verdict, "true");
  assert.ok(sanitizeTrue.explanationVi.startsWith("Đúng."));

  // 2. Live weather & scan contradiction checks
  const wetWeatherConflict = evaluateTrueFalseClaim({
    query: "Hôm nay nắng ráo rất đẹp để trồng cây ngay",
    language: "vi",
    weather: {
      regionId: "dong_thap",
      regionNameVi: "Đồng Tháp",
      regionNameEn: "Dong Thap",
      temperatureC: 27,
      humidityPct: 92,
      precipitationMm: 14,
      rainChancePct: 85,
      windKmh: 12,
      fetchedAt: "2026-12-29T00:00:00.000Z",
      isCached: false,
      isSeasonalFallback: false,
      riskLevel: "elevated",
      noteVi: "Ẩm cao.",
      noteEn: "High humidity.",
      sourceLabel: "Open-Meteo",
    },
  });
  assert.equal(wetWeatherConflict.verdict, "false");
  assert.equal(wetWeatherConflict.contradictionFound, true);
  assert.equal(wetWeatherConflict.ruleId, "contradiction_weather_wet");

  const scanConflict = evaluateTrueFalseClaim({
    query: "Lá này hoàn toàn khỏe đúng không?",
    language: "vi",
    lastScan: {
      id: "scan_tf",
      createdAt: "2026-12-29T00:00:00.000Z",
      imageThumb: "",
      fileName: "leaf.jpg",
      label: "choi_rong",
      name: "Nghi chổi rồng",
      confidence: 0.58,
      status: "uncertain",
      message: "Chưa chắc chắn",
      observations: [],
      top3: [],
    },
  });
  assert.equal(scanConflict.verdict, "needs_check");
  assert.equal(scanConflict.contradictionFound, true);

  // 3. Orchard tree tag extraction & longitudinal escalation trend
  assert.equal(extractOrchardTreeTarget("Kiểm tra cây số 2 giúp tôi"), "cây số 2");
  assert.equal(extractOrchardTreeTarget("Review Tree #4 status"), "Tree #4");

  const treeHistory = [
    {
      id: "t1",
      treeTag: "cây số 2",
      normalizedTag: "cay_so_2",
      variety: "T1",
      statusLabel: "binh_thuong" as const,
      confidence: 0.88,
      note: "Cơi đọt bình thường",
      weatherRisk: "low" as const,
      createdAt: "2026-12-20T08:00:00.000Z",
    },
  ];
  const trend = analyzeOrchardTreeTrend({
    treeTag: "cây số 2",
    history: treeHistory,
    query: "Hôm nay cây số 2 mọc chồi nhỏ xoăn chụm bất thường",
  });
  assert.equal(trend.matchedCount, 1);
  assert.equal(trend.suggestedStatus, "choi_rong_nghi");
  assert.ok(trend.trendVi.includes("lần trước ghi nhận bình thường"));

  // 4. Full ReAct loop emits tool statuses + low-confidence retake checkpoint
  const agentLoop = runAgentReasoningLoop({
    query: "Kiểm tra cây số 2 giúp tôi",
    language: "vi",
    treeHistory,
    lastScan: {
      id: "scan_low",
      createdAt: "2026-12-29T00:00:00.000Z",
      imageThumb: "",
      fileName: "leaf_low.jpg",
      label: "choi_rong",
      name: "Nghi chổi rồng",
      confidence: 0.54,
      status: "uncertain",
      message: "Chưa chắc",
      observations: [],
      top3: [],
    },
  });
  assert.equal(agentLoop.recommendedCheckpoint?.actionType, "retake_photo");
  assert.ok(
    agentLoop.toolSteps.some(
      (s) => s.toolId === "photo_scan" && s.status === "needs_input"
    )
  );
  assert.ok(
    agentLoop.toolSteps.some(
      (s) => s.toolId === "tree_memory" && s.status === "ok"
    )
  );

  // 5. End-to-end runLocalAiQuery leads cleanly with True/False verdict & includes tree memory trend
  const localMythRes = runLocalAiQuery({
    query: "Mới thấy vài đọt xoăn thì cắt hết cả cây ngay đúng không?",
    language: "vi",
    engineMode: "local",
  });
  assert.ok(localMythRes.text.startsWith("Sai."));
  assert.equal(localMythRes.agentReasoning?.truthCheck.verdict, "false");
  assert.equal(/\b(khuyên dùng|khuyên nghị|khuyên nông|bà con)\b/i.test(localMythRes.text), false);

  const localTreeRes = runLocalAiQuery({
    query: "Cây số 2 hôm nay bị xoăn chụm rồi",
    language: "vi",
    engineMode: "local",
    treeHistory,
  });
  assert.ok(localTreeRes.text.toLowerCase().includes("cây số 2"));
  assert.ok(localTreeRes.text.includes("bình thường"));
  assert.equal(localTreeRes.agentReasoning?.treeTarget, "Cây số 2");
});