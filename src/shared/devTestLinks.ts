/**
 * Shared pure helpers for generating & validating Dev vs. Shared test links
 * inside Developer Mode (`DevToolsModal`).
 *
 * Strictly validates URLs (https:, or http: only on localhost/127.0.0.1) and
 * auto-derives paired AI Studio URLs (`ais-dev-*` <-> `ais-pre-*`).
 */

export type TestLinkTarget = "dev" | "shared";
export type TestLinkPreset = "default" | "easy_route" | "guide" | "faq";
export type TestLinkLang = "auto" | "vi" | "en";

export interface DerivedTestBaseUrls {
  readonly devUrl: string;
  readonly sharedUrl: string;
  readonly detectedAiStudioPair: boolean;
}

export interface BuildTestScenarioOptions {
  readonly baseUrl: string;
  readonly preset: TestLinkPreset;
  readonly lang: TestLinkLang;
}

export const DEV_TEST_LINKS_STORAGE_KEY = "nhan_xanh_dev_test_links_v1";

/**
 * Validates and normalizes an app base URL (origin only, no credentials/hash).
 * Allows HTTPS everywhere and HTTP strictly for localhost / 127.0.0.1.
 */
export function sanitizeAppBaseUrl(raw: string): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Auto-derives paired Dev (`ais-dev-*`) and Shared (`ais-pre-*`) URLs from an
 * origin (typically `window.location.origin`), applying optional custom overrides.
 */
export function deriveDevAndSharedUrls(params: {
  currentOrigin: string;
  customDevBase?: string;
  customSharedBase?: string;
}): DerivedTestBaseUrls {
  const cleanOrigin = sanitizeAppBaseUrl(params.currentOrigin) || "";
  let inferredDev = cleanOrigin;
  let inferredShared = cleanOrigin;
  let detectedAiStudioPair = false;

  if (cleanOrigin) {
    try {
      const parsed = new URL(cleanOrigin);
      const host = parsed.hostname.toLowerCase();
      if (host.startsWith("ais-dev-") && host.endsWith(".run.app")) {
        inferredDev = cleanOrigin;
        inferredShared = `${parsed.protocol}//${parsed.host.replace(/^ais-dev-/i, "ais-pre-")}`;
        detectedAiStudioPair = true;
      } else if (host.startsWith("ais-pre-") && host.endsWith(".run.app")) {
        inferredShared = cleanOrigin;
        inferredDev = `${parsed.protocol}//${parsed.host.replace(/^ais-pre-/i, "ais-dev-")}`;
        detectedAiStudioPair = true;
      }
    } catch {
      // Keep cleanOrigin fallback
    }
  }

  const customDev = params.customDevBase
    ? sanitizeAppBaseUrl(params.customDevBase)
    : null;
  const customShared = params.customSharedBase
    ? sanitizeAppBaseUrl(params.customSharedBase)
    : null;

  // If user pasted one AI Studio URL into Dev override and left Shared blank, derive Shared too
  let finalDev = customDev || inferredDev;
  let finalShared = customShared || inferredShared;

  if (customDev && !customShared) {
    try {
      const d = new URL(customDev);
      if (d.hostname.toLowerCase().startsWith("ais-dev-") && d.hostname.toLowerCase().endsWith(".run.app")) {
        finalShared = `${d.protocol}//${d.host.replace(/^ais-dev-/i, "ais-pre-")}`;
        detectedAiStudioPair = true;
      }
    } catch {
      // ignore
    }
  } else if (customShared && !customDev) {
    try {
      const s = new URL(customShared);
      if (s.hostname.toLowerCase().startsWith("ais-pre-") && s.hostname.toLowerCase().endsWith(".run.app")) {
        finalDev = `${s.protocol}//${s.host.replace(/^ais-pre-/i, "ais-dev-")}`;
        detectedAiStudioPair = true;
      }
    } catch {
      // ignore
    }
  }

  return {
    devUrl: finalDev,
    sharedUrl: finalShared,
    detectedAiStudioPair,
  };
}

/**
 * Appends selected test scenario path & query parameters onto a validated base URL.
 */
export function buildTestScenarioUrl(opts: BuildTestScenarioOptions): string {
  const safeBase = sanitizeAppBaseUrl(opts.baseUrl);
  if (!safeBase) return "";

  const url = new URL(safeBase);
  if (opts.preset === "easy_route") {
    url.pathname = "/de-dung";
  } else {
    url.pathname = "/";
  }

  if (opts.preset === "guide") {
    url.searchParams.set("guide", "1");
  } else if (opts.preset === "faq") {
    url.searchParams.set("faq", "1");
  }

  if (opts.lang === "vi" || opts.lang === "en") {
    url.searchParams.set("lang", opts.lang);
  }

  const out = url.toString();
  // Clean trailing slash on plain root URLs to match standard sharing format
  if (url.pathname === "/" && !url.search) {
    return out.replace(/\/+$/, "");
  }
  return out;
}

/**
 * Formats the paired copyable summary block matching the user's preferred format:
 * Bản thử nghiệm (Dev): https://...
 * Bản chia sẻ: https://...
 */
export function formatPairedTestLinksText(params: {
  devLink: string;
  sharedLink: string;
  language: "vi" | "en";
}): string {
  const devLabel =
    params.language === "en" ? "Test build (Dev)" : "Bản thử nghiệm (Dev)";
  const sharedLabel =
    params.language === "en" ? "Share build" : "Bản chia sẻ";
  return `${devLabel}: ${params.devLink}\n${sharedLabel}: ${params.sharedLink}`;
}