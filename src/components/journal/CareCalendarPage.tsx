import { useState } from "react";
import {
  CheckSquare,
  CloudSun,
  MessageSquareText,
  NotebookPen,
  ShieldAlert,
} from "lucide-react";
import {
  LONGAN_CARE_STAGES,
  type CareStageGuide,
} from "@/src/shared/longanJournal";
import type { RegionWeatherSnapshot } from "@/src/shared/references";
import type { AppLanguage } from "@/src/lib/storage";

interface CareCalendarPageProps {
  language: AppLanguage;
  weather: RegionWeatherSnapshot | null;
  onOpenSources: () => void;
  onAskAboutStage: (stage: CareStageGuide) => void;
  onGoToLogbook: () => void;
}

export function CareCalendarPage({
  language,
  weather,
  onOpenSources,
  onAskAboutStage,
  onGoToLogbook,
}: CareCalendarPageProps) {
  const isEn = language === "en";
  const [selectedStageId, setSelectedStageId] = useState<string>(
    LONGAN_CARE_STAGES[0]?.id ?? "post_harvest_pruning"
  );

  const activeStage =
    LONGAN_CARE_STAGES.find((s) => s.id === selectedStageId) ??
    LONGAN_CARE_STAGES[0];

  const isElevatedWeather = weather?.riskLevel === "elevated";

  return (
    <div className="nx-scroll-touch flex-1 overflow-y-auto bg-[#FBF8F1]/45">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Chapter Header & Regional Weather Bar */}
        <div className="border-b border-[#E4DCCB] pb-5">
          <p className="text-xs font-medium tracking-wider text-[#525B50]">
            {isEn
              ? "Phenological Handbook · Safe Orchard Rhythm"
              : "Sổ tay canh tác · 5 chặng sinh trưởng cây nhãn"}
          </p>
          <div className="mt-1.5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="headline-balance font-serif text-2xl font-semibold tracking-tight text-[#1F241E] sm:text-3xl">
                {isEn
                  ? "Seasonal Care, Pruning & Flowering Calendar"
                  : "Lịch chăm sóc, tỉa cành & ra hoa theo mùa"}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#525B50] sm:text-[15px]">
                {isEn
                  ? "Follow each orchard stage with sanitary pruning and timely scouting. No chemical dosages are prescribed—always confirm outbreaks with local extension staff."
                  : "Theo dõi từng chặng sinh trưởng để cắt tỉa thông thoáng và soi sớm chồi bệnh. Sổ tay không tự kê liều thuốc hóa học — luôn hỏi cán bộ khuyến nông khi có dấu hiệu bất thường."}
              </p>
            </div>

            {/* Regional Weather Strip (Non-pill hairline box) */}
            <button
              type="button"
              onClick={onOpenSources}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-[#E4DCCB] bg-white px-4 py-2.5 text-left transition-colors hover:border-[#24613A] lg:w-auto lg:min-w-[300px]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <CloudSun className="h-5 w-5 shrink-0 text-[#24613A]" />
                <div className="min-w-0">
                  {weather ? (
                    <>
                      <p className="truncate text-xs font-semibold text-[#1F241E]">
                        {isEn ? weather.regionNameEn : weather.regionNameVi}
                        <span className="ml-1.5 font-mono tabular-nums text-[#24613A]">
                          {weather.temperatureC}°C · {weather.humidityPct}%
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-[#525B50]">
                        {isEn ? weather.noteEn : weather.noteVi}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="truncate text-xs font-semibold text-[#1F241E]">
                        {isEn
                          ? "Regional weather advisory"
                          : "Xem thời tiết vùng trồng"}
                      </p>
                      <p className="truncate text-[11px] text-[#525B50]">
                        {isEn
                          ? "Select province to pair Open-Meteo tips"
                          : "Chọn tỉnh để đối chiếu nguy cơ khô nóng"}
                      </p>
                    </>
                  )}
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold text-[#24613A] underline underline-offset-2 whitespace-nowrap">
                {isEn ? "Change" : "Chọn vùng"}
              </span>
            </button>
          </div>

          {/* 5-Stage Horizontal Selector Tabs */}
          <div
            role="tablist"
            aria-label={isEn ? "Longan care stages" : "5 chặng chăm sóc cây nhãn"}
            className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
          >
            {LONGAN_CARE_STAGES.map((stage) => {
              const active = stage.id === activeStage?.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedStageId(stage.id)}
                  className={`flex min-h-[60px] flex-col justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? "border-[#24613A] bg-[#24613A] text-white"
                      : "border-[#E4DCCB] bg-white text-[#1F241E] hover:bg-[#F3EDE0]/70"
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? "text-[#E7F1EA]" : "text-[#6B756A]"
                    }`}
                  >
                    {String(stage.order).padStart(2, "0")} ·{" "}
                    {isEn ? stage.timingEn : stage.timingVi}
                  </span>
                  <span className="mt-1 line-clamp-2 text-xs font-semibold leading-snug sm:text-[13px]">
                    {isEn ? stage.titleEn : stage.titleVi}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Care Stage Paper Folio */}
        {activeStage ? (
          <article className="mt-5 rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-7">
            <div className="border-b border-[#E4DCCB] pb-4">
              <p className="text-xs font-medium text-[#24613A]">
                {String(activeStage.order).padStart(2, "0")} /{" "}
                {isEn ? activeStage.timingEn : activeStage.timingVi}
              </p>
              <h3 className="headline-balance mt-1.5 font-serif text-2xl font-semibold text-[#1F241E] sm:text-3xl">
                {isEn ? activeStage.titleEn : activeStage.titleVi}
              </h3>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#525B50] sm:text-[15px]">
                {isEn ? activeStage.objectiveEn : activeStage.objectiveVi}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 pt-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              {/* Practical Safe Checklist */}
              <div>
                <h4 className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                  <CheckSquare className="h-4 w-4 text-[#24613A]" />
                  <span>
                    {isEn
                      ? "Recommended field actions"
                      : "Việc nên làm tại vườn ở chặng này"}
                  </span>
                </h4>
                <ol className="mt-3 divide-y divide-[#E4DCCB] border-y border-[#E4DCCB]">
                  {(isEn ? activeStage.checklistEn : activeStage.checklistVi).map(
                    (step, idx) => (
                      <li
                        key={step}
                        className="flex items-start gap-3 py-4 text-[15px] leading-relaxed text-[#1F241E] sm:text-base"
                      >
                        <span className="mt-0.5 shrink-0 font-mono text-sm font-semibold text-[#24613A] tabular-nums">
                          {String(idx + 1).padStart(2, "0")}.
                        </span>
                        <span>{step}</span>
                      </li>
                    )
                  )}
                </ol>
              </div>

              {/* Margin Notes: Safety & Weather Reminder */}
              <div className="space-y-4">
                <div className="rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] p-4">
                  <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#A63A2B]">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>
                      {isEn
                        ? "Safety & Extension Watchout"
                        : "Lưu ý an toàn & khuyến nông"}
                    </span>
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-[#1F241E]">
                    {isEn ? activeStage.watchOutEn : activeStage.watchOutVi}
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 ${
                    isElevatedWeather
                      ? "border-[#E6C99E] bg-[#FBF0DF]/70"
                      : "border-[#E4DCCB] bg-[#F3EDE0]/50"
                  }`}
                >
                  <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#8A3F06]">
                    <CloudSun className="h-4 w-4 shrink-0" />
                    <span>
                      {isEn
                        ? "Weather & Gall Mite Reminder"
                        : "Lưu ý thời tiết & nhện lông nhung"}
                    </span>
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-[#1F241E]">
                    {isEn
                      ? activeStage.weatherTipHighRiskEn
                      : activeStage.weatherTipHighRiskVi}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#E4DCCB] pt-5">
              <button
                type="button"
                onClick={onGoToLogbook}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#24613A] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#1B4B2C]"
              >
                <NotebookPen className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {isEn ? "Record in Orchard Logbook" : "Ghi vào Sổ vườn"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onAskAboutStage(activeStage)}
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
    </div>
  );
}
