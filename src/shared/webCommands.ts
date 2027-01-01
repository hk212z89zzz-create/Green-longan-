/**
 * Shared strict allowlist for AI-parsed web commands, external provider URL
 * safety checks, and /api/explain payload validation.
 *
 * Security principle: AI outputs are NEVER executed as code or URLs. Every
 * command must pass validateWebCommand() against this fixed allowlist.
 */

import {
  ACTIVE_CLASSES,
  DEFAULT_CONF_THRESHOLD,
  type ActiveClassKey,
  type EngineMode,
  type PredictionSource,
  type ScreeningStatus,
} from "./longan.ts";
import {
  err,
  MAX_ANALYZE_CHAT_CONTEXT,
  MAX_CHAT_SNIPPET_CHARS,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  normalizeAndVerifyProbs,
  ok,
  type ChatContextSnippet,
  type ContractError,
  type Result,
} from "./contracts.ts";

export type WebCommand =
  | { readonly type: "open_camera" }
  | { readonly type: "open_file_picker" }
  | { readonly type: "open_faq" }
  | { readonly type: "open_guide" }
  | { readonly type: "switch_language"; readonly language: "vi" | "en" }
  | { readonly type: "set_engine_mode"; readonly mode: EngineMode }
  | { readonly type: "request_clear_chat" };

export const ALLOWED_ENGINE_MODES: readonly EngineMode[] = [
  "auto",
  "local",
  "cloud",
];

export const ALLOWED_COMMAND_TYPES = new Set<WebCommand["type"]>([
  "open_camera",
  "open_file_picker",
  "open_faq",
  "open_guide",
  "switch_language",
  "set_engine_mode",
  "request_clear_chat",
]);

function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/** Validates any unknown command object (from AI JSON or network) against the strict allowlist. */
export function validateWebCommand(raw: unknown): WebCommand | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === "string" ? obj.type.trim() : "";
  if (!ALLOWED_COMMAND_TYPES.has(type as WebCommand["type"])) return null;

  switch (type) {
    case "open_camera":
      return { type: "open_camera" };
    case "open_file_picker":
      return { type: "open_file_picker" };
    case "open_faq":
      return { type: "open_faq" };
    case "open_guide":
      return { type: "open_guide" };
    case "request_clear_chat":
      return { type: "request_clear_chat" };
    case "switch_language": {
      if (obj.language === "vi" || obj.language === "en") {
        return { type: "switch_language", language: obj.language };
      }
      return null;
    }
    case "set_engine_mode": {
      if (
        obj.mode === "auto" ||
        obj.mode === "local" ||
        obj.mode === "cloud"
      ) {
        return { type: "set_engine_mode", mode: obj.mode };
      }
      return null;
    }
    default:
      return null;
  }
}

/**
 * Deterministic offline/fallback command recognizer (VI with/without diacritics & EN).
 * Keeps web command control consistent even when the external AI is offline or rate-limited.
 */
export function detectLocalWebCommand(rawText: string): WebCommand | null {
  const clean = stripDiacritics(rawText);
  if (!clean || clean.length > 140) return null;

  // Never trigger actions for long analytical disease questions that merely mention a word.
  if (
    /^(tai sao|vi sao|lam sao de phan biet|nhu the nao la|la nhan|choi rong|benh|why |how do i tell)/.test(
      clean
    )
  ) {
    return null;
  }

  // Camera
  if (
    /\b(mo camera|bat camera|chup anh|chup la|open camera|turn on camera|take a photo|scan leaf)\b/.test(
      clean
    )
  ) {
    return { type: "open_camera" };
  }

  // File picker
  if (
    /\b(chon anh|tai anh|anh tu tep|mo tep|pick photo|upload photo|choose image|from files)\b/.test(
      clean
    )
  ) {
    return { type: "open_file_picker" };
  }

  // FAQ library
  if (
    /\b(mo kho cau hoi|kho cau hoi|xem faq|cau hoi thuong gap|mo faq|open faq|question bank|q&a bank)\b/.test(
      clean
    )
  ) {
    return { type: "open_faq" };
  }

  // Guided tour / help
  if (
    /\b(mo huong dan|huong dan su dung|xem huong dan|open guide|show guide|start tour)\b/.test(
      clean
    )
  ) {
    return { type: "open_guide" };
  }

  // Language switch
  if (
    /\b(chuyen sang tieng anh|doi sang tieng anh|dung tieng anh|switch to english|english mode|change language to english)\b/.test(
      clean
    )
  ) {
    return { type: "switch_language", language: "en" };
  }
  if (
    /\b(chuyen sang tieng viet|doi sang tieng viet|dung tieng viet|switch to vietnamese|vietnamese mode|change language to vietnamese)\b/.test(
      clean
    )
  ) {
    return { type: "switch_language", language: "vi" };
  }

  // Engine mode switch
  if (
    /\b(dung mobilenet|che do cuc bo|chuyen sang mobilenet|chuyen sang cuc bo|use local model|switch to local|local mode)\b/.test(
      clean
    )
  ) {
    return { type: "set_engine_mode", mode: "local" };
  }
  if (
    /\b(dung ai ngoai|che do ai ngoai|chuyen sang ai ngoai|use external ai|use cloud ai|cloud mode|external ai mode)\b/.test(
      clean
    )
  ) {
    return { type: "set_engine_mode", mode: "cloud" };
  }
  if (
    /\b(che do tu dong|chuyen sang tu dong|auto mode|switch to auto)\b/.test(
      clean
    )
  ) {
    return { type: "set_engine_mode", mode: "auto" };
  }

  // Clear chat (always asks user confirmation in UI before clearing!)
  if (
    /\b(xoa lich su|xoa cuoc tro chuyen|xoa doan chat|don sach chat|clear chat|clear history|delete conversation)\b/.test(
      clean
    )
  ) {
    return { type: "request_clear_chat" };
  }

  return null;
}

