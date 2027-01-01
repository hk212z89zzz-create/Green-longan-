import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  RotateCcw,
  Sliders,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import {
  DEV_TEST_LINKS_STORAGE_KEY,
  buildTestScenarioUrl,
  deriveDevAndSharedUrls,
  formatPairedTestLinksText,
  sanitizeAppBaseUrl,
  type TestLinkLang,
  type TestLinkPreset,
} from "@/src/shared/devTestLinks";

interface DevTestLinksCardProps {
  language: AppLanguage;
}

interface StoredCustomBases {
  devBase?: string;
  sharedBase?: string;
}

function loadCustomBases(): StoredCustomBases {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DEV_TEST_LINKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const obj = parsed as Record<string, unknown>;
    return {
      devBase: typeof obj.devBase === "string" ? obj.devBase : undefined,
      sharedBase: typeof obj.sharedBase === "string" ? obj.sharedBase : undefined,
    };
  } catch {
    return {};
  }
}

function saveCustomBases(bases: StoredCustomBases): void {
  if (typeof window === "undefined") return;
  try {
    if (!bases.devBase && !bases.sharedBase) {
      window.localStorage.removeItem(DEV_TEST_LINKS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(DEV_TEST_LINKS_STORAGE_KEY, JSON.stringify(bases));
  } catch {
    // Ignore storage quota errors
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "true");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function DevTestLinksCard({ language }: DevTestLinksCardProps) {
  const isEn = language === "en";
  const currentOrigin =
    typeof window !== "undefined" ? window.location.origin : "";

  const [storedBases, setStoredBases] = useState<StoredCustomBases>(() =>
    loadCustomBases()
  );
  const [editingBases, setEditingBases] = useState(false);
  const [devInput, setDevInput] = useState(() => storedBases.devBase || "");
  const [sharedInput, setSharedInput] = useState(
    () => storedBases.sharedBase || ""
  );
  const [baseError, setBaseError] = useState<string | null>(null);

  const [preset, setPreset] = useState<TestLinkPreset>("default");
  const [linkLang, setLinkLang] = useState<TestLinkLang>("auto");
  const [copiedKey, setCopiedKey] = useState<"dev" | "shared" | "both" | null>(
    null
  );

  useEffect(() => {
    if (!copiedKey) return;
    const id = window.setTimeout(() => setCopiedKey(null), 2000);
    return () => window.clearTimeout(id);
  }, [copiedKey]);

  const derived = useMemo(
    () =>
      deriveDevAndSharedUrls({
        currentOrigin,
        customDevBase: storedBases.devBase,
        customSharedBase: storedBases.sharedBase,
      }),
    [currentOrigin, storedBases.devBase, storedBases.sharedBase]
  );

  const devLink = useMemo(
    () =>
      buildTestScenarioUrl({
        baseUrl: derived.devUrl,
        preset,
        lang: linkLang,
      }),
    [derived.devUrl, preset, linkLang]
  );

  const sharedLink = useMemo(
    () =>
      buildTestScenarioUrl({
        baseUrl: derived.sharedUrl,
        preset,
        lang: linkLang,
      }),
    [derived.sharedUrl, preset, linkLang]
  );

  const handleSaveCustomBases = () => {
    setBaseError(null);
    const trimmedDev = devInput.trim();
    const trimmedShared = sharedInput.trim();

    if (trimmedDev && !sanitizeAppBaseUrl(trimmedDev)) {
      setBaseError(
        isEn
          ? "Dev URL must start with https:// (or http://localhost)."
          : "Link Dev phải bắt đầu bằng https:// (hoặc http://localhost)."
      );
      return;
    }
    if (trimmedShared && !sanitizeAppBaseUrl(trimmedShared)) {
      setBaseError(
        isEn
          ? "Share URL must start with https:// (or http://localhost)."
          : "Link chia sẻ phải bắt đầu bằng https:// (hoặc http://localhost)."
      );
      return;
    }

    const next: StoredCustomBases = {
      ...(trimmedDev ? { devBase: trimmedDev } : {}),
      ...(trimmedShared ? { sharedBase: trimmedShared } : {}),
    };
    setStoredBases(next);
    saveCustomBases(next);
    setEditingBases(false);
  };

  const handleResetAutoDetect = () => {
    setBaseError(null);
    setDevInput("");
    setSharedInput("");
    setStoredBases({});
    saveCustomBases({});
    setEditingBases(false);
  };

  const handleCopy = async (
    key: "dev" | "shared" | "both",
    value: string
  ) => {
    if (!value) return;
    const ok = await copyTextSafe(value);
    if (ok) setCopiedKey(key);
  };

  const presetOptions: ReadonlyArray<{
    id: TestLinkPreset;
    vi: string;
    en: string;
  }> = [
    { id: "default", vi: "Trang chính", en: "Main chat" },
    { id: "easy_route", vi: "Bản dễ dùng (/de-dung)", en: "Easy (/de-dung)" },
    { id: "guide", vi: "Mở hướng dẫn (?guide=1)", en: "Guide (?guide=1)" },
    { id: "faq", vi: "Kho 10k câu (?faq=1)", en: "10k FAQ (?faq=1)" },
  ];

  const langOptions: ReadonlyArray<{
    id: TestLinkLang;
    vi: string;
    en: string;
  }> = [
    { id: "auto", vi: "Theo máy", en: "Auto" },
    { id: "vi", vi: "Tiếng Việt", en: "VI" },
    { id: "en", vi: "English", en: "EN" },
  ];

  return (
    <section className="space-y-3 rounded-2xl border border-[#DCE2DB] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F1EA] text-[#24613A]">
            <Link2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#1F241E]">
              {isEn
                ? "Test link generator (Dev & Share)"
                : "Tạo link thử nghiệm (Dev & Chia sẻ)"}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[#525B50]">
              {isEn
                ? "Create and copy paired test & share links with optional scenario parameters."
                : "Tạo nhanh và sao chép cặp link thử nghiệm (Dev) & link chia sẻ kèm chế độ mở sẵn."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditingBases((v) => !v)}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE2DB] bg-[#F5F7F5] px-2.5 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA]"
        >
          <Sliders className="h-3.5 w-3.5 text-[#24613A]" />
          <span>{isEn ? "Base URLs" : "Chỉnh URL gốc"}</span>
        </button>
      </div>

      {/* Scenario + initial language controls */}
      <div className="space-y-2 rounded-xl border border-[#E3E7E2] bg-[#F5F7F5] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-[#525B50]">
            {isEn ? "Open mode:" : "Kiểu mở:"}
          </span>
          {presetOptions.map((opt) => {
            const active = preset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#24613A] bg-[#24613A] text-white"
                    : "border-[#DCE2DB] bg-white text-[#1F241E] hover:bg-[#E7F1EA]"
                }`}
              >
                {isEn ? opt.en : opt.vi}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-[#525B50]">
            {isEn ? "Language:" : "Ngôn ngữ:"}
          </span>
          {langOptions.map((opt) => {
            const active = linkLang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLinkLang(opt.id)}
                className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#24613A] bg-[#24613A] text-white"
                    : "border-[#DCE2DB] bg-white text-[#1F241E] hover:bg-[#E7F1EA]"
                }`}
              >
                {isEn ? opt.en : opt.vi}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional base URL editor */}
      {editingBases ? (
        <div className="space-y-2.5 rounded-xl border border-[#C6D8CB] bg-[#E7F1EA]/45 p-3">
          <div className="space-y-1">
            <label
              htmlFor="nx-dev-base-url"
              className="block text-[11px] font-semibold text-[#1F241E]"
            >
              {isEn ? "Dev build base URL" : "URL gốc Bản thử nghiệm (Dev)"}
            </label>
            <input
              id="nx-dev-base-url"
              type="url"
              value={devInput}
              onChange={(e) => setDevInput(e.target.value)}
              placeholder={derived.devUrl || "https://ais-dev-...run.app"}
              className="w-full rounded-lg border border-[#DCE2DB] bg-white px-3 py-2 font-mono text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="nx-shared-base-url"
              className="block text-[11px] font-semibold text-[#1F241E]"
            >
              {isEn ? "Share build base URL" : "URL gốc Bản chia sẻ"}
            </label>
            <input
              id="nx-shared-base-url"
              type="url"
              value={sharedInput}
              onChange={(e) => setSharedInput(e.target.value)}
              placeholder={derived.sharedUrl || "https://ais-pre-...run.app"}
              className="w-full rounded-lg border border-[#DCE2DB] bg-white px-3 py-2 font-mono text-xs text-[#1F241E] focus:border-[#24613A] focus:outline-none"
            />
          </div>
          {baseError ? (
            <p className="text-xs font-medium text-[#7A271C]">{baseError}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveCustomBases}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#24613A] px-3 text-xs font-semibold text-white transition hover:bg-[#1B4B2C]"
            >
              {isEn ? "Apply URLs" : "Áp dụng URL"}
            </button>
            <button
              type="button"
              onClick={handleResetAutoDetect}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DCE2DB] bg-white px-3 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isEn ? "Auto-detect" : "Tự nhận diện"}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Paired Dev + Share link rows */}
      <div className="space-y-2">
        {[
          {
            key: "dev" as const,
            label: isEn ? "Test build (Dev)" : "Bản thử nghiệm (Dev)",
            href: devLink,
          },
          {
            key: "shared" as const,
            label: isEn ? "Share build" : "Bản chia sẻ",
            href: sharedLink,
          },
        ].map((row) => (
          <div
            key={row.key}
            className="flex flex-col gap-2 rounded-xl border border-[#E3E7E2] bg-[#F5F7F5] p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#1F241E]">
                {row.label}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-[#355440]">
                {row.href || "—"}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={!row.href}
                onClick={() => void handleCopy(row.key, row.href)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE2DB] bg-white px-3 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA] disabled:opacity-50"
              >
                {copiedKey === row.key ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#24613A]" />
                    <span className="text-[#24613A]">
                      {isEn ? "Copied" : "Đã chép"}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#24613A]" />
                    <span>{isEn ? "Copy" : "Sao chép"}</span>
                  </>
                )}
              </button>
              {row.href ? (
                <a
                  href={row.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${row.label} — ${isEn ? "Open in new tab" : "Mở thẻ mới"}`}
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#DCE2DB] bg-white px-2.5 text-xs font-semibold text-[#24613A] transition hover:bg-[#E7F1EA]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {derived.detectedAiStudioPair ? (
        <p className="rounded-xl border border-[#DFC99B] bg-[#FBF4E6] px-3 py-2 text-xs leading-relaxed text-[#6E4912]">
          {isEn
            ? "Note: ais-dev links only open for the signed-in owner account; ais-pre links return 404 until you publish or share the app via AI Studio's Share/Publish panel."
            : "Lưu ý: Link ais-dev chỉ mở được khi đăng nhập tài khoản chủ sở hữu; link ais-pre sẽ báo lỗi 404 cho đến khi bạn bấm Share hoặc Publish trong AI Studio để kích hoạt quyền chia sẻ."}
        </p>
      ) : null}

      {/* Copy both formatted exactly as Dev + Share block */}
      <button
        type="button"
        disabled={!devLink && !sharedLink}
        onClick={() =>
          void handleCopy(
            "both",
            formatPairedTestLinksText({
              devLink: devLink || "—",
              sharedLink: sharedLink || "—",
              language,
            })
          )
        }
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#24613A] px-4 text-xs font-semibold text-white transition hover:bg-[#1B4B2C] disabled:opacity-50 sm:text-sm"
      >
        {copiedKey === "both" ? (
          <>
            <Check className="h-4 w-4" />
            <span>
              {isEn
                ? "Copied Dev + Share links"
                : "Đã sao chép cả 2 link thử nghiệm"}
            </span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            <span>
              {isEn
                ? "Copy both links (Dev + Share)"
                : "Sao chép cả 2 link (Dev + Chia sẻ)"}
            </span>
          </>
        )}
      </button>
    </section>
  );
}