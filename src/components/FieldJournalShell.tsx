import type { ReactNode } from "react";
import {
  BookOpen,
  CalendarDays,
  Camera,
  ClipboardCheck,
  CloudSun,
  FlaskConical,
  Flag,
  GraduationCap,
  HelpCircle,
  Info,
  Leaf,
  MessageSquareText,
  NotebookPen,
  PanelLeftOpen,
  Sprout,
} from "lucide-react";
import { useDevTapTrigger } from "@/src/components/NavShell";
import { PWAInstallButton } from "@/src/components/PWAInstallButton";
import type { AppLanguage } from "@/src/lib/storage";

export type NotebookTabId =
  | "varieties"
  | "care"
  | "witches_broom"
  | "orchard_log"
  | "chat"
  | "awareness"
  | "about";

interface TabDefinition {
  readonly id: NotebookTabId;
  readonly index: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly shortVi: string;
  readonly shortEn: string;
  readonly chapterVi: string;
  readonly chapterEn: string;
  readonly Icon: typeof Sprout;
}

export const NOTEBOOK_TABS: readonly TabDefinition[] = [
  {
    id: "varieties",
    index: "01",
    labelVi: "Giống nhãn",
    labelEn: "Cultivars",
    shortVi: "Giống",
    shortEn: "Varieties",
    chapterVi: "01. Hồ sơ các giống nhãn",
    chapterEn: "01. Longan Cultivar Profiles",
    Icon: Sprout,
  },
  {
    id: "care",
    index: "02",
    labelVi: "Lịch chăm sóc",
    labelEn: "Care Calendar",
    shortVi: "Chăm sóc",
    shortEn: "Care",
    chapterVi: "02. Lịch chăm sóc & ra hoa theo mùa",
    chapterEn: "02. Seasonal Care & Flowering",
    Icon: CalendarDays,
  },
  {
    id: "witches_broom",
    index: "03",
    labelVi: "Bệnh chổi rồng",
    labelEn: "Witches' Broom",
    shortVi: "Chổi rồng",
    shortEn: "Broom",
    chapterVi: "03. Đối chiếu triệu chứng chổi rồng",
    chapterEn: "03. Witches' Broom Field Comparison",
    Icon: Leaf,
  },
  {
    id: "orchard_log",
    index: "04",
    labelVi: "Sổ vườn cá nhân",
    labelEn: "Orchard Logbook",
    shortVi: "Sổ vườn",
    shortEn: "Logbook",
    chapterVi: "04. Sổ ghi chép vườn nhãn",
    chapterEn: "04. Personal Orchard Logbook",
    Icon: NotebookPen,
  },
  {
    id: "chat",
    index: "05",
    labelVi: "Trợ lý hỏi đáp (AI)",
    labelEn: "AI Helper (Optional)",
    shortVi: "Trợ lý AI",
    shortEn: "AI Help",
    chapterVi: "Hỗ trợ kèm Sổ tay · Soi lá & Hỏi đáp",
    chapterEn: "Optional Helper · Leaf Check & Q&A",
    Icon: MessageSquareText,
  },
  {
    id: "awareness",
    index: "06",
    labelVi: "Kiểm thử Đúng/Sai",
    labelEn: "True/False Lab",
    shortVi: "Đúng/Sai",
    shortEn: "Verify",
    chapterVi: "Hỗ trợ · Kiểm thử nhận thức & Đọc tệp (≤ 20 GB)",
    chapterEn: "Helper · Awareness Test & File Reader (≤ 20 GB)",
    Icon: ClipboardCheck,
  },
  {
    id: "about",
    index: "07",
    labelVi: "Giới thiệu",
    labelEn: "About",
    shortVi: "Giới thiệu",
    shortEn: "About",
    chapterVi: "Giới thiệu dự án & Link chính duy nhất",
    chapterEn: "About Nhãn Xanh & Single Main Link",
    Icon: Info,
  },
] as const;

interface FieldJournalShellProps {
  language: AppLanguage;
  activeTab: NotebookTabId;
  onSelectTab: (tab: NotebookTabId) => void;
  devModeActive: boolean;
  onLogoDevTrigger: () => void;
  onOpenDevTools: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onOpenFaq: () => void;
  onOpenSources: () => void;
  onOpenGuide: () => void;
  onOpenAbout: () => void;
  onOpenReport: () => void;
  onOpenTrainingCenter?: () => void;
  pendingReviewCount?: number;
  onOpenChatSidebar?: () => void;
  onQuickCamera?: () => void;
  activeSourceCount: number;
  hasWeatherContext: boolean;
  weatherSummaryText?: string;
  orchardNoteCount: number;
  hasPendingScanOrUnread?: boolean;
  children: ReactNode;
}

