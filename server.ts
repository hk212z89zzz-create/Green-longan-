import "dotenv/config";
import compression from "compression";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  DEFAULT_REGION_ID,
  buildCitationsFromSelection,
  buildSeasonalWeatherFallback,
  evaluatePlantingSuitability,
  evaluateWeatherRisk,
  getRegionById,
  inferRegionFromTimezone,
  isPublicIpAddress,
  roundCoord,
  sanitizeCitations,
  sanitizeSafeExternalUrl,
  sanitizeWebResults,
  selectRelevantReferenceDocs,
  snapToNearestRegion,
  validateReferenceDocIds,
  validateRegionId,
  validateWeatherSummaryInput,
  type LonganRegion,
  type RegionWeatherSnapshot,
  type SourceCitation,
  type WeatherLocationSource,
  type WebSearchResultItem,
} from "./src/shared/references.ts";
import {
  inspectApiKeyValue,
  inspectDevPasscodeStrength,
  isPrivateOrLocalHostname,
  normalizeEnvPasscode,
} from "./src/shared/webCommands.ts";
import {
  ACTIVE_SAFETY_RULE_COUNT,
  CORE_KNOWLEDGE_ENTRIES,
  SAFETY_STOP_RULES,
  checkSafetyGuardrail,
} from "./src/shared/knowledgeCore.ts";
import { stripDiacritics } from "./src/shared/textUtils.ts";
import {
  analyzeConversationContext,
  evaluateContextualYesNo,
  type ContextTurnInput,
} from "./src/shared/contextAnalyzer.ts";
import {
  isActiveClassKey,
  type ScanResult,
} from "./src/shared/longan.ts";
import {
  sanitizePlainText,
  validateAndScreenLearnedCandidate,
  validateBridgeImportPayload,
  type BridgeGapQuestion,
  type BridgeSyncDraft,
} from "./src/shared/trainableKnowledge.ts";
import {
  buildExternalPlantSearchTerms,
  classifyPlantTopic,
  type PlantTopicClassification,
} from "./src/shared/plantScope.ts";
import { evaluateTrueFalseClaim } from "./src/shared/agentCore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR =
  path.basename(__dirname) === "dist-server"
    ? path.resolve(__dirname, "..")
    : __dirname;
const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;

function getPlainBody(body: unknown): Record<string, unknown> {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}

const app = express();
app.disable("x-powered-by");

const trustProxyEnv = process.env.TRUST_PROXY_HOPS?.trim();
if (trustProxyEnv !== undefined && trustProxyEnv.length > 0) {
  const hops = Number(trustProxyEnv);
  if (Number.isInteger(hops) && hops >= 0) {
    app.set("trust proxy", hops);
  }
} else if (isProduction || Boolean(process.env.K_SERVICE)) {
  app.set("trust proxy", 1);
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  if (isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    if (process.env.ENABLE_FRAME_ANCESTORS === "true") {
      res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
    }
  }
  let normalizedPath = req.path.toLowerCase();
  try {
    normalizedPath = decodeURIComponent(req.path).toLowerCase();
  } catch {
    res.status(400).end();
    return;
  }
  if (
    normalizedPath === "/assets/aistudio" ||
    normalizedPath.startsWith("/assets/aistudio/")
  ) {
    res.status(404).end();
    return;
  }
  next();
});

app.use(compression({ threshold: 1024 }));

const smallJsonParser = express.json({ limit: "32kb" });
const bridgeJsonParser = express.json({ limit: "128kb" });
app.use("/api/dev", smallJsonParser);
app.use("/api/bridge", bridgeJsonParser);
app.use("/api/external", smallJsonParser);

// Catch malformed JSON or oversized payloads cleanly without leaking stack traces.
app.use(
  (
    err: { type?: string; status?: number },
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      res.status(400).json({ error: "Dữ liệu JSON gửi lên không hợp lệ." });
      return;
    }
    if (err?.type === "entity.too.large" || err?.status === 413) {
      res.status(413).json({
        error: "Dữ liệu gửi lên quá lớn. Vui lòng rút gọn và thử lại.",
      });
      return;
    }
    next(err);
  }
);

function getServerGeminiKey(): string {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (
    !key ||
    key.startsWith("YOUR_") ||
    key.startsWith("AIzaSy_replace") ||
    inspectApiKeyValue(key, getEnvPasscode()) !== "ok"
  ) {
    return "";
  }
  return key;
}

function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = getServerGeminiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

type GoogleToolKind = "google_search" | "url_context";
const toolCooldownByKey = new Map<string, number>();

function getKeyFingerprint(apiKey: string): string {
  return crypto.createHash("sha256").update(apiKey, "utf8").digest("hex").slice(0, 12);
}

function isGoogleToolAvailableForKey(apiKey: string, tool: GoogleToolKind): boolean {
  if (!apiKey) return false;
  const cacheKey = `${getKeyFingerprint(apiKey)}:${tool}`;
  const until = toolCooldownByKey.get(cacheKey) ?? 0;
  return Date.now() >= until;
}

function markGoogleToolQuotaCooldown(
  apiKey: string,
  tool: GoogleToolKind,
  durationMs: number = 30 * 60 * 1000
) {
  if (!apiKey) return;
  const cacheKey = `${getKeyFingerprint(apiKey)}:${tool}`;
  toolCooldownByKey.set(cacheKey, Date.now() + durationMs);
}

function extractSafeUserUrls(rawText: string, maxUrls = 20): string[] {
  const matches = rawText.match(/https?:\/\/[^\s<>"')\]}]+/gi) ?? [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/g, "");
    const safe = sanitizeSafeExternalUrl(cleaned);
    if (!safe || seen.has(safe)) continue;
    try {
      const parsed = new URL(safe);
      if (isPrivateOrLocalHostname(parsed.hostname)) continue;
      seen.add(safe);
      out.push(parsed.toString());
      if (out.length >= maxUrls) break;
    } catch {
      continue;
    }
  }
  return out;
}

app.get("/api/health", (_req, res) => {
  const apiKey = getServerGeminiKey();
  const geminiReady = Boolean(apiKey);
  res.json({
    status: "ok",
    service: "nhan-xanh",
    version: "0.4.2",
    stage: "Thử nghiệm",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    aiMode: geminiReady ? "manual_google_bridge" : "local_100m_unified",
    cloudAiRemoved: !geminiReady,
    geminiConsultConfigured: geminiReady,
    googleSearchEnabled: geminiReady && isGoogleToolAvailableForKey(apiKey, "google_search"),
    urlContextEnabled: geminiReady && isGoogleToolAvailableForKey(apiKey, "url_context"),
    networkLocationEnabled: true,
    bridgeEnabled: true,
    offlineMode: true,
    aiConfigured: geminiReady,
    aiKeyWarning: null,
    aiProvider: geminiReady ? "google_ai_bridge" : "local_unified_100m",
    aiProviderMode: geminiReady ? "manual_google_bridge" : "local",
    weatherEnabled: true,
    googleAiDailyLimit: GOOGLE_AI_DAILY_LIMIT_MAX,
  });
});

// Developer Mode session auth & rate limiting (strictly server-side).
const DEV_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const DEV_RATE_WINDOW_MS = 10 * 60 * 1000;
const DEV_MAX_FAILED_ATTEMPTS = 8;
const DEV_GLOBAL_MAX_FAILED_ATTEMPTS = 60;

const WEATHER_RATE_WINDOW_MS = 10 * 60 * 1000;
const rawWeatherLimit = Number(process.env.WEATHER_RATE_LIMIT_PER_10_MIN);
const WEATHER_RATE_LIMIT_MAX =
  Number.isFinite(rawWeatherLimit) && rawWeatherLimit >= 5
    ? Math.floor(rawWeatherLimit)
    : 60;

let claimedDevPasscodeHash: { salt: string; hash: string } | null = null;
const devSessions = new Map<string, number>();
const devFailedAttempts = new Map<string, { count: number; resetAt: number }>();
let devGlobalFailedAttempts = { count: 0, resetAt: 0 };
const weatherRequestBuckets = new Map<string, { count: number; resetAt: number }>();

function hashPasscode(
  passcode: string,
  saltHex?: string
): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(passcode, salt, 64).toString("hex");
  return { salt, hash: derived };
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getClientIp(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function checkWeatherRateLimit(
  req: express.Request,
  res: express.Response,
  lang: "vi" | "en"
): boolean {
  const now = Date.now();
  if (weatherRequestBuckets.size > 2000) {
    for (const [k, v] of weatherRequestBuckets.entries()) {
      if (v.resetAt <= now) weatherRequestBuckets.delete(k);
    }
  }
  const ip = getClientIp(req);
  let entry = weatherRequestBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + WEATHER_RATE_WINDOW_MS };
    weatherRequestBuckets.set(ip, entry);
    return true;
  }
  if (entry.count >= WEATHER_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      error:
        lang === "en"
          ? `Too many weather requests. Please try again in ${retryAfterSec}s.`
          : `Mạng của bạn gửi hơi nhiều yêu cầu thời tiết. Vui lòng thử lại sau ${retryAfterSec} giây.`,
    });
    return false;
  }
  entry.count += 1;
  return true;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [token, expiresAt] of devSessions.entries()) {
    if (expiresAt <= now) {
      devSessions.delete(token);
    }
  }
}

function issueDevToken(): { token: string; expiresInMs: number } {
  pruneExpiredSessions();
  const token = crypto.randomBytes(24).toString("hex");
  devSessions.set(token, Date.now() + DEV_SESSION_TTL_MS);
  return { token, expiresInMs: DEV_SESSION_TTL_MS };
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    return null;
  }
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

function verifyDevSession(req: express.Request): string | null {
  pruneExpiredSessions();
  const token = extractBearerToken(req);
  if (!token) return null;
  const expiresAt = devSessions.get(token);
  if (!expiresAt || expiresAt <= Date.now()) {
    devSessions.delete(token);
    return null;
  }
  return token;
}

function getEnvPasscode(): string {
  return normalizeEnvPasscode(process.env.DEV_MODE_PASSCODE || "");
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (devGlobalFailedAttempts.resetAt <= now) {
    devGlobalFailedAttempts = { count: 0, resetAt: 0 };
  } else if (devGlobalFailedAttempts.count >= DEV_GLOBAL_MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((devGlobalFailedAttempts.resetAt - now) / 1000)),
    };
  }
  const entry = devFailedAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    devFailedAttempts.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= DEV_MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  if (devFailedAttempts.size > 2000) {
    for (const [k, v] of devFailedAttempts.entries()) {
      if (v.resetAt <= now) devFailedAttempts.delete(k);
    }
  }
  const entry = devFailedAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    devFailedAttempts.set(ip, { count: 1, resetAt: now + DEV_RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (devGlobalFailedAttempts.resetAt <= now) {
    devGlobalFailedAttempts = { count: 1, resetAt: now + DEV_RATE_WINDOW_MS };
  } else {
    devGlobalFailedAttempts.count += 1;
  }
}

app.get("/api/dev/config", (_req, res) => {
  const envConfigured = getEnvPasscode().length > 0;
  res.json({
    envConfigured,
    setupRequired:
      !isProduction && !envConfigured && claimedDevPasscodeHash === null,
    canResetBeta:
      !isProduction && !envConfigured && claimedDevPasscodeHash !== null,
    productionPasscodeMissing: isProduction && !envConfigured,
  });
});

app.post("/api/dev/setup", (req, res) => {
  const body = getPlainBody(req.body);
  const rawLang = typeof body.language === "string" ? body.language : undefined;
  const lang: "vi" | "en" = rawLang === "en" ? "en" : "vi";
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    res.status(429).json({
      error:
        lang === "en"
          ? `Too many requests. Try again in ${limit.retryAfterSec}s.`
          : `Thao tác quá nhanh. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
    });
    return;
  }
  if (isProduction && getEnvPasscode().length === 0) {
    res.status(403).json({
      error:
        lang === "en"
          ? "Developer passcode setup is disabled in production. Set DEV_MODE_PASSCODE on the server."
          : "Đã khóa tự tạo mật khẩu ở bản chạy thật. Vui lòng đặt biến DEV_MODE_PASSCODE trên máy chủ.",
    });
    return;
  }
  if (getEnvPasscode().length > 0 || claimedDevPasscodeHash !== null) {
    res.status(409).json({
      error:
        lang === "en"
          ? "Developer passcode is already configured."
          : "Mật khẩu chế độ nhà phát triển đã được thiết lập.",
    });
    return;
  }
  const passcode = String(body.passcode || "").trim();
  if (passcode.length < 6 || passcode.length > 64) {
    recordFailedAttempt(ip);
    res.status(400).json({
      error:
        lang === "en"
          ? "Passcode must be between 6 and 64 characters."
          : "Mật khẩu phải dài từ 6 đến 64 ký tự.",
    });
    return;
  }
  claimedDevPasscodeHash = hashPasscode(passcode);
  devFailedAttempts.delete(ip);
  res.status(201).json(issueDevToken());
});

app.post("/api/dev/reset", (req, res) => {
  const body = getPlainBody(req.body);
  const rawLang = typeof body.language === "string" ? body.language : undefined;
  const lang: "vi" | "en" = rawLang === "en" ? "en" : "vi";
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    res.status(429).json({
      error:
        lang === "en"
          ? `Too many requests. Try again in ${limit.retryAfterSec}s.`
          : `Thao tác quá nhanh. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
    });
    return;
  }
  if (isProduction || getEnvPasscode().length > 0) {
    res.status(403).json({
      error:
        lang === "en"
          ? "Beta passcode reset is unavailable when DEV_MODE_PASSCODE is configured on the server or in production."
          : "Không thể đặt lại trực tiếp khi máy chủ đang dùng biến DEV_MODE_PASSCODE hoặc ở bản chạy thật.",
    });
    return;
  }
  claimedDevPasscodeHash = null;
  devSessions.clear();
  devFailedAttempts.delete(ip);
  res.json({ ok: true, setupRequired: true });
});

