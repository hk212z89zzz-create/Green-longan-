import { useEffect } from "react";
import {
  BookOpen,
  Camera,
  Check,
  CloudSun,
  ImagePlus,
  Loader2,
  MapPin,
  Mic,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AppLanguage, PermissionKind } from "@/src/lib/storage";
import {
  LONGAN_REGIONS,
  REFERENCE_DOCS,
  type RegionWeatherSnapshot,
  type ThreadReferenceContext,
} from "@/src/shared/references";

interface SourcesContextSheetProps {
  open: boolean;
  language: AppLanguage;
  context: ThreadReferenceContext;
  weather: RegionWeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onToggleDoc: (docId: string) => void;
  onChangeRegion: (regionId: string) => void;
  onToggleIncludeWeather: (include: boolean) => void;
  onRequestLocationWeather: () => void;
  onRefreshRegionWeather: () => void;
  onOpenPermissionPrompt: (kind: PermissionKind) => void;
  onClose: () => void;
}

function formatUpdatedTime(iso: string, isEn: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(isEn ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function SourcesContextSheet({
  open,
  language,
  context,
  weather,
  weatherLoading,
  weatherError,
  onToggleDoc,
  onChangeRegion,
  onToggleIncludeWeather,
  onRequestLocationWeather,
  onRefreshRegionWeather,
  onOpenPermissionPrompt,
  onClose,
}: SourcesContextSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const isEn = language === "en";

  const selectedSet = new Set(context.selectedDocIds);
  const riskLabel =
    weather?.riskLevel === "elevated"
      ? isEn
        ? "Elevated mite watch"
        : "Cần chú ý nhện lông nhung"
      : weather?.riskLevel === "moderate"
        ? isEn
          ? "Watch fungal leaf spots"
          : "Lưu ý ẩm độ / đốm lá"
        : isEn
          ? "Moderate conditions"
          : "Thời tiết ôn hòa";

  const riskTextClass =
    weather?.riskLevel === "elevated"
      ? "text-[#9A3412]"
      : weather?.riskLevel === "moderate"
        ? "text-[#8A4F06]"
        : "text-[#1B4B2C]";

  const permButtons: Array<{
    kind: PermissionKind;
    label: string;
    icon: typeof MapPin;
  }> = [
    { kind: "location", label: isEn ? "Location" : "Vị trí", icon: MapPin },
    { kind: "microphone", label: isEn ? "Mic" : "Mic", icon: Mic },
    { kind: "camera", label: isEn ? "Camera" : "Camera", icon: Camera },
    { kind: "photos", label: isEn ? "Photos" : "Ảnh", icon: ImagePlus },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F241E]/45 backdrop-blur-[2px] sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sources-sheet-title"
      onClick={onClose}
    >
      <div
        className="card-elevated pb-safe flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#DCE2DB] bg-[#FBF8F1] text-[#1F241E] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#CFC4AE] sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[#E4DCCB] px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2
              id="sources-sheet-title"
              className="font-serif text-xl font-semibold leading-snug text-[#1F241E]"
            >
              {isEn
                ? "Sources & context for this chat"
                : "Nguồn & bối cảnh đoạn chat"}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#525B50] sm:text-sm">
              {isEn
                ? "Zero-cost curated guides and optional regional weather. Coordinates are never saved."
                : "Tài liệu kiểm duyệt miễn phí (dùng được offline) và thời tiết vùng tùy chọn. Không lưu GPS."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close sources panel" : "Đóng bảng nguồn tham khảo"}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#525B50] transition-colors hover:bg-[#EFE8D8] hover:text-[#1F241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Section 1: Regional Weather */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                <CloudSun className="h-4 w-4 text-[#24613A]" />
                <span>
                  {isEn ? "Regional weather context" : "Thời tiết vùng trồng"}
                </span>
              </h3>
              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-[#1F241E]">
                <input
                  type="checkbox"
                  checked={context.includeWeather}
                  onChange={(e) => onToggleIncludeWeather(e.target.checked)}
                  className="h-4 w-4 rounded border-[#B7C3B7] accent-[#24613A]"
                />
                <span>
                  {isEn ? "Include in answers" : "Gắn vào câu trả lời"}
                </span>
              </label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-[1fr_auto_auto]">
              <select
                value={context.regionId}
                onChange={(e) => onChangeRegion(e.target.value)}
                aria-label={isEn ? "Select province or region" : "Chọn tỉnh/vùng trồng nhãn"}
                className="min-h-[44px] w-full rounded-xl border border-[#CFC4AE] bg-white px-3 text-sm text-[#1F241E] focus:border-[#24613A] focus:outline-none"
              >
                {LONGAN_REGIONS.map((region) => (
                  <option key={region.id} value={region.id}>
                    {isEn
                      ? `${region.nameEn} · ${region.groupEn}`
                      : `${region.nameVi} · ${region.groupVi}`}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onRequestLocationWeather}
                disabled={weatherLoading}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#24613A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B2C] disabled:opacity-60"
              >
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {isEn ? "Detect via network" : "Tự đoán qua mạng"}
                </span>
              </button>

              <button
                type="button"
                onClick={onRefreshRegionWeather}
                disabled={weatherLoading}
                aria-label={isEn ? "Refresh weather" : "Cập nhật thời tiết"}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#CFC4AE] bg-white px-3 text-xs font-medium text-[#1F241E] transition-colors hover:bg-[#F3EDE0] disabled:opacity-60"
              >
                {weatherLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#24613A]" />
                )}
                <span className="whitespace-nowrap">
                  {isEn ? "Refresh" : "Cập nhật"}
                </span>
              </button>
            </div>

            {weatherError ? (
              <p className="text-xs text-[#A63A2B]">{weatherError}</p>
            ) : null}

            {weather ? (
              <div className="space-y-1.5 rounded-2xl border border-[#DCE2DB] bg-white p-3.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-[#1F241E]">
                    {isEn ? weather.regionNameEn : weather.regionNameVi}
                    <span className="mx-1.5 font-normal text-[#7A8478]">·</span>
                    <span className="tabular-nums">
                      {Math.round(weather.temperatureC)}°C
                    </span>
                    <span className="mx-1.5 font-normal text-[#7A8478]">·</span>
                    <span className="tabular-nums font-normal text-[#525B50]">
                      {isEn ? "Humidity" : "Ẩm"} {weather.humidityPct}%
                    </span>
                    <span className="mx-1.5 font-normal text-[#7A8478]">·</span>
                    <span className="tabular-nums font-normal text-[#525B50]">
                      {isEn ? "Rain" : "Mưa"} {weather.precipitationMm} mm
                    </span>
                  </div>
                  <span className={`text-xs font-semibold ${riskTextClass}`}>
                    {riskLabel}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#525B50]">
                  {isEn ? weather.noteEn : weather.noteVi}
                </p>
                {(isEn ? weather.plantingSuitabilityEn : weather.plantingSuitabilityVi) ? (
                  <p className="rounded-xl bg-[#F3F8F4] px-2.5 py-2 text-xs leading-relaxed text-[#1B4B2C]">
                    <span className="font-semibold">
                      {isEn ? "Planting check: " : "Trồng mới hôm nay: "}
                    </span>
                    {isEn
                      ? weather.plantingSuitabilityEn
                      : weather.plantingSuitabilityVi}
                  </p>
                ) : null}
                <div className="text-[11px] text-[#6B746A]">
                  <span>
                    {weather.isSeasonalFallback
                      ? isEn
                        ? "Seasonal estimate"
                        : "Ước tính mùa vụ"
                      : weather.sourceLabel}
                  </span>
                  {weather.locationSource ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {weather.locationSource === "network_ip"
                          ? isEn
                            ? "Network IP region"
                            : "Đoán theo IP mạng"
                          : weather.locationSource === "timezone"
                            ? isEn
                              ? "Timezone region"
                              : "Đoán theo múi giờ"
                            : weather.locationSource === "gps"
                              ? isEn
                                ? "Approx. region"
                                : "Vùng gần đúng"
                              : isEn
                                ? "Manual selection"
                                : "Chọn thủ công"}
                      </span>
                    </>
                  ) : null}
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">
                    {formatUpdatedTime(weather.fetchedAt, isEn)}
                  </span>
                  {weather.isCached ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{isEn ? "Cached" : "Bản lưu tạm"}</span>
                    </>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[#525B50]">
                {isEn
                  ? "Pick a province or tap 'Detect via network' (uses ipwho.is with hashed caching, no raw GPS stored) to fetch free regional weather from Open-Meteo."
                  : "Chọn tỉnh hoặc bấm 'Tự đoán qua mạng' (tra vùng qua ipwho.is, chỉ lưu đệm mã băm, không lưu GPS thật) để lấy thời tiết vùng miễn phí từ Open-Meteo."}
              </p>
            )}
          </section>

          <hr className="border-[#E4DCCB]" />

          {/* Section 2: Curated Plant Reference Library */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
                <BookOpen className="h-4 w-4 text-[#24613A]" />
                <span>
                  {isEn
                    ? "Verified plant & disease guides"
                    : "Tài liệu cây trồng đã kiểm duyệt"}
                </span>
              </h3>
              <span className="text-xs tabular-nums text-[#525B50]">
                {selectedSet.size}/{REFERENCE_DOCS.length}{" "}
                {isEn ? "active" : "đang bật"}
              </span>
            </div>

            <div className="divide-y divide-[#E9E2D4] overflow-hidden rounded-2xl border border-[#DCE2DB] bg-white">
              {REFERENCE_DOCS.map((doc) => {
                const checked = selectedSet.has(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    data-testid={`ref-doc-${doc.id}`}
                    aria-pressed={checked}
                    onClick={() => onToggleDoc(doc.id)}
                    className={`flex min-h-[56px] w-full items-start gap-3 px-3.5 py-3 text-left transition-colors ${
                      checked ? "bg-[#F3F8F4]" : "bg-white hover:bg-[#FAF7F0]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? "border-[#24613A] bg-[#24613A] text-white"
                          : "border-[#B7C3B7] bg-white"
                      }`}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-sm font-semibold leading-snug text-[#1F241E]">
                        {isEn ? doc.titleEn : doc.titleVi}
                      </div>
                      <div className="text-xs leading-relaxed text-[#525B50]">
                        {isEn ? doc.summaryEn : doc.summaryVi}
                      </div>
                      <div className="text-[11px] text-[#6B746A]">
                        <span>{isEn ? doc.sourceOrgEn : doc.sourceOrgVi}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{doc.year}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{doc.referenceLabel}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[#E4DCCB]" />

          {/* Section 3: Device Permissions Summary */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
              <ShieldCheck className="h-4 w-4 text-[#24613A]" />
              <span>
                {isEn
                  ? "Device permissions (requested only when tapped)"
                  : "Quyền thiết bị (chỉ hỏi khi bạn bấm)"}
              </span>
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {permButtons.map((item) => {
                const PermIcon = item.icon;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onOpenPermissionPrompt(item.kind)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DCE2DB] bg-white px-3 text-xs font-medium text-[#1F241E] transition-colors hover:border-[#24613A] hover:text-[#24613A]"
                  >
                    <PermIcon className="h-4 w-4 shrink-0 text-[#24613A]" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-[#6B746A]">
              {isEn
                ? "All screening results remain preliminary. Never apply unverified chemical dosages; consult local agricultural extension staff when witches' broom is suspected."
                : "Mọi kết quả chỉ là sàng lọc ban đầu. Ứng dụng không kê liều thuốc hóa học; khi nghi bệnh chổi rồng, bạn liên hệ cán bộ khuyến nông địa phương nhé."}
            </p>
          </section>
        </div>

        <div className="border-t border-[#E4DCCB] bg-[#FBF8F1] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#24613A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1B4B2C]"
          >
            {isEn ? "Done" : "Xong"}
          </button>
        </div>
      </div>
    </div>
  );
}