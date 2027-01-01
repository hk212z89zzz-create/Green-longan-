import { useMemo, useState } from "react";
import {
  ArrowLeft,
  MessageSquareText,
  NotebookPen,
  Search,
  Sprout,
} from "lucide-react";
import {
  LONGAN_CULTIVARS,
  type BroomRiskTier,
  type CultivarRegionGroup,
  type LonganCultivarProfile,
} from "@/src/shared/longanJournal";
import { stripDiacritics } from "@/src/shared/textUtils";
import type { AppLanguage } from "@/src/lib/storage";

interface VarietiesPageProps {
  language: AppLanguage;
  onAskAboutCultivar: (cultivar: LonganCultivarProfile) => void;
  onLogCultivarInOrchard: (cultivar: LonganCultivarProfile) => void;
}

const REGION_FILTERS: readonly {
  id: CultivarRegionGroup;
  labelVi: string;
  labelEn: string;
}[] = [
  { id: "all", labelVi: "Tất cả (10)", labelEn: "All (10)" },
  { id: "north", labelVi: "Miền Bắc", labelEn: "Northern" },
  { id: "south", labelVi: "ĐBSCL", labelEn: "Mekong Delta" },
  { id: "off_season", labelVi: "Rải vụ / Tây Bắc", labelEn: "Off-season" },
];

function getRiskLabel(
  tier: BroomRiskTier,
  isEn: boolean
): { text: string; toneClass: string } {
  if (tier === "high") {
    return {
      text: isEn ? "High broom vigilance" : "Cần theo dõi chặt chổi rồng",
      toneClass: "text-[#A63A2B]",
    };
  }
  if (tier === "lower_observation") {
    return {
      text: isEn ? "Lower observed severity" : "Ít ghi nhận nhiễm nặng hơn",
      toneClass: "text-[#24613A]",
    };
  }
  return {
    text: isEn ? "Standard flush monitoring" : "Theo dõi định kỳ theo đợt đọt",
    toneClass: "text-[#B45309]",
  };
}

