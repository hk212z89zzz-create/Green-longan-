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