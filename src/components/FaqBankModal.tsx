import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileJson,
  Loader2,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  downloadFaqCsv,
  downloadFaqJson,
  formatVariedOfflineAnswer,
  getCachedFaqItems,
  getLoadedShardCount,
  loadAllFaqShards,
  loadFaqIndex,
  loadFaqShard,
  searchFaqItems,
  type FaqDataset,
  type FaqIndex,
  type FaqItem,
} from "@/src/lib/faqBank";
import type { AppLanguage } from "@/src/lib/storage";
import {
  MILLION_ANGLES,
  MILLION_CONTEXTS,
  MILLION_PARTS,
  MILLION_SEASONS,
  MILLION_STAGES,
  MILLION_SYMPTOMS,
  MILLION_TOPICS,
  MILLION_TOTAL,
  MILLION_VARIETIES,
  decodeMillionIndex,
  generateMillionQaByIndex,
  getFilteredMillionItems,
  pickRandomHardMillionIndex,
  synthesizeHardQuestionAnswer,
  type MillionDimItem,
  type MillionFilters,
  type MillionQaItem,
} from "@/src/shared/millionQa";
import type { UnifiedKnowledgeEntry } from "@/src/shared/knowledgeCore";
import { searchUnifiedKnowledgeEntries } from "@/src/lib/localAiEngine";

interface FaqBankModalProps {
  open: boolean;
  language: AppLanguage;
  devModeActive?: boolean;
  onClose: () => void;
  onSelectQuestion: (question: string, answer: string) => void;
}

type BankFocus = "all" | "guides" | "base" | "scenarios";

const SCENARIO_PAGE_SIZE = 20;
const BASE_PREVIEW_LIMIT = 24;