app.post("/api/dev/verify", (req, res) => {
  const body = getPlainBody(req.body);
  const rawLang = typeof body.language === "string" ? body.language : undefined;
  const lang: "vi" | "en" = rawLang === "en" ? "en" : "vi";
  const envPasscode = getEnvPasscode();
  const canResetBeta =
    !isProduction && envPasscode.length === 0 && claimedDevPasscodeHash !== null;
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.status(429).json({
      error:
        lang === "en"
          ? `Too many failed attempts. Try again in ${limit.retryAfterSec}s.`
          : `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
      canResetBeta,
    });
    return;
  }

  const passcode = String(body.passcode || "").trim();
  if (!passcode) {
    res.status(400).json({
      error:
        lang === "en"
          ? "Please enter the developer passcode."
          : "Vui lòng nhập mật khẩu nhà phát triển.",
    });
    return;
  }

  let ok = false;
  if (envPasscode.length > 0) {
    ok = timingSafeTextEqual(passcode, envPasscode);
  } else if (claimedDevPasscodeHash) {
    const candidate = hashPasscode(passcode, claimedDevPasscodeHash.salt);
    ok = timingSafeTextEqual(candidate.hash, claimedDevPasscodeHash.hash);
  } else if (isProduction) {
    res.status(403).json({
      error:
        lang === "en"
          ? "DEV_MODE_PASSCODE is not set on this production server yet."
          : "Máy chủ chạy thật chưa đặt biến DEV_MODE_PASSCODE.",
      productionPasscodeMissing: true,
    });
    return;
  } else {
    res.status(409).json({
      error:
        lang === "en"
          ? "Developer passcode is not set yet."
          : "Chưa thiết lập mật khẩu chế độ nhà phát triển.",
      setupRequired: true,
    });
    return;
  }

  if (!ok) {
    recordFailedAttempt(ip);
    res.status(401).json({
      error:
        envPasscode.length > 0
          ? lang === "en"
            ? "Incorrect passcode. Check Caps Lock/keyboard and verify against the server DEV_MODE_PASSCODE secret."
            : "Mật khẩu chưa đúng. Hãy kiểm tra bộ gõ/Caps Lock hoặc đối chiếu đúng biến DEV_MODE_PASSCODE trên máy chủ."
          : lang === "en"
            ? "Incorrect beta passcode. You can re-enter it or reset your local beta passcode below."
            : "Mật khẩu beta chưa đúng. Bạn có thể kiểm tra lại hoặc bấm đặt lại mật khẩu beta bên dưới.",
      canResetBeta,
    });
    return;
  }

  devFailedAttempts.delete(ip);
  res.json(issueDevToken());
});

function getBridgeToken(): string {
  return (process.env.BRIDGE_SYNC_TOKEN || "").trim();
}

function verifyBridgeOrDevAuth(req: express.Request): boolean {
  if (verifyDevSession(req)) return true;
  const configuredToken = getBridgeToken();
  if (configuredToken.length < 8) return false;
  const bearer = extractBearerToken(req);
  if (!bearer) return false;
  return timingSafeTextEqual(bearer, configuredToken);
}

const BRIDGE_RATE_WINDOW_MS = 10 * 60 * 1000;
const BRIDGE_RATE_LIMIT_MAX = 20;
const bridgeRequestBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BRIDGE_GAP_QUEUE = 30;
const MAX_BRIDGE_DRAFT_QUEUE = 100;
let bridgeGapQueue: BridgeGapQuestion[] = [];
let bridgeDraftQueue: BridgeSyncDraft[] = [];

function checkBridgeRateLimit(
  req: express.Request,
  res: express.Response
): boolean {
  const now = Date.now();
  if (bridgeRequestBuckets.size > 1000) {
    for (const [k, v] of bridgeRequestBuckets.entries()) {
      if (v.resetAt <= now) bridgeRequestBuckets.delete(k);
    }
  }
  const ip = getClientIp(req);
  let entry = bridgeRequestBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + BRIDGE_RATE_WINDOW_MS };
    bridgeRequestBuckets.set(ip, entry);
    return true;
  }
  if (entry.count >= BRIDGE_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      error: `Quá nhiều lượt đồng bộ bridge. Vui lòng thử lại sau ${retryAfterSec} giây.`,
    });
    return false;
  }
  entry.count += 1;
  return true;
}

app.get("/api/dev/status", (req, res) => {
  const token = verifyDevSession(req);
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const envPasscode = getEnvPasscode();
  const geminiReady = Boolean(getServerGeminiClient());
  res.json({
    version: "0.4.2",
    stage: "Thử nghiệm",
    service: "nhan-xanh",
    nodeVersion: process.version,
    uptimeSeconds: Math.round(process.uptime()),
    aiMode: geminiReady ? "hybrid_gemini_local" : "local_trainable_dual",
    cloudAiRemoved: !geminiReady,
    geminiConsultConfigured: geminiReady,
    bridgeEnabled: true,
    bridgeTokenConfigured: getBridgeToken().length >= 8,
    pendingBridgeDrafts: bridgeDraftQueue.length,
    gapQuestionsCount: bridgeGapQueue.length,
    envPasscodeConfigured: envPasscode.length > 0,
    passcodeStrength: inspectDevPasscodeStrength(envPasscode),
    activeSessions: devSessions.size,
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/dev/logout", (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    devSessions.delete(token);
  }
  res.json({ ok: true });
});

// Privacy-safe network region cache (stores SHA-256 IP hash -> rounded coords/region only; raw IP is never logged or stored).
interface ResolvedNetworkLocation {
  region: LonganRegion;
  lat: number;
  lon: number;
  cityLabel: string | null;
  locationSource: WeatherLocationSource;
}

const networkLocationCache = new Map<
  string,
  { value: ResolvedNetworkLocation; expiresAt: number }
>();

function extractPublicCandidateIp(req: express.Request): string | null {
  const rawIp = (req.ip || req.socket.remoteAddress || "").trim();
  const normalizedIp = rawIp.startsWith("::ffff:") ? rawIp.slice(7) : rawIp;
  return isPublicIpAddress(normalizedIp) ? normalizedIp : null;
}

async function resolveNetworkRegion(
  req: express.Request,
  tz?: string | null,
  locale?: string | null
): Promise<ResolvedNetworkLocation> {
  const tzRegion = inferRegionFromTimezone(tz, locale);
  const candidateIp = extractPublicCandidateIp(req);
  if (!candidateIp) {
    return {
      region: tzRegion,
      lat: tzRegion.lat,
      lon: tzRegion.lon,
      cityLabel: null,
      locationSource: "timezone",
    };
  }

  const ipHash = crypto
    .createHash("sha256")
    .update(candidateIp)
    .digest("hex")
    .slice(0, 24);
  const now = Date.now();
  if (networkLocationCache.size > 1000) {
    for (const [k, v] of networkLocationCache.entries()) {
      if (v.expiresAt <= now) networkLocationCache.delete(k);
    }
  }
  const cached = networkLocationCache.get(ipHash);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const lookupUrl = `https://ipwho.is/${encodeURIComponent(
      candidateIp
    )}?fields=success,country_code,region,city,latitude,longitude`;
    const upstream = await fetch(lookupUrl, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      throw new Error(`IP_GEO_HTTP_${upstream.status}`);
    }
    const payload = (await upstream.json()) as {
      success?: boolean;
      country_code?: string;
      region?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
    };
    const lat = Number(payload.latitude);
    const lon = Number(payload.longitude);
    const inVietnam =
      payload.country_code === "VN" ||
      (Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        lat >= 7 &&
        lat <= 25 &&
        lon >= 100 &&
        lon <= 112);

    if (!payload.success || !Number.isFinite(lat) || !Number.isFinite(lon) || !inVietnam) {
      const fallback: ResolvedNetworkLocation = {
        region: tzRegion,
        lat: tzRegion.lat,
        lon: tzRegion.lon,
        cityLabel: null,
        locationSource: "timezone",
      };
      networkLocationCache.set(ipHash, {
        value: fallback,
        expiresAt: now + WEATHER_CACHE_TTL_MS,
      });
      return fallback;
    }

    const snapped = snapToNearestRegion(lat, lon);
    const cleanCity = sanitizePlainText(payload.city || payload.region || "", 40);
    const result: ResolvedNetworkLocation = {
      region: snapped,
      lat: roundCoord(lat),
      lon: roundCoord(lon),
      cityLabel: cleanCity.length >= 2 ? cleanCity : null,
      locationSource: "network_ip",
    };
    networkLocationCache.set(ipHash, {
      value: result,
      expiresAt: now + WEATHER_CACHE_TTL_MS,
    });
    return result;
  } catch {
    return {
      region: tzRegion,
      lat: tzRegion.lat,
      lon: tzRegion.lon,
      cityLabel: null,
      locationSource: "timezone",
    };
  } finally {
    clearTimeout(timer);
  }
}

// Privacy-safe regional weather cache (Open-Meteo keyless API by rounded centroid only).
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const weatherRegionCache = new Map<
  string,
  { snapshot: RegionWeatherSnapshot; expiresAt: number }
>();

app.get("/api/location/auto", async (req, res) => {
  const lang: "vi" | "en" = req.query.lang === "en" ? "en" : "vi";
  if (!checkWeatherRateLimit(req, res, lang)) {
    return;
  }
  const tz = typeof req.query.tz === "string" ? req.query.tz.slice(0, 64) : undefined;
  const locale =
    typeof req.query.locale === "string" ? req.query.locale.slice(0, 32) : undefined;
  const resolved = await resolveNetworkRegion(req, tz, locale);
  const displayVi =
    resolved.cityLabel &&
    !stripDiacritics(resolved.cityLabel).includes(stripDiacritics(resolved.region.nameVi))
      ? `${resolved.cityLabel} (gần ${resolved.region.nameVi})`
      : resolved.region.nameVi;
  const displayEn =
    resolved.cityLabel &&
    !stripDiacritics(resolved.cityLabel).includes(stripDiacritics(resolved.region.nameEn))
      ? `${resolved.cityLabel} (near ${resolved.region.nameEn})`
      : resolved.region.nameEn;

  res.json({
    regionId: resolved.region.id,
    regionNameVi: displayVi,
    regionNameEn: displayEn,
    lat: resolved.lat,
    lon: resolved.lon,
    locationSource: resolved.locationSource,
  });
});

app.get("/api/weather", async (req, res) => {
  const lang: "vi" | "en" = req.query.lang === "en" ? "en" : "vi";
  if (!checkWeatherRateLimit(req, res, lang)) {
    return;
  }

  const wantsAuto = req.query.auto === "1" || req.query.auto === "true";
  const queryRegionId = validateRegionId(req.query.regionId ?? req.query.region);
  let region = queryRegionId ? getRegionById(queryRegionId) : null;
  let targetLat = region ? region.lat : 0;
  let targetLon = region ? region.lon : 0;
  let locationSource: WeatherLocationSource = "manual";
  let displayCityLabel: string | null = null;

  if (!region && wantsAuto) {
    const tz = typeof req.query.tz === "string" ? req.query.tz.slice(0, 64) : undefined;
    const locale =
      typeof req.query.locale === "string" ? req.query.locale.slice(0, 32) : undefined;
    const resolved = await resolveNetworkRegion(req, tz, locale);
    region = resolved.region;
    targetLat = resolved.lat;
    targetLon = resolved.lon;
    locationSource = resolved.locationSource;
    displayCityLabel = resolved.cityLabel;
  } else if (!region && req.query.lat !== undefined && req.query.lon !== undefined) {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= 7 &&
      lat <= 25 &&
      lon >= 100 &&
      lon <= 112
    ) {
      region = snapToNearestRegion(lat, lon);
      targetLat = roundCoord(lat);
      targetLon = roundCoord(lon);
      locationSource = "gps";
    }
  }

  if (!region) {
    region = getRegionById(DEFAULT_REGION_ID)!;
    targetLat = region.lat;
    targetLon = region.lon;
  } else if (targetLat === 0 && targetLon === 0) {
    targetLat = region.lat;
    targetLon = region.lon;
  }

  const regionNameVi =
    displayCityLabel &&
    !stripDiacritics(displayCityLabel).includes(stripDiacritics(region.nameVi))
      ? `${displayCityLabel} (gần ${region.nameVi})`
      : region.nameVi;
  const regionNameEn =
    displayCityLabel &&
    !stripDiacritics(displayCityLabel).includes(stripDiacritics(region.nameEn))
      ? `${displayCityLabel} (near ${region.nameEn})`
      : region.nameEn;

  const cacheKey = `${region.id}:${targetLat}:${targetLon}`;
  const cached = weatherRegionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({
      ...cached.snapshot,
      regionNameVi,
      regionNameEn,
      locationSource,
      isCached: true,
    });
    return;
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(targetLat));
  url.searchParams.set("longitude", String(targetLon));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m"
  );
  url.searchParams.set("hourly", "precipitation_probability");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", "Asia/Ho_Chi_Minh");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const upstream = await fetch(url.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      throw new Error(`OPEN_METEO_HTTP_${upstream.status}`);
    }
    const payload = (await upstream.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
      };
      hourly?: {
        precipitation_probability?: number[];
      };
    };
    const temp = Number(payload.current?.temperature_2m);
    const hum = Number(payload.current?.relative_humidity_2m);
    const rain = Number(payload.current?.precipitation ?? 0);
    const wind = Number(payload.current?.wind_speed_10m);
    if (!Number.isFinite(temp) || !Number.isFinite(hum)) {
      throw new Error("OPEN_METEO_INVALID_PAYLOAD");
    }

    const probs = Array.isArray(payload.hourly?.precipitation_probability)
      ? payload.hourly.precipitation_probability
          .filter((v): v is number => Number.isFinite(v))
          .slice(0, 12)
      : [];
    const rainChancePct = probs.length > 0 ? Math.max(...probs) : null;
    const isDry = region.drySeasonMonths.includes(new Date().getMonth() + 1);
    const risk = evaluateWeatherRisk({
      temperatureC: temp,
      humidityPct: hum,
      precipitationMm: Number.isFinite(rain) ? rain : 0,
      isDrySeason: isDry,
    });
    const cleanWind = Number.isFinite(wind) ? Math.max(0, Math.round(wind)) : null;
    const cleanRain = Number.isFinite(rain)
      ? Math.max(0, Math.round(rain * 10) / 10)
      : 0;
    const planting = evaluatePlantingSuitability({
      temperatureC: temp,
      humidityPct: hum,
      precipitationMm: cleanRain,
      windKmh: cleanWind,
    });

    const snapshot: RegionWeatherSnapshot = {
      regionId: region.id,
      regionNameVi,
      regionNameEn,
      temperatureC: Math.round(temp * 10) / 10,
      humidityPct: Math.max(0, Math.min(100, Math.round(hum))),
      precipitationMm: cleanRain,
      rainChancePct:
        rainChancePct !== null ? Math.max(0, Math.min(100, Math.round(rainChancePct))) : null,
      windKmh: cleanWind,
      fetchedAt: new Date().toISOString(),
      isCached: false,
      isSeasonalFallback: false,
      riskLevel: risk.riskLevel,
      noteVi: risk.noteVi,
      noteEn: risk.noteEn,
      plantingSuitabilityVi: planting.vi,
      plantingSuitabilityEn: planting.en,
      locationSource,
      sourceLabel: "Open-Meteo (CC BY 4.0)",
    };

    weatherRegionCache.set(cacheKey, {
      snapshot,
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    });
    res.json(snapshot);
  } catch (err) {
    console.warn(
      "[/api/weather] Falling back to seasonal estimate:",
      err instanceof Error ? err.message : "unknown"
    );
    const fallback = cached
      ? {
          ...cached.snapshot,
          regionNameVi,
          regionNameEn,
          locationSource,
          isCached: true,
        }
      : {
          ...buildSeasonalWeatherFallback(region),
          regionNameVi,
          regionNameEn,
          locationSource,
        };
    res.json(fallback);
  } finally {
    clearTimeout(timer);
  }
});

// Live Gemini + Google Search consult bridge (strictly server-side key + pre/post chemical safety guardrails).
const CONSULT_RATE_WINDOW_MS = 10 * 60 * 1000;
const rawConsultLimit = Number(process.env.CONSULT_RATE_LIMIT_PER_10_MIN);
const CONSULT_RATE_LIMIT_MAX =
  Number.isFinite(rawConsultLimit) && rawConsultLimit >= 10
    ? Math.floor(rawConsultLimit)
    : 150;
const rawDailyAiLimit = Number(process.env.GOOGLE_AI_DAILY_LIMIT);
const GOOGLE_AI_DAILY_LIMIT_MAX =
  Number.isFinite(rawDailyAiLimit) && rawDailyAiLimit >= 10
    ? Math.floor(rawDailyAiLimit)
    : 600;
const consultRequestBuckets = new Map<string, { count: number; resetAt: number }>();
let dailyAiUsage = { utcDay: "", count: 0 };

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function refreshDailyAiUsageDay(now: number): void {
  const today = getUtcDayKey(now);
  if (dailyAiUsage.utcDay !== today) {
    dailyAiUsage = { utcDay: today, count: 0 };
  }
}

function checkConsultRateLimit(
  req: express.Request,
  res: express.Response,
  lang: "vi" | "en"
): boolean {
  const now = Date.now();
  if (consultRequestBuckets.size > 2000) {
    for (const [k, v] of consultRequestBuckets.entries()) {
      if (v.resetAt <= now) consultRequestBuckets.delete(k);
    }
  }
  const ip = getClientIp(req);
  let entry = consultRequestBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + CONSULT_RATE_WINDOW_MS };
    consultRequestBuckets.set(ip, entry);
    return true;
  }
  if (entry.count >= CONSULT_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      errorCode: "rate_limited",
      fallbackToLocal: true,
      error:
        lang === "en"
          ? `Too many consult requests. Try again in ${retryAfterSec}s.`
          : `Bạn hỏi hơi nhanh một chút. Thử lại sau ${retryAfterSec} giây nhé.`,
    });
    return false;
  }
  entry.count += 1;
  return true;
}

function hasDailyGoogleAiQuota(): boolean {
  refreshDailyAiUsageDay(Date.now());
  return dailyAiUsage.count < GOOGLE_AI_DAILY_LIMIT_MAX;
}

function consumeDailyGoogleAiQuota(
  res: express.Response,
  lang: "vi" | "en"
): boolean {
  const now = Date.now();
  refreshDailyAiUsageDay(now);
  if (dailyAiUsage.count >= GOOGLE_AI_DAILY_LIMIT_MAX) {
    res.status(429).json({
      errorCode: "daily_quota_reached",
      fallbackToLocal: true,
      error:
        lang === "en"
          ? "Today's shared Google AI quota is reached. Switching to the offline 100M bank."
          : "Hạn mức Google AI dùng chung hôm nay đã đạt trần. Hệ thống tạm chuyển về kho 100 triệu tình huống trên máy.",
    });
    return false;
  }
  dailyAiUsage.count += 1;
  return true;
}

function sanitizeGeminiOutputSafety(
  rawText: string,
  lang: "vi" | "en"
): { safe: boolean; text: string } {
  const plain = rawText
    .replace(/<[^>]*>/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!plain) {
    return { safe: false, text: "" };
  }
  const norm = stripDiacritics(plain).replace(/\s+/g, " ");
  const hasExplicitDosage =
    /\b\d+(?:[.,]\d+)?\s*(?:ml|cc|gram|gr|g|kg|l|lit)\s*(?:\/|cho|moi|per)\s*\d*\s*(?:l|lit|binh|ha)\b/i.test(
      norm
    ) ||
    /\bpha\s+\d+\s*(?:ml|cc|gram|gr|g|nap|muong|goi)\b/i.test(norm) ||
    SAFETY_STOP_RULES.brandOrActivePatterns.some((re) => re.test(norm)) ||
    SAFETY_STOP_RULES.mixingPatterns.some((re) => re.test(norm));

  if (hasExplicitDosage) {
    return { safe: false, text: "" };
  }

  let polished = plain
    .replace(/\bbà con\b/g, "bạn")
    .replace(/\bBà con\b/g, "Bạn")
    .replace(/\bkhuyên dùng\b/gi, "khuyến nghị")
    .replace(/\bkhuyên nghị\b/gi, "khuyến nghị")
    .replace(/\bkhuyên nông\b/gi, "khuyến nông");

  if (lang === "vi") {
    polished = polished.replace(/\bnông dân\b/g, "nhà vườn");
  }
  return { safe: true, text: polished };
}

function extractWebCitationsFromSteps(
  steps: unknown,
  fallbackDetail = "Google Search"
): { citations: SourceCitation[]; sawSearch: boolean; sawUrlContext: boolean } {
  const citations: SourceCitation[] = [];
  const seenUrls = new Set<string>();
  let sawSearch = false;
  let sawUrlContext = false;

  const pushUrlCitation = (
    rawUrl: unknown,
    rawTitle: unknown,
    rawExcerpt: unknown,
    detail: string
  ) => {
    const safeUrl = sanitizeSafeExternalUrl(rawUrl);
    if (!safeUrl || seenUrls.has(safeUrl)) return;
    try {
      const parsed = new URL(safeUrl);
      if (isPrivateOrLocalHostname(parsed.hostname)) return;
      seenUrls.add(safeUrl);
      const host = parsed.hostname.replace(/^www\./, "") || "web";
      const titleRaw =
        typeof rawTitle === "string" && rawTitle.trim().length > 2
          ? sanitizePlainText(rawTitle, 100)
          : host;
      const excerpt =
        typeof rawExcerpt === "string" && rawExcerpt.trim().length > 0
          ? sanitizePlainText(rawExcerpt, 320)
          : undefined;
      citations.push({
        kind: "web",
        id: `web_${citations.length}`,
        title: titleRaw,
        org: host,
        detail,
        ...(excerpt ? { excerpt } : {}),
        url: safeUrl,
      });
    } catch {
      return;
    }
  };

  if (!Array.isArray(steps)) {
    return { citations, sawSearch, sawUrlContext };
  }

  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const s = step as {
      type?: unknown;
      name?: unknown;
      content?: unknown;
      result?: unknown;
    };
    const stepType = typeof s.type === "string" ? s.type : "";
    if (stepType.includes("google_search")) sawSearch = true;
    if (stepType.includes("url_context")) sawUrlContext = true;

    if (stepType === "url_context_result" && Array.isArray(s.result)) {
      sawUrlContext = true;
      for (const item of s.result) {
        if (!item || typeof item !== "object") continue;
        const r = item as { url?: unknown; retrieved_url?: unknown; title?: unknown };
        pushUrlCitation(r.retrieved_url ?? r.url, r.title, undefined, "Google URL Context");
        if (citations.length >= 6) return { citations, sawSearch, sawUrlContext };
      }
      continue;
    }

    if (stepType === "google_search_result" && Array.isArray(s.result)) {
      sawSearch = true;
      for (const item of s.result) {
        if (!item || typeof item !== "object") continue;
        const r = item as { url?: unknown; title?: unknown; snippet?: unknown };
        pushUrlCitation(r.url, r.title, r.snippet, "Google Search");
        if (citations.length >= 6) return { citations, sawSearch, sawUrlContext };
      }
      continue;
    }

    if (stepType !== "model_output" || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== "object") continue;
      const b = block as { type?: unknown; annotations?: unknown };
      if (b.type !== "text" || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== "object") continue;
        const a = ann as {
          type?: unknown;
          url?: unknown;
          cited_text?: unknown;
          title?: unknown;
        };
        if (a.type !== "url_citation") continue;
        pushUrlCitation(a.url, a.title, a.cited_text, fallbackDetail);
        if (citations.length >= 6) return { citations, sawSearch, sawUrlContext };
      }
    }
  }
  return { citations, sawSearch, sawUrlContext };
}

function formatBreadcrumbDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "") || "web";
    const segments = parsed.pathname
      .split("/")
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean)
      .slice(0, 2);
    if (segments.length === 0) return host;
    const joined = `${host} › ${segments.join(" › ")}`;
    return joined.length > 78 ? `${joined.slice(0, 75)}…` : joined;
  } catch {
    return "web";
  }
}

function citationsToWebResults(
  citations: readonly SourceCitation[],
  fallbackProvider: "google_search" | "wikipedia" | "web_search"
): WebSearchResultItem[] {
  const raw = citations
    .filter((c) => c.kind === "web" && Boolean(c.url))
    .map((c, idx) => ({
      id: `web_res_${idx}_${c.id}`,
      title: c.title,
      url: c.url as string,
      displayDomain: formatBreadcrumbDomain(c.url as string),
      snippet: c.excerpt ?? "",
      provider:
        c.detail === "Wikipedia"
          ? ("wikipedia" as const)
          : c.detail.includes("Google")
            ? ("google_search" as const)
            : fallbackProvider,
    }));
  return sanitizeWebResults(raw);
}

function stripWikiSearchHtml(html: string): string {
  return sanitizePlainText(
    html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
    260
  );
}

async function fetchWikipediaSearchBundle(
  host: "vi.wikipedia.org" | "en.wikipedia.org",
  searchTerm: string,
  lang: "vi" | "en"
): Promise<{
  title: string;
  extract: string;
  url: string;
  results: WebSearchResultItem[];
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const searchUrl = new URL(`https://${host}/w/api.php`);
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("list", "search");
    searchUrl.searchParams.set("srsearch", searchTerm);
    searchUrl.searchParams.set("srlimit", "5");
    searchUrl.searchParams.set("utf8", "1");
    searchUrl.searchParams.set("format", "json");

    const searchRes = await fetch(searchUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "NhanXanhBotanicalRef/0.4 (educational)",
      },
    });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as {
      query?: {
        search?: Array<{ pageid?: number; title?: string; snippet?: string }>;
      };
    };
    const hits = searchJson.query?.search ?? [];
    const firstHit = hits[0];
    if (!firstHit?.pageid) return null;

    const extractUrl = new URL(`https://${host}/w/api.php`);
    extractUrl.searchParams.set("action", "query");
    extractUrl.searchParams.set("prop", "extracts|info");
    extractUrl.searchParams.set("exintro", "1");
    extractUrl.searchParams.set("explaintext", "1");
    extractUrl.searchParams.set("exsentences", "3");
    extractUrl.searchParams.set("inprop", "url");
    extractUrl.searchParams.set("redirects", "1");
    extractUrl.searchParams.set("pageids", String(firstHit.pageid));
    extractUrl.searchParams.set("format", "json");

    const extractRes = await fetch(extractUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "NhanXanhBotanicalRef/0.4 (educational)",
      },
    });
    if (!extractRes.ok) return null;
    const extractJson = (await extractRes.json()) as {
      query?: {
        pages?: Record<
          string,
          { title?: string; extract?: string; fullurl?: string }
        >;
      };
    };
    const page = extractJson.query?.pages?.[String(firstHit.pageid)];
    const rawExtract = sanitizePlainText(page?.extract ?? "", 520);
    const title = sanitizePlainText(page?.title ?? firstHit.title ?? "", 100);
    const safeUrl = sanitizeSafeExternalUrl(
      page?.fullurl ??
        `https://${host}/wiki/${encodeURIComponent(
          (page?.title ?? firstHit.title ?? "").replace(/\s+/g, "_")
        )}`
    );
    if (!rawExtract || rawExtract.length < 24 || !safeUrl) return null;

    const safetyChecked = sanitizeGeminiOutputSafety(rawExtract, lang);
    if (!safetyChecked.safe) return null;

    const mappedResults: WebSearchResultItem[] = sanitizeWebResults(
      hits
        .map((h, idx) => {
          const hitTitle = sanitizePlainText(h.title ?? "", 120);
          if (!hitTitle) return null;
          const hitUrl =
            idx === 0
              ? safeUrl
              : `https://${host}/wiki/${encodeURIComponent(hitTitle.replace(/\s+/g, "_"))}`;
          const hitSnippet =
            idx === 0
              ? safetyChecked.text
              : stripWikiSearchHtml(h.snippet ?? "");
          return {
            id: `wiki_${host}_${idx}`,
            title: `${hitTitle} · Wikipedia`,
            url: hitUrl,
            displayDomain: formatBreadcrumbDomain(hitUrl),
            snippet: hitSnippet,
            provider: "wikipedia" as const,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
    );

    return {
      title: title || searchTerm,
      extract: safetyChecked.text,
      url: safeUrl,
      results: mappedResults,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDuckDuckGoInstantResults(
  query: string,
  lang: "vi" | "en"
): Promise<{
  abstractText: string;
  results: WebSearchResultItem[];
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const ddgUrl = new URL("https://api.duckduckgo.com/");
    ddgUrl.searchParams.set("q", query);
    ddgUrl.searchParams.set("format", "json");
    ddgUrl.searchParams.set("no_html", "1");
    ddgUrl.searchParams.set("skip_disambig", "1");
    const res = await fetch(ddgUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "NhanXanhWebSearch/0.4 (educational)",
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
      RelatedTopics?: Array<{
        FirstURL?: string;
        Text?: string;
        Topics?: Array<{ FirstURL?: string; Text?: string }>;
      }>;
    };

    const collected: Array<{
      id: string;
      title: string;
      url: string;
      displayDomain: string;
      snippet: string;
      provider: "web_search";
    }> = [];

    const absText = sanitizePlainText(json.AbstractText ?? "", 420);
    const absUrl = sanitizeSafeExternalUrl(json.AbstractURL);
    if (absUrl) {
      collected.push({
        id: "ddg_abstract",
        title: sanitizePlainText(json.Heading || json.AbstractSource || absUrl, 120),
        url: absUrl,
        displayDomain: formatBreadcrumbDomain(absUrl),
        snippet: absText,
        provider: "web_search",
      });
    }

    for (const entry of json.RelatedTopics ?? []) {
      const subItems = Array.isArray(entry.Topics) ? entry.Topics : [entry];
      for (const item of subItems) {
        const u = sanitizeSafeExternalUrl(item.FirstURL);
        const txt = sanitizePlainText(item.Text ?? "", 260);
        if (!u || !txt) continue;
        const dashIdx = txt.indexOf(" - ");
        const derivedTitle = dashIdx > 3 ? txt.slice(0, dashIdx) : txt.slice(0, 72);
        collected.push({
          id: `ddg_rel_${collected.length}`,
          title: derivedTitle,
          url: u,
          displayDomain: formatBreadcrumbDomain(u),
          snippet: txt,
          provider: "web_search",
        });
        if (collected.length >= 5) break;
      }
      if (collected.length >= 5) break;
    }

    const safeCheck = absText ? sanitizeGeminiOutputSafety(absText, lang) : { safe: true, text: "" };
    if (!safeCheck.safe) return null;
    const sanitized = sanitizeWebResults(collected);
    if (sanitized.length === 0 && !safeCheck.text) return null;
    return {
      abstractText: safeCheck.text,
      results: sanitized,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupWikipediaPlantSummary(
  query: string,
  lang: "vi" | "en",
  classification: PlantTopicClassification,
  allowGeneralLongan = false,
  allowGeneralTopics = false
): Promise<{
  answer: string;
  citations: SourceCitation[];
  webResults: WebSearchResultItem[];
  plantLabel: string;
} | null> {
  const baseTerms = buildExternalPlantSearchTerms(query, lang, classification);
  const cleanedFallbackTerm = query
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  const terms =
    baseTerms.length > 0
      ? baseTerms
      : (allowGeneralLongan || allowGeneralTopics) && cleanedFallbackTerm.length >= 2
        ? [cleanedFallbackTerm]
        : [];
  if (terms.length === 0) return null;

  const primaryHost: "vi.wikipedia.org" | "en.wikipedia.org" =
    lang === "en" ? "en.wikipedia.org" : "vi.wikipedia.org";
  const secondaryHost: "vi.wikipedia.org" | "en.wikipedia.org" =
    lang === "en" ? "vi.wikipedia.org" : "en.wikipedia.org";

  let wikiHit: {
    title: string;
    extract: string;
    url: string;
    results: WebSearchResultItem[];
  } | null = null;
  for (const term of terms) {
    wikiHit = await fetchWikipediaSearchBundle(primaryHost, term, lang);
    if (wikiHit) break;
  }
  if (!wikiHit) {
    const altBase = buildExternalPlantSearchTerms(
      query,
      lang === "en" ? "vi" : "en",
      classification
    );
    const altTerms =
      altBase.length > 0
        ? altBase
        : (allowGeneralLongan || allowGeneralTopics) && cleanedFallbackTerm.length >= 2
          ? [cleanedFallbackTerm]
          : [];
    for (const term of altTerms) {
      wikiHit = await fetchWikipediaSearchBundle(secondaryHost, term, lang);
      if (wikiHit) break;
    }
  }

  const ddgHit =
    allowGeneralTopics && cleanedFallbackTerm.length >= 2
      ? await fetchDuckDuckGoInstantResults(cleanedFallbackTerm, lang)
      : null;

  if (!wikiHit && !ddgHit) return null;

  const mergedResults = sanitizeWebResults([
    ...(ddgHit?.results ?? []),
    ...(wikiHit?.results ?? []),
  ]);

  const isExternalPlant = classification.kind === "external_plant";
  const summaryExtract = wikiHit?.extract || ddgHit?.abstractText || "";
  const summaryTitle = wikiHit?.title || cleanedFallbackTerm;
  const plantLabel = isExternalPlant
    ? (lang === "en"
        ? classification.matchedPlantLabelEn
        : classification.matchedPlantLabelVi) ?? summaryTitle
    : summaryTitle;

  let answer: string;
  if (isExternalPlant && summaryExtract) {
    answer =
      lang === "en"
        ? `${plantLabel} is outside Nhãn Xanh's built-in longan database, so here is a web summary (${summaryTitle}): ${summaryExtract} For complex pests or disease care, consult local agricultural extension staff.`
        : `Nội dung về ${plantLabel.toLowerCase()} nằm ngoài dữ liệu cây nhãn có sẵn, nên tôi tổng hợp nhanh từ nguồn web (${summaryTitle}): ${summaryExtract} Nếu cây có dấu hiệu sâu bệnh phức tạp, bạn nên hỏi thêm cán bộ khuyến nông địa phương.`;
  } else if (summaryExtract) {
    answer =
      lang === "en"
        ? `Web summary for "${summaryTitle}": ${summaryExtract}`
        : `Tổng quan tìm kiếm về "${summaryTitle}": ${summaryExtract}`;
  } else {
    answer =
      lang === "en"
        ? `Found ${mergedResults.length} related web results below for "${cleanedFallbackTerm}".`
        : `Đã tìm thấy ${mergedResults.length} kết quả web liên quan bên dưới cho "${cleanedFallbackTerm}".`;
  }

  const citations = sanitizeCitations(
    mergedResults.map((r, idx) => ({
      kind: "web",
      id: `ext_web_${idx}`,
      title: r.title,
      org: r.displayDomain,
      detail: r.provider === "wikipedia" ? "Wikipedia" : "Web Search",
      excerpt: r.snippet.slice(0, 220),
      url: r.url,
    }))
  );

  return { answer, citations, webResults: mergedResults, plantLabel };
}

// Explicit manual activation handshake for the Google AI connection bridge.
app.post("/api/bridge/connect", async (req, res) => {
  const body = getPlainBody(req.body);
  const lang: "vi" | "en" = body.language === "en" ? "en" : "vi";
  if (!checkConsultRateLimit(req, res, lang)) return;

  const apiKey = getServerGeminiKey();
  const ai = getServerGeminiClient();
  const checkedAt = new Date().toISOString();

  if (!ai || !apiKey) {
    res.status(503).json({
      ok: false,
      status: "failed",
      checkedAt,
      reasonCode: "gemini_key_missing",
      capabilities: { gemini: false, googleSearch: false, urlContext: false },
      message:
        lang === "en"
          ? "Google AI is not configured on the server. Using the local 100M bank."
          : "Máy chủ chưa cấu hình Google AI. Bạn vẫn dùng trọn vẹn kho 100 triệu tình huống trên máy nhé.",
    });
    return;
  }

  if (!consumeDailyGoogleAiQuota(res, lang)) return;

  try {
    const ping = await ai.interactions.create(
      {
        model: "gemini-3.5-flash-lite",
        input: "Reply OK",
        store: false,
      },
      { maxRetries: 0, timeout: 8000 }
    );
    const hasOutput =
      typeof ping?.output_text === "string" && ping.output_text.trim().length > 0;
    if (!hasOutput) {
      throw new Error("EMPTY_HANDSHAKE");
    }

    const googleSearch = isGoogleToolAvailableForKey(apiKey, "google_search");
    const urlContext = isGoogleToolAvailableForKey(apiKey, "url_context");
    res.json({
      ok: true,
      status: "active",
      checkedAt,
      model: "gemini-3.5-flash-lite",
      capabilities: { gemini: true, googleSearch, urlContext },
      message:
        lang === "en"
          ? googleSearch && urlContext
            ? "Google AI bridge is active with Google Search and URL context."
            : urlContext
              ? "Google AI bridge is active with URL context (Search temporarily cooling down)."
              : "Google AI bridge is active."
          : googleSearch && urlContext
            ? "Đã kết nối cầu nối Google AI cùng Google Search và đọc nội dung liên kết."
            : urlContext
              ? "Đã kết nối cầu nối Google AI cùng đọc nội dung liên kết (Search đang tạm nghỉ hạn mức)."
              : "Đã kết nối cầu nối Google AI.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    const status =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 0;
    const isQuota =
      status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
    res.status(isQuota ? 429 : 502).json({
      ok: false,
      status: "failed",
      checkedAt,
      reasonCode: isQuota ? "quota_exceeded" : "unreachable",
      capabilities: { gemini: false, googleSearch: false, urlContext: false },
      message:
        lang === "en"
          ? isQuota
            ? "Google AI quota is temporarily reached. Staying on the local 100M bank."
            : "Could not activate the Google AI bridge right now. Staying on the local 100M bank."
          : isQuota
            ? "Google AI tạm chạm hạn mức lúc này, tôi giữ kết nối ở kho 100 triệu tình huống trên máy nhé."
            : "Chưa kích hoạt được cầu nối Google AI lúc này, bạn tạm dùng kho 100 triệu tình huống trên máy nhé.",
    });
  }
});

app.post("/api/bridge/consult", async (req, res) => {
  const body = getPlainBody(req.body);
  const lang: "vi" | "en" = body.language === "en" ? "en" : "vi";
  if (!checkConsultRateLimit(req, res, lang)) return;

  const query = sanitizePlainText(body.query, 600);
  if (query.length < 2) {
    res.status(400).json({
      errorCode: "invalid_query",
      error:
        lang === "en"
          ? "Please enter a clearer question."
          : "Bạn nhập câu hỏi rõ hơn một chút giúp tôi nhé.",
    });
    return;
  }

  const selectedDocIds = validateReferenceDocIds(body.selectedDocIds);
  const relevantDocs = selectRelevantReferenceDocs(
    selectedDocIds.length > 0 ? selectedDocIds : CORE_KNOWLEDGE_ENTRIES.map((d) => d.id),
    query,
    2
  );
  const weatherSummary = validateWeatherSummaryInput(body.weather);

  // 1. Pre-screen chemical dosage & unsafe queries BEFORE calling Gemini.
  const preGuard = checkSafetyGuardrail(query, lang);
  if (preGuard.triggered) {
    const safeCitations = sanitizeCitations(
      buildCitationsFromSelection({
        docs: relevantDocs,
        weather: weatherSummary,
        lang,
      })
    );
    res.json({
      ok: true,
      blockedBySafety: true,
      usedGoogleSearch: false,
      answer: lang === "en" ? preGuard.replyEn : preGuard.replyVi,
      citations: safeCitations,
    });
    return;
  }

  const ai = getServerGeminiClient();
  if (!ai) {
    res.status(503).json({
      ok: false,
      errorCode: "gemini_key_missing",
      fallbackToLocal: true,
      error:
        lang === "en"
          ? "Server Gemini key is not configured. Using offline local AI."
          : "Máy chủ chưa bật cầu nối Gemini, đang dùng AI cục bộ.",
    });
    return;
  }

  const rawHistory = Array.isArray(body.chatHistory) ? body.chatHistory : [];
  const historyTurns: ContextTurnInput[] = [];
  const historyLines: string[] = [];
  for (const item of rawHistory.slice(-10)) {
    const rec = getPlainBody(item);
    const turnRole: "user" | "assistant" =
      rec.role === "assistant" ? "assistant" : "user";
    const txt = sanitizePlainText(rec.text, 320);
    if (!txt) continue;
    historyTurns.push({ role: turnRole, text: txt });
    historyLines.push(
      `${turnRole === "assistant" ? "Nhãn Xanh" : "Người dùng"}: ${txt}`
    );
  }

  const weatherObj = getPlainBody(body.weather);
  const weatherDisplayName =
    sanitizePlainText(
      lang === "en" ? weatherObj.regionNameEn : weatherObj.regionNameVi,
      80
    ) || weatherSummary?.regionName || "";
  const plantingNote = sanitizePlainText(
    lang === "en"
      ? weatherObj.plantingSuitabilityEn
      : weatherObj.plantingSuitabilityVi,
    240
  );
  const locationSource =
    typeof weatherObj.locationSource === "string"
      ? weatherObj.locationSource
      : "manual";
  const weatherRegionObj = weatherSummary
    ? getRegionById(weatherSummary.regionId)
    : null;
  const bridgeWeatherSnapshot: RegionWeatherSnapshot | null =
    weatherSummary && weatherRegionObj
      ? {
          regionId: weatherSummary.regionId,
          regionNameVi: weatherRegionObj.nameVi,
          regionNameEn: weatherRegionObj.nameEn,
          temperatureC: weatherSummary.temperatureC,
          humidityPct: weatherSummary.humidityPct,
          precipitationMm: weatherSummary.precipitationMm,
          rainChancePct: null,
          windKmh: Number.isFinite(Number(weatherObj.windKmh))
            ? Number(weatherObj.windKmh)
            : null,
          fetchedAt: weatherSummary.fetchedAt,
          isCached: true,
          isSeasonalFallback: weatherSummary.isSeasonalFallback,
          riskLevel: weatherSummary.riskLevel,
          noteVi: "",
          noteEn: "",
          sourceLabel: "Open-Meteo",
        }
      : null;

  const scanObj = getPlainBody(body.lastScan);
  const rawScanLabel = sanitizePlainText(scanObj.label, 32);
  const scanObservations = Array.isArray(scanObj.observations)
    ? scanObj.observations
        .map((x) => sanitizePlainText(x, 140))
        .filter(Boolean)
        .slice(0, 3)
    : [];
  const followUpTitle = sanitizePlainText(scanObj.followUpActionTitle, 80);
  const followUpSummaryText = sanitizePlainText(scanObj.followUpActionSummary, 160);
  const scanConfidence = Number.isFinite(Number(scanObj.confidence))
    ? Math.max(0, Math.min(1, Number(scanObj.confidence)))
    : 0;
  const scanStatusRaw = sanitizePlainText(scanObj.status, 24);
  const scanStatus =
    scanStatusRaw === "ok" ||
    scanStatusRaw === "uncertain" ||
    scanStatusRaw === "not_leaf"
      ? scanStatusRaw
      : "uncertain";

  const bridgeScanSnapshot: ScanResult | null =
    rawScanLabel.length > 0
      ? {
          id: "bridge_scan",
          createdAt: new Date().toISOString(),
          imageThumb: "",
          fileName: "photo.jpg",
          label: isActiveClassKey(rawScanLabel) ? rawScanLabel : "choi_rong",
          name:
            sanitizePlainText(scanObj.name, 64) ||
            (rawScanLabel === "choi_rong"
              ? "Nghi bệnh chổi rồng"
              : rawScanLabel === "healthy"
                ? "Lá khỏe mạnh"
                : "Không phải lá nhãn"),
          confidence: scanConfidence,
          status: scanStatus,
          message: "",
          observations: scanObservations,
          top3: [],
          source: "mobilenet_tfjs",
          ...(followUpTitle || followUpSummaryText
            ? {
                followUpSummary: {
                  topLabel: isActiveClassKey(rawScanLabel)
                    ? rawScanLabel
                    : "choi_rong",
                  topProbability: scanConfidence,
                  posterior: {
                    choi_rong: rawScanLabel === "choi_rong" ? scanConfidence : 0,
                    healthy: rawScanLabel === "healthy" ? scanConfidence : 0,
                    khong_phai_la_nhan:
                      rawScanLabel === "khong_phai_la_nhan" ? scanConfidence : 0,
                  },
                  answeredCount: 1,
                  action: "conclude",
                  actionTitle: followUpTitle,
                  actionSummary: followUpSummaryText,
                },
              }
            : {}),
        }
      : null;

  const convCtx = analyzeConversationContext({
    query,
    chatHistory: historyTurns,
    weather: bridgeWeatherSnapshot,
    lastScan: bridgeScanSnapshot,
  });
  const yesNoHint = evaluateContextualYesNo({
    query,
    context: convCtx,
    weather: bridgeWeatherSnapshot,
    lastScan: bridgeScanSnapshot,
  });

  const scanNoteParts: string[] = [];
  if (bridgeScanSnapshot) {
    scanNoteParts.push(
      `${bridgeScanSnapshot.name} (${bridgeScanSnapshot.label}, ~${Math.round(
        bridgeScanSnapshot.confidence * 100
      )}%, status=${bridgeScanSnapshot.status})`
    );
    if (scanObservations.length > 0) {
      scanNoteParts.push(`Quan sát: ${scanObservations.join("; ")}`);
    }
    if (followUpTitle || followUpSummaryText) {
      scanNoteParts.push(
        `4 câu hỏi nhanh: ${[followUpTitle, followUpSummaryText]
          .filter(Boolean)
          .join(" — ")}`
      );
    }
  }
  const scanNote = scanNoteParts.join(" | ");

  const contextBlocks: string[] = [];
  const resolvedContextLines: string[] = [];
  if (convCtx.activeVarietyLabelVi) {
    resolvedContextLines.push(`Giống đang nhắc tới: ${convCtx.activeVarietyLabelVi}`);
  }
  if (convCtx.activeSymptomLabelVi) {
    resolvedContextLines.push(`Triệu chứng/vấn đề: ${convCtx.activeSymptomLabelVi}`);
  }
  if (convCtx.activePartLabelVi) {
    resolvedContextLines.push(`Bộ phận cây: ${convCtx.activePartLabelVi}`);
  }
  if (convCtx.activeSeasonLabelVi) {
    resolvedContextLines.push(`Giai đoạn/mùa: ${convCtx.activeSeasonLabelVi}`);
  }
  if (convCtx.isFollowUp) {
    resolvedContextLines.push(
      "Câu hỏi nối tiếp từ lượt trước — hãy giải đại từ ('nó', 'giống đó', 'cây này', 'ảnh đó') theo đúng ngữ cảnh đang mở."
    );
  }
  if (convCtx.isYesNoQuestion) {
    resolvedContextLines.push(
      lang === "en"
        ? "Binary Yes/No question — MUST start the very first words with 'Yes.', 'No.', or 'Not certain yet.'."
        : "Câu hỏi dạng Có/Không — BẮT BUỘC mở đầu ngay chữ đầu tiên bằng 'Có.', 'Không.' hoặc 'Chưa chắc chắn.' rồi mới giải thích ngắn gọn."
    );
  }
  if (resolvedContextLines.length > 0) {
    contextBlocks.push(
      `[Ngữ cảnh đã nhận diện]:\n- ${resolvedContextLines.join("\n- ")}`
    );
  }
  if (yesNoHint) {
    contextBlocks.push(
      `[Định hướng Có/Không theo quy chuẩn an toàn Nhãn Xanh]: ${
        lang === "en" ? yesNoHint.answerEn : yesNoHint.answerVi
      }`
    );
  }
  const serverTruthCheck = evaluateTrueFalseClaim({
    query,
    language: lang,
    weather: bridgeWeatherSnapshot,
    lastScan: bridgeScanSnapshot,
  });
  if (serverTruthCheck.hasClaimOrCheck && serverTruthCheck.explanationVi) {
    contextBlocks.push(
      `[Kiểm chứng Đúng/Sai của Agent (${lang === "en" ? serverTruthCheck.labelEn : serverTruthCheck.labelVi})]: ${
        lang === "en"
          ? serverTruthCheck.explanationEn
          : serverTruthCheck.explanationVi
      }`
    );
  }
  if (weatherSummary) {
    contextBlocks.push(
      `[Thời tiết hiện tại (${locationSource}) tại ${weatherDisplayName || weatherSummary.regionName}]: ${weatherSummary.temperatureC}°C, độ ẩm ${weatherSummary.humidityPct}%, lượng mưa ${weatherSummary.precipitationMm} mm, mức lưu ý nhện/bệnh: ${weatherSummary.riskLevel}.${plantingNote ? ` Đánh giá trồng mới: ${plantingNote}` : ""}`
    );
  }
  if (scanNote) {
    contextBlocks.push(`[Kết quả ảnh lá nhãn gần nhất]: ${scanNote}`);
  }
  if (relevantDocs.length > 0) {
    contextBlocks.push(
      `[Tài liệu nội bộ liên quan]: ${relevantDocs
        .map((d) => `${d.titleVi}: ${d.summaryVi}`)
        .join(" | ")}`
    );
  }
  if (historyLines.length > 0) {
    contextBlocks.push(`[Lịch sử trò chuyện gần đây]:\n${historyLines.join("\n")}`);
  }

  const plantTopic = classifyPlantTopic(
    query,
    historyTurns.map((t) => t.text)
  );
  const isExternalPlant = plantTopic.kind === "external_plant";
  const externalLabelForLang = isExternalPlant
    ? (lang === "en"
        ? plantTopic.matchedPlantLabelEn
        : plantTopic.matchedPlantLabelVi) ??
      (lang === "en" ? "other plants/crops" : "cây trồng ngoài cây nhãn")
    : "";

  const userUrls = extractSafeUserUrls(query, 20);
  const systemInstruction =
    lang === "en"
      ? [
          "You are Nhãn Xanh (v0.4.2), a warm, approachable orchard companion specializing in longan cultivation (Dimocarpus longan), cultivar traits (T1, Idor/Edor, Xuong com vang, Huong chi, Tieu da bo, Duong phen), planting weather, and preliminary witches' broom screening.",
          "CONVERSATIONAL TONE: Write naturally like a knowledgeable friend talking to a grower—smooth connected sentences in 1–2 short paragraphs, no stiff numbered templates ('1) Analysis', '2) Actions'), no robotic bracketed tags.",
          "CONTEXT RESOLUTION: Carry forward active context across turns. Resolve pronouns ('that variety', 'it', 'this leaf', 'that photo', 'today') using [Ngữ cảnh đã nhận diện], [Lịch sử trò chuyện gần đây], [Kết quả ảnh lá nhãn gần nhất], and [Thời tiết hiện tại]. Never ask the user to repeat details already shared.",
          "YES/NO CLARITY: For Yes/No questions, open naturally with a crisp verdict woven right into the first sentence ('Yes, ...', 'No, ...', or 'I cannot tell for sure yet, ...'), then share concise reasoning and practical next steps.",
          isExternalPlant
            ? `EXTERNAL PLANT REFERENCE: The user is asking about ${externalLabelForLang}, which is outside Nhãn Xanh's built-in longan database. Actively use Google Search (and URL Context if links are provided) to look up reliable external botanical or horticultural sources, briefly note that this is external reference info beyond built-in longan data, and give a concise, practical answer.`
            : "GOOGLE RESOURCES: Always prioritize Nhãn Xanh's built-in longan orchard & disease expertise when relevant, AND freely use Google Search (and URL Context for shared links) to answer broader agricultural or general web queries cleanly when asked.",
          "When weather context is provided, speak directly about temperature, humidity, rainfall, and whether today feels good for planting or pruning.",
          "STRICT SAFETY RULES: Never prescribe chemical pesticide dosages (ml/L, g/L, mix ratios), never recommend pesticide brands or active ingredients, and never instruct tank mixing. Follow [Định hướng Có/Không theo quy chuẩn an toàn Nhãn Xanh] when provided, and encourage consulting local agricultural extension staff for serious issues.",
          "STRICT LENGTH & TONE: Keep replies extremely concise, direct, and brief (about 2–4 sentences max). NEVER include introductory greetings or filler intros.",
        ].join(" ")
      : [
          "Bạn là Nhãn Xanh (v0.4.2), trợ lý chuyên về cây nhãn, sàng lọc bệnh cây nhãn và có khả năng tìm kiếm Google trực tiếp khi có mạng.",
          "GIỌNG ĐIỆU CỰC KỲ NGẮN GỌN: Trả lời thẳng vào vấn đề, súc tích trong 2–4 câu ngắn. TUYỆT ĐỐI KHÔNG chào hỏi rườm rà hay liệt kê tính năng.",
          "Luôn xưng 'tôi' và gọi người dùng là 'bạn' (KHÔNG dùng 'bà con' hay 'nông dân'). Chính tả chuẩn là 'khuyến nghị' và 'khuyến nông'.",
          "HIỂU NGỮ CẢNH LIÊN TỤC: Nối tiếp tự nhiên ngữ cảnh từ các lượt trước mà không hỏi lại điều đã kể.",
          "TRẢ LỜI RÕ CÓ / KHÔNG: Với câu hỏi Có/Không, hãy mở đầu ngay với Có hoặc Không rồi giải thích cực kỳ gọn.",
          isExternalPlant
            ? `THAM KHẢO CÂY NGOÀI LỀ: Người dùng đang hỏi về ${externalLabelForLang} — nằm ngoài dữ liệu cây nhãn có sẵn. Hãy chủ động dùng Google Search (và URL Context nếu có liên kết) để tra cứu nguồn bên ngoài đáng tin cậy, nói ngắn gọn rằng đây là thông tin tham khảo từ nguồn ngoài, rồi trả lời súc tích.`
            : "TÀI NGUYÊN GOOGLE & CHỦ ĐỀ MỞ: Luôn ưu tiên kiến thức cây nhãn của Nhãn Xanh khi câu hỏi liên quan đến nhãn/vườn, đồng thời chủ động dùng Google Search để trả lời rõ ràng các câu hỏi tra cứu tổng quát ngoài mạng khi người dùng cần tìm.",
          "QUY TẮC AN TOÀN TUYỆT ĐỐI: Không bao giờ kê liều thuốc bảo vệ thực vật, không gợi ý tên thuốc hoặc hoạt chất hóa học, và luôn nhắc bạn liên hệ cán bộ khuyến nông địa phương nếu nghi bệnh nặng.",
          "Giữ câu trả lời gọn gàng khoảng 2–4 câu (không dùng HTML).",
        ].join(" ");

  const urlNote =
    userUrls.length > 0
      ? `\n\n[Liên kết người dùng đính kèm để đọc qua URL Context]: ${userUrls.join(", ")}`
      : "";
  const inputPrompt = [
    ...contextBlocks,
    `[Câu hỏi hiện tại của người dùng (${lang.toUpperCase()})]: ${query}${urlNote}`,
  ].join("\n\n");

  if (!consumeDailyGoogleAiQuota(res, lang)) return;

  try {
    const apiKey = getServerGeminiKey();
    const canTrySearch = isGoogleToolAvailableForKey(apiKey, "google_search");
    const canTryUrlContext =
      userUrls.length > 0 && isGoogleToolAvailableForKey(apiKey, "url_context");

    let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null =
      null;
    let lastErr: unknown = null;
    let attemptedSearch = false;
    let attemptedUrlContext = false;

    const attempts: Array<{
      model: string;
      tools: GoogleToolKind[];
      thinkingLevel?: "minimal";
      maxRetries: number;
      timeout: number;
    }> = [];

    if (canTrySearch && canTryUrlContext) {
      attempts.push({
        model: "gemini-3.5-flash-lite",
        tools: ["google_search", "url_context"],
        maxRetries: 0,
        timeout: 12000,
      });
    }
    if (canTryUrlContext) {
      attempts.push({
        model: "gemini-3.5-flash-lite",
        tools: ["url_context"],
        maxRetries: 0,
        timeout: 12000,
      });
    }
    if (canTrySearch) {
      attempts.push({
        model: "gemini-3.5-flash-lite",
        tools: ["google_search"],
        maxRetries: 0,
        timeout: 9000,
      });
    }
    attempts.push({
      model: "gemini-3.5-flash-lite",
      tools: [],
      maxRetries: 1,
      timeout: 9000,
    });
    attempts.push({
      model: "gemini-helium",
      tools: [],
      thinkingLevel: "minimal",
      maxRetries: 0,
      timeout: 12000,
    });

    for (const attempt of attempts) {
      try {
        interaction = await ai.interactions.create(
          {
            model: attempt.model,
            system_instruction: systemInstruction,
            input: inputPrompt,
            ...(attempt.tools.length > 0
              ? { tools: attempt.tools.map((type) => ({ type })) }
              : {}),
            ...(attempt.thinkingLevel
              ? { generation_config: { thinking_level: attempt.thinkingLevel } }
              : {}),
            store: false,
          },
          {
            maxRetries: attempt.maxRetries,
            timeout: attempt.timeout,
          }
        );
        if (interaction) {
          attemptedSearch = attempt.tools.includes("google_search");
          attemptedUrlContext = attempt.tools.includes("url_context");
          break;
        }
      } catch (attemptErr) {
        lastErr = attemptErr;
        const msg = attemptErr instanceof Error ? attemptErr.message : "";
        const errName = attemptErr instanceof Error ? attemptErr.name : "";
        const status =
          attemptErr && typeof attemptErr === "object" && "status" in attemptErr
            ? Number((attemptErr as { status?: unknown }).status)
            : 0;
        const isQuotaOrToolError =
          status === 429 ||
          msg.includes("429") ||
          msg.includes("RESOURCE_EXHAUSTED");
        const isTimeoutOrTransient =
          status === 408 ||
          status >= 500 ||
          errName.includes("Timeout") ||
          /timed?\s*out|aborted|fetch failed|ECONNRESET/i.test(msg);

        if (attempt.tools.length > 0) {
          if (isQuotaOrToolError || status === 400 || status === 403) {
            if (attempt.tools.includes("google_search")) {
              markGoogleToolQuotaCooldown(apiKey, "google_search");
            }
            if (
              attempt.tools.includes("url_context") &&
              attempt.tools.length === 1
            ) {
              markGoogleToolQuotaCooldown(apiKey, "url_context");
            }
          }
          continue;
        }
        if (isQuotaOrToolError || isTimeoutOrTransient) {
          continue;
        }
        throw attemptErr;
      }
    }

    if (!interaction) {
      throw lastErr || new Error("GEMINI_ALL_ATTEMPTS_FAILED");
    }

    const rawAnswer =
      typeof interaction.output_text === "string" ? interaction.output_text : "";
    const checked = sanitizeGeminiOutputSafety(rawAnswer, lang);

    if (!checked.safe) {
      const safeCitations = sanitizeCitations(
        buildCitationsFromSelection({
          docs: relevantDocs,
          weather: weatherSummary,
          lang,
        })
      );
      res.json({
        ok: true,
        blockedBySafety: true,
        usedGoogleSearch: false,
        usedUrlContext: false,
        toolStatus: {
          googleSearch: isGoogleToolAvailableForKey(apiKey, "google_search"),
          urlContext: isGoogleToolAvailableForKey(apiKey, "url_context"),
        },
        answer:
          lang === "en"
            ? "I do not provide chemical pesticide names or dosages for safety reasons. Please consult a local agricultural extension officer."
            : "Tôi không cung cấp tên thuốc hay liều lượng hóa chất nhằm đảm bảo an toàn. Bạn hãy liên hệ cán bộ khuyến nông địa phương để được tư vấn.",
        citations: safeCitations,
      });
      return;
    }

    const extracted = extractWebCitationsFromSteps(
      interaction.steps,
      attemptedUrlContext && !attemptedSearch ? "Google URL Context" : "Google Search"
    );
    const webCitations = extracted.citations;
    const localCitations = isExternalPlant
      ? []
      : buildCitationsFromSelection({
          docs: relevantDocs.slice(0, 1),
          weather: weatherSummary,
          lang,
        });
    const mergedCitations = sanitizeCitations([...webCitations, ...localCitations]);
    const webResults = citationsToWebResults(webCitations, "google_search");

    res.json({
      ok: true,
      blockedBySafety: false,
      usedGoogleSearch:
        extracted.sawSearch ||
        (attemptedSearch && webCitations.some((c) => c.detail === "Google Search")),
      usedUrlContext:
        extracted.sawUrlContext ||
        (attemptedUrlContext &&
          webCitations.some((c) => c.detail === "Google URL Context")),
      usedExternalPlantLookup: isExternalPlant,
      ...(isExternalPlant && externalLabelForLang
        ? { plantLabel: externalLabelForLang }
        : {}),
      toolStatus: {
        googleSearch: isGoogleToolAvailableForKey(apiKey, "google_search"),
        urlContext: isGoogleToolAvailableForKey(apiKey, "url_context"),
      },
      isYesNo: convCtx.isYesNoQuestion,
      resolvedContextNote:
        convCtx.isFollowUp || convCtx.carriedFactors >= 1
          ? lang === "en"
            ? convCtx.resolvedNoteEn
            : convCtx.resolvedNoteVi
          : "",
      answer: checked.text,
      citations: mergedCitations,
      webResults,
    });
  } catch (err) {
    if (isExternalPlant) {
      const wikiFallback = await lookupWikipediaPlantSummary(
        query,
        lang,
        plantTopic
      );
      if (wikiFallback) {
        res.json({
          ok: true,
          blockedBySafety: false,
          usedGoogleSearch: false,
          usedUrlContext: false,
          usedExternalPlantLookup: true,
          plantLabel: wikiFallback.plantLabel,
          answer: wikiFallback.answer,
          citations: wikiFallback.citations,
          webResults: wikiFallback.webResults,
        });
        return;
      }
    }
    const errMsg = err instanceof Error ? err.message : "unknown";
    const errStatus =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 0;
    const isQuota =
      errStatus === 429 ||
      errMsg.includes("429") ||
      errMsg.includes("RESOURCE_EXHAUSTED");
    console.warn(
      "[/api/bridge/consult] Google bridge failed, falling back to local 100M bank:",
      isQuota ? "quota_exceeded_429" : errMsg
    );
    res.status(isQuota ? 429 : 502).json({
      ok: false,
      errorCode: isQuota ? "gemini_quota_exceeded" : "gemini_upstream_unavailable",
      fallbackToLocal: true,
      error: isQuota
        ? lang === "en"
          ? "Google AI quota reached. Switching to offline data."
          : "Hạn mức Google AI tạm hết, chuyển sang dữ liệu nội bộ."
        : lang === "en"
          ? "Cannot reach Google AI bridge. Switching to offline data."
          : "Không kết nối được Google AI, chuyển sang dữ liệu nội bộ.",
    });
  }
});

// Dedicated external botanical lookup for plants/crops outside built-in longan knowledge.
app.post("/api/external/plant-reference", async (req, res) => {
  const body = getPlainBody(req.body);
  const lang: "vi" | "en" = body.language === "en" ? "en" : "vi";
  if (!checkConsultRateLimit(req, res, lang)) return;

  const query = sanitizePlainText(body.query, 400);
  if (query.length < 2) {
    res.status(400).json({
      ok: false,
      fallbackToLocal: true,
      errorCode: "invalid_query",
    });
    return;
  }

  const preGuard = checkSafetyGuardrail(query, lang);
  if (preGuard.triggered) {
    res.json({
      ok: true,
      blockedBySafety: true,
      provider: "safety_guardrail",
      answer: lang === "en" ? preGuard.replyEn : preGuard.replyVi,
      citations: [],
    });
    return;
  }

  const rawHistory = Array.isArray(body.chatHistory) ? body.chatHistory : [];
  const historyTexts = rawHistory
    .slice(-6)
    .map((item) => sanitizePlainText(getPlainBody(item).text, 200))
    .filter(Boolean);
  const allowGeneralLongan = Boolean(body.allowGeneralLongan);
  const allowGeneralTopics = Boolean(body.allowGeneralTopics);
  const plantTopic = classifyPlantTopic(query, historyTexts);
  if (
    plantTopic.kind !== "external_plant" &&
    !allowGeneralLongan &&
    !allowGeneralTopics
  ) {
    res.json({
      ok: false,
      notPlantTopic: true,
      fallbackToLocal: true,
    });
    return;
  }

  const plantLabel =
    plantTopic.kind === "external_plant"
      ? (lang === "en"
          ? plantTopic.matchedPlantLabelEn
          : plantTopic.matchedPlantLabelVi) ??
        (lang === "en" ? "External plant" : "Cây trồng ngoài dữ liệu nhãn")
      : allowGeneralTopics
        ? lang === "en"
          ? "Web search"
          : "Tìm kiếm web"
        : lang === "en"
          ? "Longan diseases & orchard care (external web)"
          : "Bệnh cây nhãn & chăm sóc (nguồn ngoài)";

  const apiKey = getServerGeminiKey();
  const ai = getServerGeminiClient();
  const canTrySearch = Boolean(
    ai && apiKey && isGoogleToolAvailableForKey(apiKey, "google_search")
  );
  const userUrls = extractSafeUserUrls(query, 6);
  const canTryUrl = Boolean(
    ai &&
      apiKey &&
      userUrls.length > 0 &&
      isGoogleToolAvailableForKey(apiKey, "url_context")
  );

  if (ai && apiKey && canTrySearch && hasDailyGoogleAiQuota()) {
    dailyAiUsage.count += 1;
    try {
      const tools: Array<{ type: "google_search" | "url_context" }> = [
        { type: "google_search" },
      ];
      if (canTryUrl) tools.push({ type: "url_context" });

      const sys =
        lang === "en"
          ? `You are Nhãn Xanh's AI Search Assistant. Topic context: ${plantLabel}. Use Google Search to give a clear 2–4 sentence AI Overview directly answering the query. Never prescribe chemical pesticide dosages, mixing recipes, or brand names, and advise contacting local agricultural extension staff if severe plant disease symptoms appear.`
          : `Bạn là trợ lý tìm kiếm AI của Nhãn Xanh. Chủ đề: ${plantLabel}. Hãy dùng Google Search để trả lời tổng quan AI (AI Overview) súc tích trong 2–4 câu bằng giọng 'tôi – bạn' (không dùng 'bà con', dùng đúng 'khuyến nghị'/'khuyến nông'). Tuyệt đối không kê liều lượng, công thức pha hay tên thuốc bảo vệ thực vật, và nhắc liên hệ cán bộ khuyến nông nếu cây có dấu hiệu bệnh nặng.`;

      const interaction = await ai.interactions.create(
        {
          model: "gemini-3.5-flash-lite",
          system_instruction: sys,
          input:
            historyTexts.length > 0
              ? `Ngữ cảnh trước: ${historyTexts.slice(-2).join(" | ")}\n\nCâu hỏi: ${query}`
              : query,
          tools,
          store: false,
        },
        { maxRetries: 0, timeout: 9000 }
      );

      const rawText =
        typeof interaction.output_text === "string"
          ? interaction.output_text
          : "";
      const checked = sanitizeGeminiOutputSafety(rawText, lang);
      if (!checked.safe && rawText.trim().length > 0) {
        res.json({
          ok: true,
          blockedBySafety: true,
          provider: "safety_guardrail",
          plantLabel,
          answer:
            lang === "en"
              ? "I do not provide chemical pesticide names or dosages for safety reasons. Please consult a local agricultural extension officer."
              : "Tôi không cung cấp tên thuốc hay liều lượng hóa chất nhằm đảm bảo an toàn. Bạn hãy liên hệ cán bộ khuyến nông địa phương để được tư vấn.",
          citations: [],
          webResults: [],
        });
        return;
      }
      if (checked.safe && checked.text) {
        const extracted = extractWebCitationsFromSteps(
          interaction.steps,
          "Google Search"
        );
        const citations = sanitizeCitations(extracted.citations);
        const webResults = citationsToWebResults(citations, "google_search");
        res.json({
          ok: true,
          blockedBySafety: false,
          provider: "google_search",
          plantLabel,
          answer: checked.text,
          citations,
          webResults,
        });
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        markGoogleToolQuotaCooldown(apiKey, "google_search");
      }
    }
  }

  // Fallback Tier 2: Keyless multi-result web + Wikipedia lookup
  const wikiResult = await lookupWikipediaPlantSummary(
    query,
    lang,
    plantTopic,
    allowGeneralLongan,
    allowGeneralTopics
  );
  if (wikiResult) {
    res.json({
      ok: true,
      blockedBySafety: false,
      provider:
        wikiResult.webResults.some((r) => r.provider === "web_search") &&
        !wikiResult.webResults.every((r) => r.provider === "wikipedia")
          ? "web_search"
          : "wikipedia",
      plantLabel: wikiResult.plantLabel,
      answer: wikiResult.answer,
      citations: wikiResult.citations,
      webResults: wikiResult.webResults,
    });
    return;
  }

  res.status(502).json({
    ok: false,
    fallbackToLocal: true,
    errorCode: "external_lookup_unavailable",
  });
});

const TRAIN_BATCH_RATE_WINDOW_MS = 10 * 60 * 1000;
const TRAIN_BATCH_RATE_MAX_DEV = 15;
const TRAIN_BATCH_BASIC_WINDOW_MS = 15 * 60 * 1000;
const TRAIN_BATCH_RATE_MAX_BASIC = 4;
const TRAIN_BATCH_BASIC_DAILY_MAX = 40;
const BASIC_TRAIN_MAX_SEEDS = 5;
const DEV_TRAIN_MAX_SEEDS = 8;
const trainBatchRateBuckets = new Map<string, { count: number; resetAt: number }>();
let basicTrainDailyUsage = {
  day: new Date().toISOString().slice(0, 10),
  count: 0,
};

function checkTrainBatchRateLimit(
  req: express.Request,
  res: express.Response,
  lang: "vi" | "en",
  isDev: boolean
): boolean {
  const now = Date.now();
  if (trainBatchRateBuckets.size > 2000) {
    for (const [k, v] of trainBatchRateBuckets.entries()) {
      if (v.resetAt <= now) trainBatchRateBuckets.delete(k);
    }
  }
  const today = new Date(now).toISOString().slice(0, 10);
  if (basicTrainDailyUsage.day !== today) {
    basicTrainDailyUsage = { day: today, count: 0 };
  }
  if (!isDev && basicTrainDailyUsage.count >= TRAIN_BATCH_BASIC_DAILY_MAX) {
    res.status(429).json({
      ok: false,
      errorCode: "basic_daily_limit_reached",
      error:
        lang === "en"
          ? "Today's shared basic training limit is reached. You can still teach answers manually or train leaf photos locally."
          : "Lượt tự luyện Google AI cơ bản hôm nay đã đạt giới hạn chung. Bạn vẫn có thể tự sửa câu trả lời và luyện ảnh lá ngay trên máy nhé.",
    });
    return false;
  }

  const windowMs = isDev ? TRAIN_BATCH_RATE_WINDOW_MS : TRAIN_BATCH_BASIC_WINDOW_MS;
  const maxRequests = isDev ? TRAIN_BATCH_RATE_MAX_DEV : TRAIN_BATCH_RATE_MAX_BASIC;
  const key = `${isDev ? "dev" : "basic"}:${getClientIp(req)}`;
  const bucket = trainBatchRateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    trainBatchRateBuckets.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });
    if (!isDev) basicTrainDailyUsage.count += 1;
    return true;
  }
  if (bucket.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      ok: false,
      errorCode: "rate_limited",
      error:
        lang === "en"
          ? `Training batch limit reached for now. Please try again in ${retryAfterSec}s.`
          : `Đã đạt giới hạn tạo lô luyện tập tạm thời. Bạn thử lại sau ${retryAfterSec} giây nhé.`,
    });
    return false;
  }
  bucket.count += 1;
  if (!isDev) basicTrainDailyUsage.count += 1;
  return true;
}

const TRAIN_STYLE_GUIDE: Record<string, string> = {
  short_phone:
    "Ask a brief, natural phone-typed question (6–14 words), casual everyday Vietnamese grower tone.",
  yes_no:
    "Ask a clear Yes/No question and start the answer directly with 'Có.' / 'Không.' / 'Chưa hẳn.' (or 'Yes.' / 'No.' / 'Not necessarily.' in English).",
  what_if:
    "Ask a realistic 'what if I do X or wait' question about the orchard situation.",
  comparison:
    "Ask to distinguish this symptom or variety from a common lookalike or weather stress.",
  story_context:
    "Ask from a natural 1-sentence first-person garden story (I noticed... what should I check next?).",
};

app.post("/api/bridge/train-batch", async (req, res) => {
  const body = getPlainBody(req.body);
  const lang: "vi" | "en" = body.language === "en" ? "en" : "vi";
  const isDev = Boolean(verifyDevSession(req));
  const tier: "dev" | "basic" = isDev ? "dev" : "basic";
  const maxSeeds = isDev ? DEV_TRAIN_MAX_SEEDS : BASIC_TRAIN_MAX_SEEDS;
  if (!checkTrainBatchRateLimit(req, res, lang, isDev)) return;

  const ai = getServerGeminiClient();
  if (!ai) {
    res.status(503).json({
      ok: false,
      errorCode: "gemini_not_configured",
      error:
        lang === "en"
          ? "Google AI is not configured on the server."
          : "Máy chủ chưa cấu hình Google AI.",
    });
    return;
  }

  const rawSeeds = Array.isArray(body.seeds) ? body.seeds.slice(0, maxSeeds) : [];
  const seeds = rawSeeds
    .map((s, idx) => {
      if (!s || typeof s !== "object") return null;
      const obj = s as Record<string, unknown>;
      const promptVi = sanitizePlainText(obj.promptVi, 260);
      const promptEn = sanitizePlainText(obj.promptEn, 260) || promptVi;
      if (promptVi.length < 8) return null;
      const style =
        typeof obj.questionStyle === "string" && obj.questionStyle in TRAIN_STYLE_GUIDE
          ? obj.questionStyle
          : "short_phone";
      const category = sanitizePlainText(obj.category, 32) || "disease";
      const origin = obj.origin === "gap" ? "gap" : "matrix_8d";
      return { index: idx, promptVi, promptEn, style, category, origin };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  if (seeds.length === 0) {
    res.status(400).json({
      ok: false,
      errorCode: "invalid_seeds",
      error:
        lang === "en"
          ? "Please provide at least one valid training seed."
          : "Cần ít nhất một tình huống hạt giống hợp lệ.",
    });
    return;
  }

  const avoidList = Array.isArray(body.avoidStems)
    ? body.avoidStems
        .slice(0, 35)
        .map((x) => sanitizePlainText(x, 100))
        .filter((x) => x.length >= 4)
    : [];

  const systemInstruction = [
    "You are a warm, knowledgeable Vietnamese agricultural advisor creating realistic, human-sounding bilingual Q&A training pairs for Nhãn Xanh (a longan leaf screening app).",
    "VOICE RULES (MANDATORY):",
    "- Write questions the way real people type on a phone: natural, varied, conversational. NEVER start questions with bracket tags like [Topic] or stiff textbook labels.",
    "- Write answers in warm, clear prose addressing the user directly ('tôi – bạn' in Vietnamese; never 'bà con'). Keep each answer concise (2–4 natural sentences or 2 short paragraphs).",
    "- NEVER use numbered outlines ('1) 2) 3)'), bullet lists, or robotic filler intros.",
    "- For Yes/No questions, lead right away with 'Có.' / 'Không.' / 'Chưa hẳn.' (or 'Yes.' / 'No.' / 'Not necessarily.').",
    "- Strictly use Vietnamese spelling 'khuyến / khuyến nghị / khuyến nông' (never 'khuyên dùng', 'khuyên nghị', 'khuyên nông').",
    "AGRICULTURAL SAFETY RULES (MANDATORY):",
    "- Screening reference only, never an official diagnosis.",
    "- NEVER recommend chemical pesticide names, active ingredients, brands, mixing recipes, or spray dosages (no ml/l, g/l, cc, bottle rates).",
    "- Whenever witches' broom or spreading symptoms are suspected, gently remind the grower to check with a local agricultural extension officer ('cán bộ khuyến nông').",
    "Output ONLY valid JSON matching the requested schema.",
  ].join("\n");

  const seedLines = seeds.map((s) => {
    const guide = TRAIN_STYLE_GUIDE[s.style] ?? TRAIN_STYLE_GUIDE.short_phone;
    return `Seed ${s.index} [category=${s.category}, style=${s.style}]: ${guide}\n  VI: ${s.promptVi}\n  EN: ${s.promptEn}`;
  });

  const avoidBlock =
    avoidList.length > 0
      ? `\n\nDo NOT repeat or closely paraphrase these existing questions:\n- ${avoidList.join("\n- ")}`
      : "";

  const inputPrompt = `Generate exactly ${seeds.length} distinct, natural bilingual Q&A pairs matching Seed 0..${seeds.length - 1}:\n\n${seedLines.join("\n\n")}${avoidBlock}`;

  const responseSchema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        seedIndex: { type: "integer" },
        category: { type: "string" },
        qVi: { type: "string" },
        qEn: { type: "string" },
        aVi: { type: "string" },
        aEn: { type: "string" },
        synonyms: { type: "array", items: { type: "string" } },
        keywords: { type: "array", items: { type: "string" } },
      },
      required: ["seedIndex", "category", "qVi", "qEn", "aVi", "aEn", "synonyms", "keywords"],
    },
  };

  const modelAttempts: Array<{
    model: string;
    thinkingLevel?: "minimal";
    timeout: number;
  }> = [
    { model: "gemini-3.5-flash-lite", timeout: 18000 },
    { model: "gemini-helium", thinkingLevel: "minimal", timeout: 22000 },
  ];

  if (!consumeDailyGoogleAiQuota(res, lang)) return;

  let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
  let usedModel = "gemini-3.5-flash-lite";
  let lastErr: unknown = null;

  for (const attempt of modelAttempts) {
    try {
      interaction = await ai.interactions.create(
        {
          model: attempt.model,
          system_instruction: systemInstruction,
          input: inputPrompt,
          ...(attempt.thinkingLevel
            ? { generation_config: { thinking_level: attempt.thinkingLevel } }
            : {}),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: responseSchema,
          },
          store: false,
        },
        { maxRetries: 0, timeout: attempt.timeout }
      );
      if (interaction?.output_text) {
        usedModel = attempt.model;
        break;
      }
    } catch (err) {
      lastErr = err;
      continue;
    }
  }

  if (!interaction?.output_text) {
    const errMsg = lastErr instanceof Error ? lastErr.message : "unknown";
    const errStatus =
      lastErr && typeof lastErr === "object" && "status" in lastErr
        ? Number((lastErr as { status?: unknown }).status)
        : 0;
    const isQuota =
      errStatus === 429 ||
      errMsg.includes("429") ||
      errMsg.includes("RESOURCE_EXHAUSTED");
    res.status(isQuota ? 429 : 502).json({
      ok: false,
      errorCode: isQuota ? "gemini_quota_exceeded" : "gemini_train_unavailable",
      error: isQuota
        ? lang === "en"
          ? "Google AI quota is temporarily reached. Will retry on the next gentle cycle."
          : "Google AI tạm chạm hạn mức. Tôi sẽ thử lại ở lượt luyện tập kế tiếp khi có Wi-Fi nhé."
        : lang === "en"
          ? "Could not generate a training batch right now."
          : "Chưa tạo được lô câu hỏi luyện tập lúc này.",
    });
    return;
  }

  let parsedRaw: unknown = null;
  try {
    const cleanedJson = interaction.output_text
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");
    parsedRaw = JSON.parse(cleanedJson);
  } catch {
    res.status(502).json({
      ok: false,
      errorCode: "invalid_model_json",
      error:
        lang === "en"
          ? "The generated batch could not be parsed cleanly. Please run again."
          : "Dữ liệu lô vừa tạo chưa đúng định dạng. Bạn bấm thử lại nhé.",
    });
    return;
  }

  const rawItems = Array.isArray(parsedRaw) ? parsedRaw.slice(0, 8) : [];
  const acceptedCandidates: Array<Record<string, unknown>> = [];
  let rejectedSafety = 0;

  for (let i = 0; i < rawItems.length; i += 1) {
    const item = rawItems[i];
    if (!item || typeof item !== "object") {
      rejectedSafety += 1;
      continue;
    }
    const obj = item as Record<string, unknown>;
    const seedIdx =
      typeof obj.seedIndex === "number" &&
      obj.seedIndex >= 0 &&
      obj.seedIndex < seeds.length
        ? Math.floor(obj.seedIndex)
        : Math.min(i, seeds.length - 1);
    const seed = seeds[seedIdx]!;

    const checked = validateAndScreenLearnedCandidate(
      {
        category: obj.category || seed.category,
        qVi: obj.qVi,
        qEn: obj.qEn,
        aVi: obj.aVi,
        aEn: obj.aEn,
        synonyms: obj.synonyms,
        keywords: obj.keywords,
      },
      { defaultSource: "gemini_bridge", defaultStatus: "pending" }
    );
    if (!checked.ok) {
      rejectedSafety += 1;
      continue;
    }
    acceptedCandidates.push({
      ...checked.record,
      seedOrigin: seed.origin,
      questionStyle: seed.style,
    });
  }

  res.json({
    ok: true,
    tier,
    pendingReviewOnly: true,
    model: usedModel,
    generatedBy: usedModel,
    totalGenerated: rawItems.length,
    rejectedSafety,
    candidates: acceptedCandidates,
  });
});

// Secured off-web Gemini Knowledge Sync Bridge (zero AI keys exposed to the browser).
app.get("/api/bridge/manifest", (_req, res) => {
  const apiKey = getServerGeminiKey();
  const geminiReady = Boolean(apiKey);
  res.json({
    service: "nhan-xanh",
    version: "0.4.2",
    aiMode: geminiReady ? "manual_google_bridge" : "local_100m_unified",
    wifiAutoSupported: true,
    autoWifiDefault: true,
    selfPlayTrainingEnabled: geminiReady,
    publicBasicTrainingEnabled: geminiReady,
    basicTrainMaxBatch: BASIC_TRAIN_MAX_SEEDS,
    devTrainMaxBatch: DEV_TRAIN_MAX_SEEDS,
    cloudAiRemoved: !geminiReady,
    geminiConsultConfigured: geminiReady,
    googleSearchAvailable: geminiReady && isGoogleToolAvailableForKey(apiKey, "google_search"),
    urlContextAvailable: geminiReady && isGoogleToolAvailableForKey(apiKey, "url_context"),
    bridgeSchemaVersion: "0.4.2",
    safetyRulesActive: ACTIVE_SAFETY_RULE_COUNT,
    coreDocCount: CORE_KNOWLEDGE_ENTRIES.length,
    pendingDrafts: bridgeDraftQueue.length,
    gapQuestionsCount: bridgeGapQueue.length,
    bridgeTokenConfigured: getBridgeToken().length >= 8,
    endpoints: {
      connect: "POST /api/bridge/connect",
      consult: "POST /api/bridge/consult",
      trainBatch: "POST /api/bridge/train-batch",
      autoLocation: "GET /api/location/auto",
      exportGaps: "GET /api/bridge/export",
      pushGaps: "POST /api/bridge/gap-questions",
      importPack: "POST /api/bridge/import",
      reviewQueue: "GET /api/bridge/queue",
      resolveDrafts: "POST /api/bridge/resolve",
    },
  });
});

app.get("/api/bridge/export", (req, res) => {
  if (!checkBridgeRateLimit(req, res)) return;
  if (!verifyBridgeOrDevAuth(req)) {
    res.status(401).json({ error: "Unauthorized bridge access" });
    return;
  }
  res.json({
    version: "0.4.2",
    exportedAt: new Date().toISOString(),
    safetyRulesActive: ACTIVE_SAFETY_RULE_COUNT,
    gapQuestions: bridgeGapQueue,
    coreTitles: CORE_KNOWLEDGE_ENTRIES.map((e) => ({
      id: e.id,
      category: e.category,
      titleVi: e.titleVi,
      titleEn: e.titleEn,
    })),
  });
});

app.post("/api/bridge/gap-questions", (req, res) => {
  if (!checkBridgeRateLimit(req, res)) return;
  if (!verifyDevSession(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const body = getPlainBody(req.body);
  const rawItems = Array.isArray(body.questions) ? body.questions : [];
  const next: BridgeGapQuestion[] = [];
  for (const item of rawItems.slice(0, MAX_BRIDGE_GAP_QUEUE)) {
    const obj = getPlainBody(item);
    const query = sanitizePlainText(obj.query, 220);
    if (query.length < 6) continue;
    next.push({
      id:
        sanitizePlainText(obj.id, 64).replace(/[^a-zA-Z0-9_-]/g, "") ||
        `gap_${Date.now().toString(36)}_${next.length}`,
      query,
      language: obj.language === "en" ? "en" : "vi",
      reason: sanitizePlainText(obj.reason, 48) || "no_direct_match",
      createdAt:
        typeof obj.createdAt === "string" && obj.createdAt.length >= 10
          ? obj.createdAt.slice(0, 40)
          : new Date().toISOString(),
    });
  }
  bridgeGapQueue = next;
  res.json({ ok: true, count: bridgeGapQueue.length });
});

app.post("/api/bridge/import", (req, res) => {
  if (!checkBridgeRateLimit(req, res)) return;
  if (!verifyBridgeOrDevAuth(req)) {
    res.status(401).json({ error: "Unauthorized bridge access" });
    return;
  }
  const checked = validateBridgeImportPayload(req.body);
  if (!checked.ok) {
    res.status(400).json({
      error: checked.error || "Payload đồng bộ chưa hợp lệ.",
      rejected: checked.rejected,
    });
    return;
  }

  const existingIds = new Set(bridgeDraftQueue.map((d) => d.id));
  const newlyQueued: BridgeSyncDraft[] = [];
  for (const draft of checked.accepted) {
    if (existingIds.has(draft.id)) continue;
    existingIds.add(draft.id);
    newlyQueued.push(draft);
  }
  bridgeDraftQueue = [...newlyQueued, ...bridgeDraftQueue].slice(
    0,
    MAX_BRIDGE_DRAFT_QUEUE
  );

  res.status(201).json({
    ok: true,
    generatedBy: checked.generatedBy,
    acceptedCount: newlyQueued.length,
    rejectedCount: checked.rejected.length,
    rejected: checked.rejected,
    pendingQueueCount: bridgeDraftQueue.length,
  });
});

app.get("/api/bridge/queue", (req, res) => {
  if (!checkBridgeRateLimit(req, res)) return;
  if (!verifyDevSession(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.json({
    drafts: bridgeDraftQueue,
    gapQuestions: bridgeGapQueue,
  });
});

app.post("/api/bridge/resolve", (req, res) => {
  if (!checkBridgeRateLimit(req, res)) return;
  if (!verifyDevSession(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const body = getPlainBody(req.body);
  const rawIds = Array.isArray(body.ids) ? body.ids : [];
  const idSet = new Set(
    rawIds
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .slice(0, 100)
  );
  const before = bridgeDraftQueue.length;
  bridgeDraftQueue = bridgeDraftQueue.filter((d) => !idSet.has(d.id));
  res.json({
    ok: true,
    removedCount: before - bridgeDraftQueue.length,
    pendingQueueCount: bridgeDraftQueue.length,
  });
});

// Clear JSON response for deprecated cloud AI routes removed in v0.4.0+.
app.all(["/api/analyze", "/api/explain", "/api/chat"], (_req, res) => {
  res.status(410).json({
    errorCode: "cloud_ai_removed",
    aiMode: "local_trainable_dual",
    error:
      "Nhãn Xanh đã gỡ bỏ AI đám mây trực tiếp và chuyển sang AI cục bộ tự học ngay trên trình duyệt (kèm cầu nối Gemini ngoại tuyến bảo mật).",
  });
});

// Downloadable archive containing clean full project source code and data.
app.get(["/api/download-project", "/nhan-xanh-full-source.zip"], (_req, res) => {
  const candidates = [
    path.resolve(ROOT_DIR, "public", "nhan-xanh-full-source.zip"),
    path.resolve(ROOT_DIR, "dist", "nhan-xanh-full-source.zip"),
  ];
  const zipPath = candidates.find((p) => fs.existsSync(p));
  if (!zipPath) {
    res.status(404).json({ error: "Source zip archive not found." });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.download(zipPath, "nhan-xanh-v0.4.2-source.zip");
});

// Downloadable Gemini / AI Studio compatible plain-text source bundles (.txt).
const TEXT_BUNDLE_FILES: Record<string, string> = {
  "/api/download-source-txt": "nhan-xanh-source-bundle.txt",
  "/nhan-xanh-source-bundle.txt": "nhan-xanh-source-bundle.txt",
  "/nhan-xanh-part1-core.txt": "nhan-xanh-part1-core.txt",
  "/nhan-xanh-part2-ui-docs.txt": "nhan-xanh-part2-ui-docs.txt",
  "/nhan-xanh-assets-base64.txt": "nhan-xanh-assets-base64.txt",
};

app.get(Object.keys(TEXT_BUNDLE_FILES), (req, res) => {
  const targetName = TEXT_BUNDLE_FILES[req.path];
  if (!targetName) {
    res.status(404).json({ error: "Source text bundle not found." });
    return;
  }
  const candidates = [
    path.resolve(ROOT_DIR, "public", targetName),
    path.resolve(ROOT_DIR, "dist", targetName),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).json({ error: "Source text bundle not found." });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.download(filePath, targetName);
});

// Downloadable Word (.docx) security audit report.
app.get(
  ["/api/download-security-report", "/bao-cao-bao-mat-nhan-xanh.docx"],
  (_req, res) => {
    const candidates = [
      path.resolve(ROOT_DIR, "public", "bao-cao-bao-mat-nhan-xanh.docx"),
      path.resolve(ROOT_DIR, "dist", "bao-cao-bao-mat-nhan-xanh.docx"),
    ];
    const docxPath = candidates.find((p) => fs.existsSync(p));
    if (!docxPath) {
      res.status(404).json({ error: "Security report DOCX not found." });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.download(docxPath, "bao-cao-bao-mat-nhan-xanh-v0.4.2.docx");
  }
);

app.get("/api/samples/manifest", (_req, res) => {
  const defaultSamplesRoot = path.resolve(ROOT_DIR, "public", "samples");
  const distSamplesRoot = path.resolve(ROOT_DIR, "dist", "samples");
  const samplesRoot = fs.existsSync(defaultSamplesRoot)
    ? defaultSamplesRoot
    : fs.existsSync(distSamplesRoot)
      ? distSamplesRoot
      : defaultSamplesRoot;
  const files: string[] = [];
  const walk = (dir: string, relPrefix: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const nextRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, nextRel);
      } else if (/\.(jpe?g|png|webp)$/i.test(entry.name)) {
        files.push(`/samples/${nextRel}`);
      }
    }
  };
  walk(samplesRoot, "");
  res.setHeader("Cache-Control", "no-store");
  res.json({ files });
});

// Return clean JSON 404 for unknown /api/* endpoints instead of SPA index.html.
app.all("/api/*", (_req, res) => {
  res.status(404).json({
    errorCode: "api_not_found",
    error: "API endpoint not found.",
  });
});

async function startServer() {
  // Standalone intro page has been merged into the main Field Journal (`?tab=about`).
  app.get(/^\/(gioi-thieu|showcase)(\/.*)?$/, (req, res) => {
    const langParam =
      typeof req.query.lang === "string" &&
      (req.query.lang === "vi" || req.query.lang === "en")
        ? `&lang=${req.query.lang}`
        : "";
    res.redirect(302, `/?tab=about${langParam}`);
  });
  app.get("/de-dung", (req, res, next) => {
    if (!req.path.endsWith("/")) {
      const qIdx = req.url.indexOf("?");
      const query = qIdx >= 0 ? req.url.slice(qIdx) : "";
      res.redirect(302, `/de-dung/${query}`);
      return;
    }
    next();
  });

  if (isProduction) {
    const distDir = path.resolve(ROOT_DIR, "dist");
    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, "/");
          if (
            normalized.endsWith("/index.html") ||
            normalized.endsWith("/sw.js") ||
            normalized.endsWith("/registerSW.js") ||
            normalized.endsWith("/manifest.webmanifest")
          ) {
            res.setHeader("Cache-Control", "no-cache");
          } else if (normalized.includes("/assets/")) {
            res.setHeader(
              "Cache-Control",
              "public, max-age=31536000, immutable"
            );
          } else if (
            normalized.includes("/data/faq_10000/") &&
            normalized.endsWith(".json")
          ) {
            res.setHeader(
              "Cache-Control",
              "public, max-age=86400, stale-while-revalidate=604800"
            );
          } else {
            res.setHeader("Cache-Control", "public, max-age=604800");
          }
        },
      })
    );
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found.");
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    let isCloudRunProxy = false;
    try {
      if (process.env.APP_URL) {
        isCloudRunProxy = /\.run\.app$/i.test(
          new URL(process.env.APP_URL).hostname
        );
      }
    } catch {
      isCloudRunProxy = false;
    }
    const disableHmr = process.env.DISABLE_HMR === "true" || isCloudRunProxy;
    if (disableHmr) {
      process.env.DISABLE_HMR = "true";
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false, watch: null } : {}),
      },
      appType: "spa",
    });
    if (disableHmr) {
      let cachedClientJs: string | null = null;
      app.use(async (req, res, next) => {
        if (!req.url || req.url.split("?")[0] !== "/@vite/client") {
          next();
          return;
        }
        try {
          if (!cachedClientJs) {
            const result = await vite.transformRequest("/@vite/client");
            if (!result?.code) {
              next();
              return;
            }
            cachedClientJs = result.code
              .replace("await wsTransport.connect(handlers);", "return;")
              .replace("await wsTransport.disconnect();", "return;")
              .replace("wsTransport.send(data);", "return;")
              .replace(
                "ws.send(JSON.stringify(data));",
                "if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));"
              );
          }
          res.setHeader("Cache-Control", "no-store");
          res.status(200).type("application/javascript").send(cachedClientJs);
        } catch {
          next();
        }
      });
    }
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nhan Xanh server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});