export function FieldJournalShell({
  language,
  activeTab,
  onSelectTab,
  devModeActive,
  onLogoDevTrigger,
  onOpenDevTools,
  onChangeLanguage,
  onOpenFaq,
  onOpenSources,
  onOpenGuide,
  onOpenAbout,
  onOpenReport,
  onOpenTrainingCenter,
  pendingReviewCount = 0,
  onOpenChatSidebar,
  onQuickCamera,
  activeSourceCount,
  hasWeatherContext,
  weatherSummaryText,
  orchardNoteCount,
  hasPendingScanOrUnread = false,
  children,
}: FieldJournalShellProps) {
  const isEn = language === "en";
  const { tapHint, handleLogoClick } = useDevTapTrigger(
    language,
    devModeActive,
    onLogoDevTrigger
  );
  const currentTab =
    NOTEBOOK_TABS.find((tab) => tab.id === activeTab) ?? NOTEBOOK_TABS[0];

  return (
    <div className="nx-viewport-shell flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FBF8F1] text-[#1F241E] md:flex-row">
      {/* Desktop Botanical Field Journal Spine & Paper Index Tabs */}
      <aside
        aria-label={isEn ? "Field journal index" : "Mục lục sổ tay cây nhãn"}
        className="hidden h-full w-[252px] shrink-0 flex-col justify-between border-r border-[#E4DCCB] bg-[#F3EDE0]/85 md:flex lg:w-[268px]"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Journal Spine Cover Header */}
          <div className="relative border-b border-[#E4DCCB] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleLogoClick}
                aria-label="Nhãn Xanh"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#C6D8CB] bg-[#24613A] text-white transition-colors hover:bg-[#1B4B2C]"
              >
                <Leaf className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-serif text-lg font-semibold tracking-tight text-[#1F241E] whitespace-nowrap">
                    Nhãn Xanh
                  </span>
                  {devModeActive ? (
                    <button
                      type="button"
                      onClick={onOpenDevTools}
                      className="shrink-0 rounded border border-[#C6D8CB] bg-[#E7F1EA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
                    >
                      DEV
                    </button>
                  ) : null}
                </div>
                <p className="truncate text-xs text-[#525B50]">
                  {isEn ? "Longan Field Journal" : "Sổ tay Cây Nhãn"}
                </p>
              </div>
            </div>

            {tapHint ? (
              <span
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute left-4 top-full z-40 mt-1 whitespace-nowrap rounded-md bg-[#1F241E] px-2.5 py-1 text-xs font-medium text-white"
              >
                {tapHint}
              </span>
            ) : null}
          </div>

          {/* Paper Bookmark Tabs: Sổ tay (Primary) + Trợ lý (Supportive) */}
          <nav
            aria-label={isEn ? "Journal chapters" : "Các chương sổ tay"}
            className="nx-scroll-touch flex-1 overflow-y-auto py-3.5 pl-3"
          >
            <p className="px-2.5 pb-2 text-xs font-semibold text-[#525B50]">
              {isEn ? "Main Notebook" : "Sổ tay chính"}
            </p>
            <div className="space-y-1.5">
              {NOTEBOOK_TABS.filter(
                (tab) =>
                  tab.id !== "chat" &&
                  tab.id !== "awareness" &&
                  tab.id !== "about"
              ).map((tab) => {
                const Icon = tab.Icon;
                const active = tab.id === activeTab;
                const showOrchardCount =
                  tab.id === "orchard_log" && orchardNoteCount > 0;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex min-h-[48px] w-full items-center gap-3 rounded-l-lg border py-2.5 pl-3 pr-3 text-left transition-colors ${
                      active
                        ? "-mr-px border-[#E4DCCB] border-r-white bg-white font-semibold text-[#1F241E]"
                        : "border-transparent text-[#3D463C] hover:bg-[#FBF8F1]/85 hover:text-[#1F241E]"
                    }`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 ${
                        active
                          ? "text-[#24613A]"
                          : "text-[#5D675B] group-hover:text-[#24613A]"
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate text-[15px] whitespace-nowrap">
                      <span className="mr-1.5 font-mono text-xs text-[#6B756A] tabular-nums">
                        {tab.index}
                      </span>
                      {isEn ? tab.labelEn : tab.labelVi}
                    </span>
                    {showOrchardCount ? (
                      <span className="shrink-0 text-xs font-semibold text-[#24613A] tabular-nums">
                        {orchardNoteCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Supportive Helper Section (AI & Verification clearly secondary) */}
            <div className="mt-5 border-t border-[#E4DCCB] pt-4">
              <p className="px-2.5 pb-2 text-xs font-semibold text-[#525B50]">
                {isEn ? "Supportive Tools" : "Công cụ hỗ trợ"}
              </p>
              <div className="space-y-1">
                {NOTEBOOK_TABS.filter(
                  (tab) => tab.id === "chat" || tab.id === "awareness"
                ).map((tab) => {
                  const Icon = tab.Icon;
                  const active = tab.id === activeTab;
                  const showUnreadMark =
                    tab.id === "chat" && hasPendingScanOrUnread && !active;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onSelectTab(tab.id)}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex min-h-[48px] w-full items-center gap-3 rounded-l-lg border py-2.5 pl-3 pr-3 text-left transition-colors ${
                        active
                          ? "-mr-px border-[#E4DCCB] border-r-white bg-white font-semibold text-[#1F241E]"
                          : "border-transparent text-[#3D463C] hover:bg-[#FBF8F1]/85 hover:text-[#1F241E]"
                      }`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active
                            ? "text-[#24613A]"
                            : "text-[#5D675B] group-hover:text-[#24613A]"
                        }`}
                      />
                      <span className="min-w-0 flex-1 truncate text-[15px] whitespace-nowrap">
                        {isEn ? tab.labelEn : tab.labelVi}
                      </span>
                      {showUnreadMark ? (
                        <span className="shrink-0 text-xs font-semibold text-[#24613A]">
                          {isEn ? "New" : "Mới"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Notebook Reference Links */}
            <div className="mt-4 border-t border-[#E4DCCB] pr-3 pt-4 space-y-1">
              <p className="px-2.5 pb-1 text-xs font-semibold text-[#525B50]">
                {isEn ? "Quick Reference" : "Tra cứu nhanh"}
              </p>
              <button
                type="button"
                onClick={onOpenSources}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-[#1F241E] transition-colors hover:bg-[#FBF8F1]"
              >
                <CloudSun className="h-4 w-4 shrink-0 text-[#24613A]" />
                <span className="min-w-0 flex-1 truncate">
                  {isEn ? "Sources & Weather" : "Nguồn & Thời tiết"}
                </span>
                <span className="shrink-0 text-xs font-medium text-[#525B50] tabular-nums">
                  {activeSourceCount}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenFaq}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-[#1F241E] transition-colors hover:bg-[#FBF8F1]"
              >
                <BookOpen className="h-4 w-4 shrink-0 text-[#24613A]" />
                <span className="min-w-0 flex-1 truncate">
                  {isEn ? "Offline Q&A Bank" : "Câu hỏi thường gặp"}
                </span>
              </button>

              {onOpenTrainingCenter ? (
                <button
                  type="button"
                  data-testid="sidebar-training-center-btn"
                  onClick={onOpenTrainingCenter}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-[#1F241E] transition-colors hover:bg-[#FBF8F1]"
                >
                  <GraduationCap className="h-4 w-4 shrink-0 text-[#24613A]" />
                  <span className="min-w-0 flex-1 truncate">
                    {isEn ? "AI Training Center" : "Trung tâm luyện AI"}
                  </span>
                  {pendingReviewCount > 0 ? (
                    <span className="shrink-0 text-xs font-semibold text-[#9A3412] tabular-nums">
                      {pendingReviewCount}
                    </span>
                  ) : null}
                </button>
              ) : null}

              <button
                type="button"
                onClick={onOpenAbout}
                aria-current={activeTab === "about" ? "page" : undefined}
                className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                  activeTab === "about"
                    ? "bg-[#E7F1EA] font-semibold text-[#1B4B2C]"
                    : "font-medium text-[#1B4B2C] hover:bg-[#E7F1EA]/70"
                }`}
              >
                <Info className="h-4 w-4 shrink-0 text-[#24613A]" />
                <span className="min-w-0 flex-1 truncate">
                  {isEn ? "About & Main Link" : "Giới thiệu & Link chính"}
                </span>
              </button>

              {onQuickCamera ? (
                <button
                  type="button"
                  onClick={onQuickCamera}
                  className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-[#24613A] bg-[#E7F1EA]/70 px-3 py-2 text-sm font-semibold text-[#1B4B2C] transition-colors hover:bg-[#24613A] hover:text-white"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">
                    {isEn ? "Quick Leaf Check" : "Chụp kiểm tra lá"}
                  </span>
                </button>
              ) : null}
            </div>
          </nav>
        </div>

        {/* Footer Spine Actions */}
        <div className="border-t border-[#E4DCCB] px-2 py-2.5">
          <div className="flex items-center justify-between gap-0.5">
            <button
              type="button"
              onClick={onOpenGuide}
              title={isEn ? "5-step guide" : "Hướng dẫn 5 bước"}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#525B50] hover:bg-[#FBF8F1] hover:text-[#1F241E]"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {isEn ? "Guide" : "Hướng dẫn"}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenAbout}
              title={isEn ? "About project" : "Giới thiệu"}
              aria-current={activeTab === "about" ? "page" : undefined}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium ${
                activeTab === "about"
                  ? "bg-[#E7F1EA] font-semibold text-[#1B4B2C]"
                  : "text-[#525B50] hover:bg-[#FBF8F1] hover:text-[#1F241E]"
              }`}
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {isEn ? "About" : "Giới thiệu"}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenReport}
              title={isEn ? "Feedback" : "Góp ý"}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#525B50] hover:bg-[#FBF8F1] hover:text-[#1F241E]"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {isEn ? "Report" : "Góp ý"}
              </span>
            </button>
          </div>
          {devModeActive ? (
            <button
              type="button"
              onClick={onOpenDevTools}
              className="mt-1.5 flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md border border-[#C6D8CB] bg-[#E7F1EA] px-2.5 text-xs font-semibold text-[#1B4B2C] hover:bg-[#D5E8DB]"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">
                {isEn ? "Developer Tools" : "Công cụ Dev Mode"}
              </span>
            </button>
          ) : null}
        </div>
      </aside>

      {/* Main Notebook Paper Column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
        {/* Slim 3-Zone Notebook Masthead (Mobile <= 48px, Desktop 48px) */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#E4DCCB] bg-[#FBF8F1]/90 px-2.5 sm:gap-3 sm:px-5">
          {/* Zone 1: Brand / Chapter Title */}
          <div className="relative flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleLogoClick}
              aria-label="Nhãn Xanh"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#C6D8CB] bg-[#24613A] text-white md:hidden"
            >
              <Leaf className="h-4 w-4" />
            </button>

            <h1 className="truncate font-serif text-base font-semibold text-[#1F241E] sm:text-lg">
              <span className="md:hidden">
                {activeTab === "chat" ||
                activeTab === "awareness" ||
                activeTab === "about"
                  ? isEn
                    ? currentTab?.shortEn
                    : currentTab?.shortVi
                  : isEn
                    ? currentTab?.labelEn
                    : currentTab?.labelVi}
              </span>
              <span className="hidden md:inline">
                {isEn ? currentTab?.chapterEn : currentTab?.chapterVi}
              </span>
            </h1>

            {devModeActive ? (
              <button
                type="button"
                onClick={onOpenDevTools}
                className="shrink-0 rounded border border-[#C6D8CB] bg-[#E7F1EA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B4B2C] md:hidden"
              >
                DEV
              </button>
            ) : null}

            {tapHint ? (
              <span
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute left-0 top-full z-40 mt-1 whitespace-nowrap rounded-md bg-[#1F241E] px-2.5 py-1 text-xs font-medium text-white md:hidden"
              >
                {tapHint}
              </span>
            ) : null}
          </div>

          {/* Zone 2: Quiet Context Metadata (Weather / Sources) */}
          <div className="hidden min-w-0 items-center gap-2 text-xs text-[#525B50] lg:flex">
            <button
              type="button"
              onClick={onOpenSources}
              className="inline-flex items-center gap-1.5 truncate hover:text-[#24613A]"
            >
              <CloudSun className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
              <span className="truncate">
                {weatherSummaryText
                  ? weatherSummaryText
                  : isEn
                    ? `${activeSourceCount} references · ${hasWeatherContext ? "Weather on" : "Weather off"}`
                    : `${activeSourceCount} tài liệu · ${hasWeatherContext ? "Có thời tiết vùng" : "Chưa bật thời tiết"}`}
              </span>
            </button>
          </div>

          {/* Zone 3: Concise Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {activeTab === "chat" && onOpenChatSidebar ? (
              <button
                type="button"
                onClick={onOpenChatSidebar}
                aria-label={isEn ? "Chat threads" : "Lịch sử trò chuyện"}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4DCCB] bg-white px-2 text-xs font-medium text-[#1F241E] hover:bg-[#F3EDE0] md:hidden"
              >
                <PanelLeftOpen className="h-3.5 w-3.5 shrink-0 text-[#24613A]" />
                <span className="whitespace-nowrap">
                  {isEn ? "Threads" : "Lịch sử"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenSources}
              aria-label={isEn ? "Sources & weather" : "Nguồn & Thời tiết"}
              className={`h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E] lg:hidden ${
                activeTab === "chat" ? "hidden sm:inline-flex" : "inline-flex"
              }`}
            >
              <CloudSun className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("awareness")}
              aria-label={isEn ? "True/False Lab & File Reader" : "Kiểm thử Đúng/Sai & Đọc tệp"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md md:hidden ${
                activeTab === "awareness"
                  ? "bg-[#E7F1EA] text-[#1B4B2C]"
                  : "text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenAbout}
              aria-label={isEn ? "About & main link" : "Giới thiệu & link chính"}
              aria-current={activeTab === "about" ? "page" : undefined}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md md:hidden ${
                activeTab === "about"
                  ? "bg-[#E7F1EA] text-[#1B4B2C]"
                  : "text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
              }`}
            >
              <Info className="h-4 w-4" />
            </button>

            {onOpenTrainingCenter && activeTab !== "chat" ? (
              <button
                type="button"
                onClick={onOpenTrainingCenter}
                aria-label={
                  isEn ? "AI Training Center" : "Trung tâm luyện AI"
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E] md:hidden"
              >
                <GraduationCap className="h-4 w-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenFaq}
              aria-label={
                isEn ? "Offline Q&A bank" : "Tổ hợp câu hỏi offline"
              }
              className={`h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E] md:hidden ${
                activeTab === "chat" ? "hidden sm:inline-flex" : "inline-flex"
              }`}
            >
              <BookOpen className="h-4 w-4" />
            </button>

            <PWAInstallButton language={language} />

            <button
              type="button"
              onClick={() => onChangeLanguage(isEn ? "vi" : "en")}
              aria-label={
                isEn ? "Switch to Vietnamese" : "Chuyển sang tiếng Anh"
              }
              className="inline-flex min-h-[34px] items-center rounded-md border border-[#E4DCCB] bg-white px-2.5 text-xs font-semibold text-[#1B4B2C] hover:bg-[#E7F1EA] whitespace-nowrap shrink-0 sm:min-h-[38px] sm:px-3"
            >
              {isEn ? "EN" : "VI"}
            </button>
          </div>
        </header>

        {/* Active Journal Page Canvas */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>

        {/* Mobile Bottom Thumb-Zone Paper Tab Bar (<= 56px + safe inset) */}
        <nav
          aria-label={isEn ? "Notebook sections" : "Các trang sổ tay"}
          className="grid shrink-0 grid-cols-5 border-t border-[#E4DCCB] bg-[#FBF8F1] pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden"
        >
          {NOTEBOOK_TABS.filter(
            (tab) => tab.id !== "awareness" && tab.id !== "about"
          ).map((tab) => {
            const Icon = tab.Icon;
            const active = tab.id === activeTab;
            const showDot =
              tab.id === "chat" && hasPendingScanOrUnread && !active;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 py-1 transition-colors ${
                  active
                    ? "bg-white font-semibold text-[#24613A]"
                    : "text-[#525B50] hover:text-[#1F241E]"
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 top-0 h-[2px] bg-[#24613A]"
                  />
                ) : null}
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" />
                  {showDot ? (
                    <span
                      aria-label={isEn ? "Unread update" : "Có cập nhật mới"}
                      className="sr-only"
                    />
                  ) : null}
                </span>
                <span className="max-w-full truncate text-[11px] leading-tight whitespace-nowrap">
                  {isEn ? tab.shortEn : tab.shortVi}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