export function VarietiesPage({
  language,
  onAskAboutCultivar,
  onLogCultivarInOrchard,
}: VarietiesPageProps) {
  const isEn = language === "en";
  const [regionFilter, setRegionFilter] = useState<CultivarRegionGroup>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCode, setSelectedCode] = useState<string>(
    LONGAN_CULTIVARS[0]?.code ?? "HY"
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const filteredCultivars = useMemo(() => {
    const cleanQuery = stripDiacritics(searchQuery.trim().toLowerCase());
    return LONGAN_CULTIVARS.filter((item) => {
      if (regionFilter !== "all" && item.regionGroup !== regionFilter) {
        return false;
      }
      if (!cleanQuery) return true;
      const haystack = stripDiacritics(
        `${item.code} ${item.nameVi} ${item.nameEn} ${item.aliasVi} ${item.aliasEn} ${item.originVi} ${item.originEn}`.toLowerCase()
      );
      return haystack.includes(cleanQuery);
    });
  }, [regionFilter, searchQuery]);

  const activeCultivar =
    filteredCultivars.find((c) => c.code === selectedCode) ??
    filteredCultivars[0] ??
    LONGAN_CULTIVARS[0];

  const handleSelectCultivar = (code: string) => {
    setSelectedCode(code);
    setMobileDetailOpen(true);
  };

  return (
    <div className="nx-scroll-touch flex-1 overflow-y-auto bg-[#FBF8F1]/45">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Editorial Journal Chapter Lead */}
        <div className="border-b border-[#E4DCCB] pb-5">
          <p className="text-xs font-medium tracking-wider text-[#525B50]">
            {isEn
              ? "Dimocarpus longan · Field Cultivar Ledger"
              : "Dimocarpus longan · Hồ sơ giống nhãn phổ biến"}
          </p>
          <div className="mt-1.5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="headline-balance font-serif text-2xl font-semibold tracking-tight text-[#1F241E] sm:text-3xl">
                {isEn
                  ? "Longan Varieties & Botanical Traits"
                  : "Đặc điểm các giống nhãn trồng phổ biến"}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#3D463C] sm:text-base">
                {isEn
                  ? "Compare leaf shape, fruit quality, harvest window, and witches' broom susceptibility across major Northern and Mekong Delta cultivars."
                  : "Tra cứu hình thái lá, đặc điểm cùi quả, mùa thu hoạch và lưu ý phòng bệnh chổi rồng cho từng giống nhãn tại Việt Nam."}
              </p>
            </div>

            {/* Search Input */}
            <label className="relative block w-full shrink-0 lg:w-80">
              <span className="sr-only">
                {isEn ? "Search cultivars" : "Tìm giống nhãn"}
              </span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B756A]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Search name, code, region..."
                    : "Tìm tên, mã (HC, DP)..."
                }
                className="min-h-[42px] w-full rounded-lg border border-[#E4DCCB] bg-white pl-9 pr-3 text-sm text-[#1F241E] placeholder:text-[#7A8478] focus:border-[#24613A] focus:outline-none"
              />
            </label>
          </div>

          {/* Interactive Region Filter Tabs */}
          <div
            role="tablist"
            aria-label={isEn ? "Filter by growing region" : "Lọc theo vùng trồng"}
            className="mt-4 flex flex-wrap items-center gap-1.5"
          >
            {REGION_FILTERS.map((tab) => {
              const active = tab.id === regionFilter;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRegionFilter(tab.id)}
                  className={`min-h-[42px] rounded-md px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#24613A] text-white"
                      : "border border-[#E4DCCB] bg-white text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
                  }`}
                >
                  {isEn ? tab.labelEn : tab.labelVi}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Journal Index + Dossier Page */}
        {filteredCultivars.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#E4DCCB] bg-white p-8 text-center">
            <Sprout className="mx-auto h-7 w-7 text-[#6B756A]" />
            <p className="mt-2 font-serif text-lg font-medium text-[#1F241E]">
              {isEn
                ? "No matching longan cultivar found"
                : "Không tìm thấy giống nhãn phù hợp"}
            </p>
            <p className="mt-1 text-sm text-[#525B50]">
              {isEn
                ? "Try clearing the search box or switching to All regions."
                : "Bạn thử xóa từ khóa tìm kiếm hoặc chọn mục Tất cả nhé."}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setRegionFilter("all");
              }}
              className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] px-4 py-2 text-xs font-semibold text-[#1F241E] hover:bg-[#F3EDE0]"
            >
              {isEn ? "Reset filter" : "Xem lại toàn bộ"}
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
            {/* Left Ledger List (Hidden on mobile when reading a cultivar dossier) */}
            <div
              className={`rounded-xl border border-[#E4DCCB] bg-white ${
                mobileDetailOpen ? "hidden lg:block" : "block"
              }`}
            >
              <div className="border-b border-[#E4DCCB] px-4 py-2.5 text-xs font-semibold text-[#525B50]">
                {isEn
                  ? `${filteredCultivars.length} recorded cultivars`
                  : `${filteredCultivars.length} giống trong sổ tay`}
              </div>
              <div className="divide-y divide-[#E4DCCB]">
                {filteredCultivars.map((item, idx) => {
                  const selected = item.code === activeCultivar?.code;
                  const risk = getRiskLabel(item.broomSusceptibility, isEn);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => handleSelectCultivar(item.code)}
                      className={`flex min-h-[60px] w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                        selected
                          ? "bg-[#E7F1EA]/65 text-[#1F241E]"
                          : "bg-white text-[#1F241E] hover:bg-[#FBF8F1]"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-serif text-base font-semibold text-[#1F241E]">
                          {isEn ? item.nameEn : item.nameVi}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-[#6B756A] tabular-nums">
                          {String(idx + 1).padStart(2, "0")} · {item.code}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525B50]">
                        <span>{isEn ? item.originEn : item.originVi}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.brixRange}</span>
                        <span aria-hidden="true">·</span>
                        <span className={risk.toneClass}>{risk.text}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Cultivar Botanical Dossier Sheet */}
            {activeCultivar ? (
              <article
                className={`rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-7 ${
                  mobileDetailOpen ? "block" : "hidden lg:block"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMobileDetailOpen(false)}
                  className="mb-4 inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[#24613A] hover:underline lg:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>
                    {isEn ? "Back to cultivar list" : "Quay lại danh sách giống"}
                  </span>
                </button>

                {/* Cultivar Masthead */}
                <div className="border-b border-[#E4DCCB] pb-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525B50]">
                    <span className="font-mono font-semibold text-[#24613A]">
                      {activeCultivar.code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isEn ? activeCultivar.aliasEn : activeCultivar.aliasVi}
                    </span>
                    {activeCultivar.stemCode ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {isEn
                            ? `STEM Dataset Code ${activeCultivar.stemCode}`
                            : `Mã quy chuẩn STEM ${activeCultivar.stemCode}`}
                        </span>
                      </>
                    ) : null}
                  </div>

                  <h3 className="headline-balance mt-2 font-serif text-2xl font-semibold text-[#1F241E] sm:text-3xl">
                    {isEn ? activeCultivar.nameEn : activeCultivar.nameVi}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525B50]">
                    <span>
                      {isEn ? "Origin:" : "Vùng trồng:"}{" "}
                      <strong className="font-semibold text-[#1F241E]">
                        {isEn
                          ? activeCultivar.originEn
                          : activeCultivar.originVi}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isEn ? "Harvest:" : "Mùa thu hoạch:"}{" "}
                      <strong className="font-semibold text-[#1F241E]">
                        {isEn
                          ? activeCultivar.harvestWindowEn
                          : activeCultivar.harvestWindowVi}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {isEn ? "Sweetness:" : "Độ ngọt:"}{" "}
                      <strong className="font-semibold text-[#1F241E]">
                        {activeCultivar.brixRange}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Definition Ledger Rows */}
                <dl className="divide-y divide-[#E4DCCB]">
                  <div className="py-4 sm:grid sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-4">
                    <dt className="text-xs font-semibold tracking-wide text-[#525B50]">
                      {isEn ? "Leaves & Canopy" : "Đặc điểm lá & tán"}
                    </dt>
                    <dd className="mt-1 text-[15px] leading-relaxed text-[#1F241E] sm:mt-0 sm:text-base">
                      {isEn
                        ? activeCultivar.leafAndCanopyEn
                        : activeCultivar.leafAndCanopyVi}
                    </dd>
                  </div>

                  <div className="py-4 sm:grid sm:grid-cols-[175px_minmax(0,1fr)] sm:gap-4">
                    <dt className="text-sm font-semibold text-[#525B50]">
                      {isEn ? "Fruit & Aril" : "Quả & chất lượng cùi"}
                    </dt>
                    <dd className="mt-1 text-[15px] leading-relaxed text-[#1F241E] sm:mt-0 sm:text-base">
                      {isEn
                        ? activeCultivar.fruitTraitsEn
                        : activeCultivar.fruitTraitsVi}
                    </dd>
                  </div>

                  <div className="py-4 sm:grid sm:grid-cols-[175px_minmax(0,1fr)] sm:gap-4">
                    <dt className="text-sm font-semibold text-[#525B50]">
                      {isEn ? "Witches' Broom Note" : "Lưu ý bệnh chổi rồng"}
                    </dt>
                    <dd className="mt-1 space-y-1 sm:mt-0">
                      <p
                        className={`text-sm font-semibold ${
                          getRiskLabel(
                            activeCultivar.broomSusceptibility,
                            isEn
                          ).toneClass
                        }`}
                      >
                        {
                          getRiskLabel(
                            activeCultivar.broomSusceptibility,
                            isEn
                          ).text
                        }
                      </p>
                      <p className="text-[15px] leading-relaxed text-[#1F241E] sm:text-base">
                        {isEn
                          ? activeCultivar.broomNoteEn
                          : activeCultivar.broomNoteVi}
                      </p>
                    </dd>
                  </div>

                  <div className="py-4 sm:grid sm:grid-cols-[175px_minmax(0,1fr)] sm:gap-4">
                    <dt className="text-sm font-semibold text-[#525B50]">
                      {isEn ? "Care Focus" : "Trọng tâm chăm sóc"}
                    </dt>
                    <dd className="mt-1 text-[15px] leading-relaxed text-[#1F241E] sm:mt-0 sm:text-base">
                      {isEn
                        ? activeCultivar.careFocusEn
                        : activeCultivar.careFocusVi}
                    </dd>
                  </div>
                </dl>

                {/* Direct Field Journal Actions (Notebook primary, AI supportive) */}
                <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-[#E4DCCB] pt-5">
                  <button
                    type="button"
                    onClick={() => onLogCultivarInOrchard(activeCultivar)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#24613A] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#1B4B2C]"
                  >
                    <NotebookPen className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">
                      {isEn
                        ? "Add tree note in Logbook"
                        : "Ghi cây này vào Sổ vườn"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onAskAboutCultivar(activeCultivar)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] px-4 py-2.5 text-[15px] font-medium text-[#1F241E] transition-colors hover:bg-[#F3EDE0]"
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0 text-[#24613A]" />
                    <span className="whitespace-nowrap">
                      {isEn
                        ? "Ask AI helper (optional)"
                        : "Hỏi thêm trợ lý (hỗ trợ)"}
                    </span>
                  </button>
                </div>
              </article>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