export function formatWebCommandNotice(
  cmd: WebCommand,
  lang: "vi" | "en"
): string {
  const isEn = lang === "en";
  switch (cmd.type) {
    case "open_camera":
      return isEn ? "Opening camera." : "Tôi đang mở camera.";
    case "open_file_picker":
      return isEn ? "Opening photo picker." : "Tôi đang mở bộ chọn ảnh.";
    case "open_faq":
      return isEn ? "Opening offline Q&A bank." : "Tôi đang mở kho câu hỏi offline.";
    case "open_guide":
      return isEn ? "Opening guide." : "Tôi đang mở hướng dẫn.";
    case "switch_language":
      return cmd.language === "en"
        ? "Switched to English."
        : "Đã chuyển sang tiếng Việt.";
    case "set_engine_mode":
      return cmd.mode === "local" || cmd.mode === "cloud"
        ? isEn
          ? "Using offline data."
          : "Đang dùng dữ liệu nội bộ."
        : isEn
          ? "Tap the Bridge toggle to enable Google AI."
          : "Bấm nút Cầu nối để bật Google AI.";
    case "request_clear_chat":
      return isEn
        ? "Confirm below to clear this chat."
        : "Xác nhận bên dưới để xóa đoạn chat.";
  }
}

/**
 * Strips any internal [[CMD:...]] control marker emitted by AI 2 and extracts
 * a strictly allowlisted command if valid.
 */
export function extractCommandMarker(text: string): {
  cleanText: string;
  command: WebCommand | null;
} {
  const markerRe = /\[\[CMD:(\{[\s\S]*?\})\]\]/;
  const match = markerRe.exec(text);
  if (!match || !match[1]) {
    return { cleanText: text, command: null };
  }
  let command: WebCommand | null = null;
  try {
    command = validateWebCommand(JSON.parse(match[1]));
  } catch {
    command = null;
  }
  const cleanText = text.replace(markerRe, "").trim();
  return { cleanText, command };
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".localhost")
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (/^(fc|fd|fe80)/i.test(h)) return true;
  return false;
}

/** Validates external OpenAI-compatible base URLs to prevent SSRF/plaintext leaks. */
export function validateExternalBaseUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed.href.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export interface ValidatedExplainRequest {
  readonly lang: "vi" | "en";
  readonly label: ActiveClassKey;
  readonly confidence: number;
  readonly probs: Record<ActiveClassKey, number>;
  readonly status: ScreeningStatus;
  readonly threshold: number;
  readonly source: PredictionSource;
  readonly observations: string[];
  readonly chatContext: ChatContextSnippet[];
}