function DimensionSelect({
  id,
  label,
  value,
  items,
  isEn,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  items: readonly MillionDimItem[];
  isEn: boolean;
  onChange: (next: number | null) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-[11px] font-medium text-[#525B50]">
        {label}
      </span>
      <select
        id={id}
        value={value === null ? "" : String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          onChange(raw === "" ? null : Number(raw));
        }}
        className="min-h-[42px] w-full min-w-0 rounded-lg border border-[#CFC4AE] bg-white px-2.5 py-1.5 text-base font-medium leading-snug text-[#1F241E] focus:border-[#24613A] focus:outline-none sm:min-h-[38px] sm:text-xs"
      >
        <option value="">{isEn ? "All (10)" : "Tất cả (10)"}</option>
        {items.map((item, idx) => (
          <option key={item.id} value={String(idx)}>
            {isEn ? item.labelEn : item.labelVi}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FaqBankModal({
  open,
  language,
  devModeActive = false,
  onClose,
  onSelectQuestion,
}: FaqBankModalProps) {
  const [focus, setFocus] = useState<BankFocus>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  // 8-dimension scenario controls (10^8 = 100,000,000 unique combinations)
  const [filters, setFilters] = useState<MillionFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [scenarioPage, setScenarioPage] = useState(0);
  const [randomCard, setRandomCard] = useState<MillionQaItem | null>(null);

  // Lazy-loaded 10,000 curated base Q&As integrated into the same view
  const [indexMeta, setIndexMeta] = useState<FaqIndex | null>(null);
  const [itemsVersion, setItemsVersion] = useState(0);
  const [baseCategory, setBaseCategory] = useState("all");
  const [baseLoading, setBaseLoading] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"csv" | "json" | null>(null);
  const [loadingProgress, setLoadingProgress] = useState<{
    loaded: number;
    total: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isEn = language === "en";
  const locale = isEn ? "en-US" : "vi-VN";
  const hasQuery = deferredQuery.trim().length > 0;

  const scrollTop = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  const ensureBaseLoaded = (targetCat: string) => {
    if (baseLoading) return;
    setBaseLoading(true);
    setBaseError(null);
    void loadFaqIndex()
      .then(async (idx) => {
        setIndexMeta(idx);
        if (targetCat === "all") {
          setLoadingProgress({
            loaded: getLoadedShardCount(),
            total: idx.categories.length,
          });
          await loadAllFaqShards((loaded, total) => {
            setLoadingProgress({ loaded, total });
          });
        } else {
          setLoadingProgress(null);
          await loadFaqShard(targetCat);
        }
        setItemsVersion((v) => v + 1);
        setBaseLoading(false);
        setLoadingProgress(null);
      })
      .catch(() => {
        setBaseError(
          isEn
            ? "Could not load the 10k curated notes right now. Core guides and question combos still work offline."
            : "Chưa tải được phần 10.000 ghi chú gốc lúc này. Tài liệu chuẩn và tổ hợp câu hỏi vẫn dùng bình thường nhé."
        );
        setBaseLoading(false);
        setLoadingProgress(null);
      });
  };

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || baseLoading || baseError) return;
    if (focus === "base" || (hasQuery && deferredQuery.trim().length >= 2)) {
      const needLoad =
        !indexMeta ||
        (baseCategory === "all"
          ? getLoadedShardCount() < indexMeta.categories.length
          : getCachedFaqItems(baseCategory).length === 0);
      if (needLoad) {
        ensureBaseLoaded(baseCategory);
      }
    }
  }, [open, focus, hasQuery, deferredQuery, baseCategory, indexMeta, baseLoading, baseError]);

  useEffect(() => {
    setScenarioPage(0);
    scrollTop();
  }, [filters, focus]);

  const activeFilterCount = useMemo(
    () =>
      Object.values(filters).filter(
        (v) => v !== undefined && v !== null && v >= 0 && v <= 9
      ).length,
    [filters]
  );

  const guideEntries = useMemo(
    () => searchUnifiedKnowledgeEntries(deferredQuery, "all"),
    [deferredQuery]
  );

  const visibleGuides = useMemo(() => {
    if (focus === "guides") return guideEntries;
    if (focus === "all") return hasQuery ? guideEntries.slice(0, 3) : guideEntries.slice(0, 2);
    return [];
  }, [focus, guideEntries, hasQuery]);

  const synthesizedPreview = useMemo(() => {
    const trimmed = deferredQuery.trim();
    if (!trimmed || focus === "guides") return null;
    return synthesizeHardQuestionAnswer(trimmed, language);
  }, [deferredQuery, focus, language]);

  const baseDataset = useMemo<FaqDataset | null>(() => {
    if (!indexMeta) return null;
    const items = getCachedFaqItems(baseCategory);
    return {
      version: indexMeta.version,
      total: indexMeta.total,
      categories: indexMeta.categories,
      items,
    };
  }, [indexMeta, baseCategory, itemsVersion]);

  const baseMatches = useMemo(() => {
    if (!baseDataset) return [];
    return searchFaqItems(baseDataset, deferredQuery, baseCategory, language);
  }, [baseDataset, deferredQuery, baseCategory, language]);

  const visibleBaseItems = useMemo(() => {
    if (focus === "base") return baseMatches.slice(0, 40);
    if (focus === "all" && hasQuery) return baseMatches.slice(0, BASE_PREVIEW_LIMIT > 6 ? 6 : BASE_PREVIEW_LIMIT);
    return [];
  }, [focus, baseMatches, hasQuery]);

  const scenarioSlice = useMemo(
    () =>
      getFilteredMillionItems(
        filters,
        scenarioPage * SCENARIO_PAGE_SIZE,
        SCENARIO_PAGE_SIZE
      ),
    [filters, scenarioPage]
  );

  const totalScenarioPages = Math.max(
    1,
    Math.ceil(scenarioSlice.total / SCENARIO_PAGE_SIZE)
  );

  const showScenarios =
    (focus === "all" || focus === "scenarios") &&
    !(Boolean(synthesizedPreview?.isOutOfScope) && activeFilterCount === 0 && !randomCard);

  if (!open) return null;

  const updateFilter = (key: keyof MillionFilters, next: number | null) => {
    setRandomCard(null);
    setFilters((prev) => {
      if (next === null) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: next };
    });
  };

  const handleReset = () => {
    setQuery("");
    setFilters({});
    setRandomCard(null);
    setScenarioPage(0);
    setFiltersOpen(false);
    scrollTop();
  };

  const handleRandomScenario = () => {
    const idx = pickRandomHardMillionIndex();
    setRandomCard(generateMillionQaByIndex(idx));
    setQuery("");
    setFiltersOpen(false);
    scrollTop();
  };

  const handleApplySynthFilters = () => {
    if (!synthesizedPreview || synthesizedPreview.isOutOfScope) return;
    const coords = decodeMillionIndex(synthesizedPreview.matchedIndex);
    setRandomCard(null);
    setFilters({
      topic: coords.topic,
      symptom: coords.symptom,
      stage: coords.stage,
      angle: coords.angle,
    });
    setFocus("scenarios");
    setFiltersOpen(false);
    scrollTop();
  };

  const handlePickGuide = (entry: UnifiedKnowledgeEntry) => {
    const q = isEn
      ? `Can you share practical notes on ${entry.titleEn}?`
      : `Bạn chia sẻ ngắn gọn giúp tôi về ${entry.titleVi} nhé?`;
    const a = isEn
      ? `${entry.summaryEn}\n\n${entry.excerptEn}\n\nSource: ${entry.orgEn} (${entry.year})`
      : `${entry.summaryVi}\n\n${entry.excerptVi}\n\nNguồn: ${entry.orgVi} (${entry.year})`;
    onSelectQuestion(q, a);
    onClose();
  };

  const handlePickBase = (item: FaqItem) => {
    const q = isEn ? item.qEn : item.qVi;
    const rawA = isEn ? item.aEn : item.aVi;
    onSelectQuestion(q, formatVariedOfflineAnswer(rawA, language));
    onClose();
  };

  const handlePickScenario = (item: MillionQaItem) => {
    onSelectQuestion(isEn ? item.qEn : item.qVi, isEn ? item.aEn : item.aVi);
    onClose();
  };

  const handlePickSynthesized = () => {
    if (!synthesizedPreview) return;
    onSelectQuestion(
      isEn ? synthesizedPreview.qEn : synthesizedPreview.qVi,
      isEn ? synthesizedPreview.aEn : synthesizedPreview.aVi
    );
    onClose();
  };

  const handleExport = async (kind: "csv" | "json") => {
    if (exporting) return;
    setExporting(kind);
    setBaseError(null);
    try {
      const idx = indexMeta ?? (await loadFaqIndex());
      setIndexMeta(idx);
      setLoadingProgress({
        loaded: getLoadedShardCount(),
        total: idx.categories.length,
      });
      const fullDataset = await loadAllFaqShards((loaded, total) => {
        setLoadingProgress({ loaded, total });
      });
      setItemsVersion((v) => v + 1);
      if (kind === "csv") downloadFaqCsv(fullDataset);
      else downloadFaqJson(fullDataset);
    } catch {
      setBaseError(
        isEn
          ? "Could not finish exporting the 10k base notes. Please retry."
          : "Chưa xuất đủ 10.000 ghi chú gốc. Bạn thử lại nhé."
      );
    } finally {
      setExporting(null);
      setLoadingProgress(null);
    }
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    inputRef.current?.blur();
    scrollTop();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-end overflow-hidden bg-[#1F241E]/40 p-0 sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Question Combos" : "Tổ hợp câu hỏi"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[94dvh] max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[#E3E7E2] bg-[#F5F7F5] shadow-2xl sm:h-full sm:max-h-none sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0 lg:max-w-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E3E7E2] bg-white px-3 py-2.5 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F1EA] text-[#24613A] sm:h-11 sm:w-11 sm:rounded-2xl">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-serif text-base font-semibold leading-tight text-[#1F241E] sm:text-xl">
                {isEn ? "Question Combos" : "Tổ hợp câu hỏi"}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[#525B50]">
                {isEn
                  ? "Core guides, 10k notes, and compact offline Q&A combos."
                  : "Tài liệu chuẩn, 10.000 câu gốc và tổ hợp hỏi đáp offline gọn nhẹ."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Đóng"}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E4DCCB] bg-[#FBF8F1] text-[#1F241E] transition hover:bg-[#F3EDE0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Single unified search & compact filter controls */}
        <div className="shrink-0 space-y-2.5 border-b border-[#E3E7E2] bg-white px-3 py-2.5 sm:px-5 sm:py-3">
          <form onSubmit={handleSubmitSearch} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7366]" />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (randomCard) setRandomCard(null);
              }}
              placeholder={
                isEn
                  ? "Search guides, 10k notes & question combos..."
                  : "Tìm trong tài liệu, 10k gốc & tổ hợp câu hỏi..."
              }
              className="min-h-[44px] w-full rounded-xl border border-[#CFC4AE] bg-white pl-9 pr-11 text-base text-[#1F241E] placeholder:text-sm placeholder:text-[#7A7E75] focus:border-[#24613A] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  scrollTop();
                }}
                aria-label={isEn ? "Clear search" : "Xóa tìm kiếm"}
                className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#525B50] hover:bg-[#F3EDE0]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </form>

          {/* Compact focus selector + random + 8D scenario toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", vi: "Tất cả", en: "All" },
                  { id: "guides", vi: "Tài liệu", en: "Guides" },
                  { id: "base", vi: "10k gốc", en: "10k notes" },
                  { id: "scenarios", vi: "Tổ hợp", en: "Combos" },
                ] as const
              ).map((item) => {
                const active = focus === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFocus(item.id)}
                    className={`min-h-[38px] rounded-lg px-2.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#24613A] text-white"
                        : "bg-[#F0F2F0] text-[#2F372E] hover:bg-[#E7F1EA]"
                    }`}
                  >
                    {isEn ? item.en : item.vi}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {showScenarios ? (
                <button
                  type="button"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                    filtersOpen || activeFilterCount > 0
                      ? "border-[#24613A] bg-[#E7F1EA] text-[#1B4B2C]"
                      : "border-[#CFC4AE] bg-white text-[#1F241E] hover:bg-[#F3EDE0]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isEn
                      ? `8D Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}`
                      : `Bộ lọc 8 chiều${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}`}
                  </span>
                  {filtersOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleRandomScenario}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#C6D8CB] bg-[#E7F1EA] px-2.5 text-xs font-semibold text-[#1B4B2C] transition hover:border-[#24613A]"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0" />
                <span>{isEn ? "Surprise me" : "Gợi ý bất kỳ"}</span>
              </button>
              {activeFilterCount > 0 || query || randomCard ? (
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label={isEn ? "Reset filters" : "Đặt lại"}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#CFC4AE] bg-white px-2 text-xs font-medium text-[#1F241E] hover:bg-[#F3EDE0]"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                </button>
              ) : null}
            </div>
          </div>

          {/* 8-dimension scenario picker */}
          {showScenarios && filtersOpen ? (
            <div className="grid max-h-[42dvh] grid-cols-1 gap-2 overflow-y-auto overscroll-contain border-t border-[#E8ECE7] pt-2.5 min-[340px]:grid-cols-2 sm:max-h-none sm:grid-cols-4 sm:overflow-visible">
              <DimensionSelect
                id="m-dim-topic"
                label={isEn ? "Topic" : "Chủ đề"}
                value={filters.topic ?? null}
                items={MILLION_TOPICS}
                isEn={isEn}
                onChange={(v) => updateFilter("topic", v)}
              />
              <DimensionSelect
                id="m-dim-variety"
                label={isEn ? "Variety" : "Giống nhãn"}
                value={filters.variety ?? null}
                items={MILLION_VARIETIES}
                isEn={isEn}
                onChange={(v) => updateFilter("variety", v)}
              />
              <DimensionSelect
                id="m-dim-part"
                label={isEn ? "Plant part" : "Bộ phận"}
                value={filters.part ?? null}
                items={MILLION_PARTS}
                isEn={isEn}
                onChange={(v) => updateFilter("part", v)}
              />
              <DimensionSelect
                id="m-dim-symptom"
                label={isEn ? "Symptom" : "Dấu hiệu"}
                value={filters.symptom ?? null}
                items={MILLION_SYMPTOMS}
                isEn={isEn}
                onChange={(v) => updateFilter("symptom", v)}
              />
              <DimensionSelect
                id="m-dim-season"
                label={isEn ? "Weather" : "Thời tiết"}
                value={filters.season ?? null}
                items={MILLION_SEASONS}
                isEn={isEn}
                onChange={(v) => updateFilter("season", v)}
              />
              <DimensionSelect
                id="m-dim-stage"
                label={isEn ? "Growth stage" : "Giai đoạn"}
                value={filters.stage ?? null}
                items={MILLION_STAGES}
                isEn={isEn}
                onChange={(v) => updateFilter("stage", v)}
              />
              <DimensionSelect
                id="m-dim-context"
                label={isEn ? "Orchard context" : "Điều kiện vườn"}
                value={filters.context ?? null}
                items={MILLION_CONTEXTS}
                isEn={isEn}
                onChange={(v) => updateFilter("context", v)}
              />
              <DimensionSelect
                id="m-dim-angle"
                label={isEn ? "Question angle" : "Góc hỏi"}
                value={filters.angle ?? null}
                items={MILLION_ANGLES}
                isEn={isEn}
                onChange={(v) => updateFilter("angle", v)}
              />
            </div>
          ) : null}

          {/* Plain typographic summary line (zero pill badges, hides huge 100M counter) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525B50]">
            <span className="tabular-nums">
              {activeFilterCount > 0 || hasQuery
                ? isEn
                  ? `${scenarioSlice.total.toLocaleString(locale)} matching combos offline`
                  : `${scenarioSlice.total.toLocaleString(locale)} tổ hợp khớp sẵn sàng offline`
                : isEn
                  ? "Compact question combos ready offline"
                  : "Tổ hợp câu hỏi luôn sẵn sàng offline"}
            </span>
            {devModeActive ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(exporting)}
                  onClick={() => void handleExport("csv")}
                  className="inline-flex items-center gap-1 font-medium text-[#24613A] underline-offset-2 hover:underline disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exporting === "csv" ? "…" : "CSV 10k"}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exporting)}
                  onClick={() => void handleExport("json")}
                  className="inline-flex items-center gap-1 font-medium text-[#24613A] underline-offset-2 hover:underline disabled:opacity-50"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  <span>{exporting === "json" ? "…" : "JSON 10k"}</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Unified scrollable results body */}
        <div
          ref={scrollRef}
          className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4"
        >
          <div className="space-y-4 pb-6">
            {/* Live conversational answer preview when user types */}
            {synthesizedPreview ? (
              <article className="rounded-2xl border border-[#24613A] bg-[#E7F1EA]/70 p-3.5 sm:p-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4B2C]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? "Conversational reply preview"
                        : "Gợi ý trả lời tự nhiên"}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#355440]">
                    {isEn
                      ? synthesizedPreview.confidenceLabelEn
                      : synthesizedPreview.confidenceLabelVi}
                    {" · "}
                    <span className="font-mono tabular-nums">
                      #{synthesizedPreview.id.replace("SYNTH-", "")}
                    </span>
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#1F241E]">
                  {isEn ? synthesizedPreview.aEn : synthesizedPreview.aVi}
                </p>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {!synthesizedPreview.isOutOfScope ? (
                    <button
                      type="button"
                      onClick={handleApplySynthFilters}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#24613A] bg-white px-3 text-xs font-semibold text-[#1B4B2C] transition hover:bg-[#F5F7F5]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {isEn ? "Explore similar" : "Xem tình huống tương tự"}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handlePickSynthesized}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#24613A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1B4B2C]"
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isEn ? "Send to chat" : "Đưa vào cuộc chat"}
                    </span>
                  </button>
                </div>
              </article>
            ) : null}

            {/* Spotlight random scenario */}
            {randomCard ? (
              <article className="rounded-2xl border border-[#D9A760] bg-[#FBF0DF]/70 p-3.5 sm:p-4">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs text-[#8A3F06]">
                  <span className="font-semibold">
                    {isEn ? "Random scenario" : "Tình huống gợi ý"} ·{" "}
                    <span className="font-mono tabular-nums">{randomCard.id}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRandomScenario}
                    className="font-semibold underline underline-offset-2 hover:text-[#5F2C04]"
                  >
                    {isEn ? "Another" : "Đổi câu khác"}
                  </button>
                </div>
                <p className="text-sm font-semibold leading-snug text-[#1F241E]">
                  {isEn ? randomCard.qEn : randomCard.qVi}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#3B3328]">
                  {isEn ? randomCard.aEn : randomCard.aVi}
                </p>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handlePickScenario(randomCard)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#8A3F06] px-3.5 text-xs font-semibold text-white hover:bg-[#6E3205]"
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" />
                    <span>{isEn ? "Send to chat" : "Gửi vào chat"}</span>
                  </button>
                </div>
              </article>
            ) : null}

            {/* Verified core guides section */}
            {visibleGuides.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-[#525B50] uppercase">
                  {isEn ? "Verified reference guides" : "Tài liệu tham khảo chuẩn"}
                </h3>
                <div className="divide-y divide-[#E3E7E2] overflow-hidden rounded-2xl border border-[#DCE2DB] bg-white">
                  {visibleGuides.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handlePickGuide(entry)}
                      className="flex w-full items-start justify-between gap-3 p-3.5 text-left transition hover:bg-[#E7F1EA]/40"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] text-[#525B50]">
                          {isEn ? entry.orgEn : entry.orgVi} · {entry.year}
                        </div>
                        <div className="font-serif text-sm font-semibold leading-snug text-[#1F241E] sm:text-base">
                          {isEn ? entry.titleEn : entry.titleVi}
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#525B50]">
                          {isEn ? entry.summaryEn : entry.summaryVi}
                        </p>
                      </div>
                      <Send className="mt-1 h-4 w-4 shrink-0 text-[#24613A]" />
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {/* 10k curated base notes section */}
            {focus === "base" || (focus === "all" && hasQuery) ? (
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-[#525B50] uppercase">
                    {isEn ? "Curated 10k base notes" : "10.000 ghi chú gốc"}
                  </h3>
                  {focus === "base" && indexMeta ? (
                    <select
                      aria-label={isEn ? "Base topic" : "Chủ đề 10k gốc"}
                      value={baseCategory}
                      onChange={(e) => setBaseCategory(e.target.value)}
                      className="min-h-[36px] rounded-lg border border-[#CFC4AE] bg-white px-2 text-xs font-medium text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                    >
                      <option value="all">
                        {isEn ? "All topics" : "Tất cả chủ đề"}
                      </option>
                      {indexMeta.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {isEn ? cat.labelEn : cat.labelVi}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>

                {baseLoading ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#DCE2DB] bg-white px-4 py-3 text-xs text-[#525B50]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                    <span>
                      {loadingProgress
                        ? isEn
                          ? `Loading base notes (${loadingProgress.loaded}/${loadingProgress.total})…`
                          : `Đang nạp ghi chú gốc (${loadingProgress.loaded}/${loadingProgress.total})…`
                        : isEn
                          ? "Loading base notes…"
                          : "Đang nạp ghi chú gốc…"}
                    </span>
                  </div>
                ) : baseError ? (
                  <div className="flex items-start gap-2 rounded-2xl border border-[#E5C996] bg-[#FBF0DF] px-4 py-3 text-xs text-[#783808]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{baseError}</span>
                  </div>
                ) : visibleBaseItems.length > 0 ? (
                  <div className="divide-y divide-[#E3E7E2] overflow-hidden rounded-2xl border border-[#DCE2DB] bg-white">
                    {visibleBaseItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePickBase(item)}
                        className="flex w-full items-start justify-between gap-3 p-3.5 text-left transition hover:bg-[#E7F1EA]/40"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[11px] text-[#525B50] font-mono tabular-nums">
                            {item.id}
                          </div>
                          <div className="text-sm font-semibold leading-snug text-[#1F241E]">
                            {isEn ? item.qEn : item.qVi}
                          </div>
                          <p className="line-clamp-2 text-xs leading-relaxed text-[#525B50]">
                            {isEn ? item.aEn : item.aVi}
                          </p>
                        </div>
                        <Send className="mt-1 h-4 w-4 shrink-0 text-[#24613A]" />
                      </button>
                    ))}
                  </div>
                ) : focus === "base" ? (
                  <p className="rounded-2xl border border-[#DCE2DB] bg-white px-4 py-6 text-center text-xs text-[#525B50]">
                    {isEn
                      ? "No curated notes matched this search. Try a shorter keyword or browse question combos."
                      : "Chưa thấy ghi chú khớp từ khóa này. Bạn thử gõ ngắn hơn hoặc xem phần tổ hợp câu hỏi nhé."}
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* Question combos section */}
            {showScenarios ? (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-[#525B50] uppercase">
                  {isEn
                    ? "Suggested question combos"
                    : "Tổ hợp câu hỏi gợi ý"}
                </h3>
                <div className="divide-y divide-[#E3E7E2] overflow-hidden rounded-2xl border border-[#DCE2DB] bg-white">
                  {scenarioSlice.items.map((item) => {
                    const tags = isEn ? item.tagsEn : item.tagsVi;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePickScenario(item)}
                        className="group flex w-full items-start justify-between gap-3 p-3.5 text-left transition hover:bg-[#E7F1EA]/40"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[11px] leading-snug text-[#525B50]">
                            <span className="font-mono font-semibold text-[#24613A] tabular-nums">
                              {item.id}
                            </span>
                            {" · "}
                            {tags.slice(1, 5).join(" · ")}
                          </div>
                          <div className="text-sm font-semibold leading-snug text-[#1F241E]">
                            {isEn ? item.qEn : item.qVi}
                          </div>
                          <p className="line-clamp-3 text-xs leading-relaxed text-[#525B50]">
                            {isEn ? item.aEn : item.aVi}
                          </p>
                        </div>
                        <Send className="mt-1 h-4 w-4 shrink-0 text-[#24613A]" />
                      </button>
                    );
                  })}
                </div>

                {totalScenarioPages > 1 ? (
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      disabled={scenarioPage === 0}
                      onClick={() => {
                        setScenarioPage((p) => Math.max(0, p - 1));
                        scrollTop();
                      }}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[#CFC4AE] bg-white px-3 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA] disabled:opacity-45"
                    >
                      <ChevronLeft className="h-4 w-4 shrink-0" />
                      <span>{isEn ? "Prev" : "Trước"}</span>
                    </button>
                    <span className="truncate text-xs font-medium text-[#525B50] tabular-nums">
                      {isEn
                        ? `Page ${(scenarioPage + 1).toLocaleString(locale)} / ${totalScenarioPages.toLocaleString(locale)}`
                        : `${(scenarioPage + 1).toLocaleString(locale)} / ${totalScenarioPages.toLocaleString(locale)}`}
                    </span>
                    <button
                      type="button"
                      disabled={scenarioPage + 1 >= totalScenarioPages}
                      onClick={() => {
                        setScenarioPage((p) =>
                          Math.min(totalScenarioPages - 1, p + 1)
                        );
                        scrollTop();
                      }}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[#CFC4AE] bg-white px-3 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA] disabled:opacity-45"
                    >
                      <span>{isEn ? "Next" : "Sau"}</span>
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}