export function validateExplainRequest(
  body: unknown
): Result<ValidatedExplainRequest, ContractError> {
  const rec = (body && typeof body === "object" && !Array.isArray(body)
    ? body
    : {}) as Record<string, unknown>;
  const lang: "vi" | "en" = rec.language === "en" ? "en" : "vi";
  const rawLabel = typeof rec.label === "string" ? rec.label : "";
  if (!(ACTIVE_CLASSES as readonly string[]).includes(rawLabel)) {
    return err({
      kind: "requires",
      status: 400,
      message:
        lang === "en"
          ? "Invalid screening class label."
          : "Nhãn sàng lọc không hợp lệ.",
    });
  }
  const label = rawLabel as ActiveClassKey;
  const rawConf = Number(rec.confidence);
  const confidence = Number.isFinite(rawConf)
    ? Math.max(0, Math.min(1, rawConf))
    : 0;
  const rawThr = Number(rec.threshold);
  const threshold =
    Number.isFinite(rawThr) &&
    rawThr >= MIN_THRESHOLD &&
    rawThr <= MAX_THRESHOLD
      ? rawThr
      : DEFAULT_CONF_THRESHOLD;
  const status: ScreeningStatus =
    rec.status === "ok" || rec.status === "uncertain" || rec.status === "not_leaf"
      ? rec.status
      : label === "khong_phai_la_nhan"
        ? "not_leaf"
        : confidence < threshold
          ? "uncertain"
          : "ok";
  const source: PredictionSource =
    rec.source === "mobilenet_tfjs" ? "mobilenet_tfjs" : "cloud_ai";
  const probs = normalizeAndVerifyProbs(
    rec.probs && typeof rec.probs === "object"
      ? (rec.probs as Partial<Record<ActiveClassKey, number>>)
      : undefined,
    label,
    confidence
  );
  const observations = Array.isArray(rec.observations)
    ? rec.observations
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 260))
        .slice(0, 4)
    : [];
  const chatContext: ChatContextSnippet[] = Array.isArray(rec.chatContext)
    ? rec.chatContext
        .filter(
          (m): m is { role: "user" | "assistant"; text: string } =>
            Boolean(m) &&
            typeof m === "object" &&
            ((m as { role?: unknown }).role === "user" ||
              (m as { role?: unknown }).role === "assistant") &&
            typeof (m as { text?: unknown }).text === "string" &&
            (m as { text: string }).text.trim().length > 0
        )
        .slice(-MAX_ANALYZE_CHAT_CONTEXT)
        .map((m) => ({
          role: m.role,
          text: m.text.trim().slice(0, MAX_CHAT_SNIPPET_CHARS),
        }))
    : [];

  return ok({
    lang,
    label,
    confidence,
    probs,
    status,
    threshold,
    source,
    observations,
    chatContext,
  });
}

export type ApiKeyInspectionStatus =
  | "ok"
  | "missing"
  | "placeholder"
  | "matches_dev_passcode"
  | "too_short";

const PLACEHOLDER_API_KEY_RE =
  /^(my_gemini_api_key|my_external_api_key|my_api_key|your_api_key|api_key_here|replace_me|changeme|placeholder|todo|none|null|test|demo)$/i;

/**
 * Checks whether a configured API key env value looks usable without ever
 * returning or logging the secret itself.
 */
export function inspectApiKeyValue(
  rawKey: string,
  devPasscode = ""
): ApiKeyInspectionStatus {
  const key = rawKey.trim();
  if (!key) return "missing";
  if (devPasscode && key === devPasscode.trim()) {
    return "matches_dev_passcode";
  }
  if (PLACEHOLDER_API_KEY_RE.test(key) || /^MY_[A-Z0-9_]+$/i.test(key)) {
    return "placeholder";
  }
  if (key.length < 20) {
    return "too_short";
  }
  return "ok";
}

export type DevPasscodeStrength = "missing" | "weak" | "ok";

const COMMON_WEAK_PASSCODE_RE =
  /^(password|passcode|admin|secret|qwerty|letmein|welcome|nhanxanh|longan|test|demo|dev[a-z]+|\d+)$/i;

const PLACEHOLDER_PASSCODE_RE =
  /^(my_dev_mode_passcode|my_passcode|your_dev_mode_passcode|your_passcode|passcode_here|dev_passcode_here|replace_me|changeme|placeholder|todo|none|null)$/i;

/**
 * Normalizes a server-side DEV_MODE_PASSCODE env value: trims whitespace,
 * strips matching wrapping quotes, and treats example placeholders as unset.
 */
export function normalizeEnvPasscode(rawPasscode: string): string {
  let value = (rawPasscode || "").trim();
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return "";
  if (
    PLACEHOLDER_PASSCODE_RE.test(value) ||
    /^MY_[A-Z0-9_]+$/.test(value) ||
    /^YOUR_[A-Z0-9_]+$/.test(value)
  ) {
    return "";
  }
  return value;
}

/**
 * Classifies Dev Mode passcode strength using general heuristics without ever
 * returning, logging, or exposing the secret value or its exact length.
 */
export function inspectDevPasscodeStrength(
  rawPasscode: string
): DevPasscodeStrength {
  const value = normalizeEnvPasscode(rawPasscode);
  if (!value) return "missing";
  if (value.length < 12) return "weak";
  if (COMMON_WEAK_PASSCODE_RE.test(value)) return "weak";
  const hasLetter = /[a-zA-Z]/.test(value);
  const hasDigitOrSymbol = /[\d\W_]/.test(value);
  if (!hasLetter || !hasDigitOrSymbol) return "weak";
  return "ok";
}