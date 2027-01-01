import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  HelpCircle,
  ImagePlus,
  Leaf,
  RotateCcw,
} from "lucide-react";
import { getFarmerSamples, type FarmerSample } from "@/src/lib/farmerSamples";
import { getTranslations } from "@/src/lib/i18n";
import type { AppLanguage } from "@/src/lib/storage";
import {
  DEFAULT_CONF_THRESHOLD,
  FOLLOWUP_QUESTIONS,
  evaluateFollowUp,
  type FollowUpAnswer,
  type FollowUpAnswers,
  type ScanResult,
} from "@/src/shared/longan";
import { SYMPTOM_COMPARISON_ROWS } from "@/src/shared/longanJournal";
import { REFERENCE_SAMPLES } from "@/src/shared/sampleDataset";

const FIELD_SELF_CHECK_PRIOR_SCAN: ScanResult = {
  id: "field_self_check_prior",
  createdAt: "1970-01-01T00:00:00.000Z",
  imageThumb: "",
  fileName: "field-check",
  label: "choi_rong",
  name: "Tự kiểm triệu chứng tại vườn",
  confidence: 0.45,
  status: "uncertain",
  message: "",
  observations: [],
  top3: [],
  probs: {
    choi_rong: 0.45,
    healthy: 0.45,
    khong_phai_la_nhan: 0.1,
  },
};

interface WitchesBroomGuidePageProps {
  language: AppLanguage;
  onRequestCamera: () => void;
  onRequestFile: () => void;
  onSelectSample: (sample: FarmerSample) => void;
}

export function WitchesBroomGuidePage({
  language,
  onRequestCamera,
  onRequestFile,
  onSelectSample,
}: WitchesBroomGuidePageProps) {
  const isEn = language === "en";
  const t = getTranslations(language);
  const farmerSamples = useMemo(() => getFarmerSamples(language), [language]);
  const tempBroomRef = useMemo(
    () => REFERENCE_SAMPLES.find((img) => img.id === "ref_cr_01"),
    []
  );
  const healthyRef = useMemo(
    () => REFERENCE_SAMPLES.find((img) => img.id === "ref_he_01"),
    []
  );
  const notLeafRef = useMemo(
    () => REFERENCE_SAMPLES.find((img) => img.id === "ref_nl_01"),
    []
  );

  const [answers, setAnswers] = useState<FollowUpAnswers>({});
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const answeredCount = Object.keys(answers).length;
  const followUpResult = useMemo(
    () =>
      evaluateFollowUp(
        FIELD_SELF_CHECK_PRIOR_SCAN,
        answers,
        DEFAULT_CONF_THRESHOLD
      ),
    [answers]
  );

  const followUpHeadline = useMemo(() => {
    if (!isEn) return followUpResult.actionTitle;
    if (followUpResult.action === "escalate") {
      return answers.trieu_chung_khac === "yes"
        ? "Recommend consulting local agricultural extension staff"
        : "Recommend notifying extension staff to confirm suspected witches' broom";
    }
    if (followUpResult.action === "request_photo") {
      return "Closer leaf or shoot inspection photo recommended";
    }
    return followUpResult.topLabel === "choi_rong"
      ? "Self-check assessment: Suspected witches' broom"
      : "Self-check assessment: Healthy flush";
  }, [answers.trieu_chung_khac, followUpResult.action, followUpResult.actionTitle, followUpResult.topLabel, isEn]);

  const followUpDetail = useMemo(() => {
    if (!isEn) return followUpResult.actionSummary;
    if (followUpResult.action === "escalate") {
      return answers.trieu_chung_khac === "yes"
        ? "Because other symptoms are present alongside shoot changes, ask an agricultural specialist to inspect the tree on site."
        : "Clustered shoot signs warrant marking the tree and asking local extension staff to verify before pruning or movement.";
    }
    if (followUpResult.action === "request_photo") {
      return `Current certainty is ${Math.round(followUpResult.topProbability * 100)}%. Answer remaining questions or take a bright close-up of the shoot tip for screening.`;
    }
    return (
      t.statusDefaultAdvice[followUpResult.topLabel] ||
      followUpResult.actionSummary
    );
  }, [
    answers.trieu_chung_khac,
    followUpResult.action,
    followUpResult.actionSummary,
    followUpResult.topLabel,
    followUpResult.topProbability,
    isEn,
    t.statusDefaultAdvice,
  ]);

  const setAnswer = (
    questionId: (typeof FOLLOWUP_QUESTIONS)[number]["id"],
    value: FollowUpAnswer
  ) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const photoRefs = [
    {
      key: "healthy",
      item: healthyRef,
      headingVi: "Lá nhãn khỏe mạnh (Ảnh mẫu thật)",
      headingEn: "Healthy Longan Leaf (Real Sample)",
      captionVi:
        "Phiến lá thuôn cân đối, gân nổi rõ, không xoăn túm ở đầu chồi.",
      captionEn:
        "Balanced oblong leaflets with clear veins and no terminal shoot bunching.",
      noteVi: "Dimocarpus longan · Wikimedia Commons",
      noteEn: "Dimocarpus longan · Wikimedia Commons",
      tone: "text-[#24613A]",
    },
    {
      key: "broom_temp",
      item: tempBroomRef,
      headingVi: "Triệu chứng chổi rồng (Ảnh minh họa tạm)",
      headingEn: "Witches' Broom Cluster (Temp Illustration)",
      captionVi:
        "Đọt co ngắn, các nhánh non mọc chụm dày đặc dạng bó chổi. Lưu ý: ảnh tạm từ loài khác để minh họa hình thái, chưa phải ảnh nhãn thật.",
      captionEn:
        "Stunted internodes with dense broom-like proliferation. Note: temporary cross-species reference photo—not true longan.",
      noteVi: "Minh họa tạm loài khác · Wikimedia Commons",
      noteEn: "Cross-species temp illustration · Wikimedia Commons",
      tone: "text-[#A63A2B]",
    },
    {
      key: "not_leaf",
      item: notLeafRef,
      headingVi: "Ảnh không phải lá nhãn (Cổng loại)",
      headingEn: "Not a Longan Leaf (Gatekeeper)",
      captionVi:
        "Chùm quả, thân cây hoặc ảnh chụp quá xa sẽ được hệ thống nhắc chụp lại gần tán lá/chồi non.",
      captionEn:
        "Fruit clusters, bark, or distant background shots trigger a prompt to retake closer to a leaf or shoot tip.",
      noteVi: "Cổng kiểm tra ảnh · Wikimedia Commons",
      noteEn: "Screening gatekeeper · Wikimedia Commons",
      tone: "text-[#525B50]",
    },
  ];

  return (
    <div className="nx-scroll-touch flex-1 overflow-y-auto bg-[#FBF8F1]/45">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Chapter Header & Quick Photo Screening CTA */}
        <div className="border-b border-[#E4DCCB] pb-5">
          <p className="text-xs font-medium tracking-wider text-[#525B50]">
            {isEn
              ? "Visual Field Guide · Preliminary Screening"
              : "Cẩm nang nhận diện · Sàng lọc ban đầu"}
          </p>
          <div className="mt-1.5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="headline-balance font-serif text-2xl font-semibold tracking-tight text-[#1F241E] sm:text-3xl">
                {isEn
                  ? "Witches' Broom Symptom Comparison"
                  : "Đối chiếu triệu chứng bệnh chổi rồng trên cây nhãn"}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#3D463C] sm:text-base">
                {isEn
                  ? "Compare healthy flushes, witches' broom clusters, and lookalikes side by side. When in doubt, run a photo screen or mark the tree for local extension inspection."
                  : "So sánh trực tiếp đọt khỏe, dấu hiệu nghi bệnh chổi rồng và các biểu hiện dễ nhầm lẫn. Khi nghi ngờ, bạn có thể chụp ảnh lá để sàng lọc sơ bộ hoặc ghi dấu hỏi cán bộ khuyến nông."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRequestCamera}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#24613A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1B4B2C]"
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {isEn ? "Take leaf photo" : "Chụp ảnh soi lá"}
                </span>
              </button>
              <button
                type="button"
                onClick={onRequestFile}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E4DCCB] bg-white px-4 py-2 text-sm font-semibold text-[#1F241E] transition-colors hover:bg-[#F3EDE0]"
              >
                <ImagePlus className="h-4 w-4 shrink-0 text-[#24613A]" />
                <span className="whitespace-nowrap">
                  {isEn ? "Choose image" : "Chọn ảnh từ máy"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Visual Photo Comparison Strip */}
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-lg font-semibold text-[#1F241E] sm:text-xl">
              {isEn
                ? "Visual Reference Specimens"
                : "Ảnh mẫu đối chiếu thực tế"}
            </h3>
            <span className="text-xs text-[#525B50]">
              {isEn
                ? "Real Wikimedia Commons photos · zero AI-generated specimens"
                : "Ảnh thật có ghi nguồn Wikimedia Commons · không dùng ảnh AI"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {photoRefs.map((entry) => {
              const imgFailed = imgErrors[entry.key] || !entry.item;
              return (
                <figure
                  key={entry.key}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E4DCCB] bg-white"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F3EDE0]">
                    {!imgFailed && entry.item ? (
                      <img
                        src={entry.item.src}
                        alt={isEn ? entry.headingEn : entry.headingVi}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImgErrors((prev) => ({
                            ...prev,
                            [entry.key]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-[#525B50]">
                        <Leaf className="h-7 w-7 text-[#24613A]" />
                        <span className="text-xs font-medium">
                          {isEn ? entry.headingEn : entry.headingVi}
                        </span>
                      </div>
                    )}
                  </div>
                  <figcaption className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className={`text-xs font-semibold ${entry.tone}`}>
                        {isEn ? entry.headingEn : entry.headingVi}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#1F241E]">
                        {isEn ? entry.captionEn : entry.captionVi}
                      </p>
                    </div>
                    <p className="mt-3 border-t border-[#E4DCCB] pt-2 text-[11px] text-[#525B50]">
                      {entry.item?.credit ?? ""} ·{" "}
                      {isEn ? entry.noteEn : entry.noteVi}
                    </p>
                  </figcaption>
                </figure>
              );
            })}
          </div>

          {/* 2 Quick Sample Test Buttons */}
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#E4DCCB] bg-white px-4 py-3">
            <span className="text-xs font-semibold text-[#525B50]">
              {isEn
                ? "Try quick sample screening:"
                : "Thử chạy nhanh sàng lọc với ảnh mẫu:"}
            </span>
            {farmerSamples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSample(sample)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#E4DCCB] bg-[#FBF8F1] px-3 py-1.5 text-xs font-semibold text-[#1F241E] transition-colors hover:border-[#24613A] hover:bg-[#E7F1EA]/60"
              >
                <span>{sample.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 3-Way Symptom Comparison Table */}
        <section className="mt-7">
          <h3 className="font-serif text-lg font-semibold text-[#1F241E] sm:text-xl">
            {isEn
              ? "3-Way Field Comparison Matrix"
              : "Bảng đối chiếu 3 tình huống tại vườn"}
          </h3>
          <div className="mt-3 overflow-hidden rounded-xl border border-[#E4DCCB] bg-white">
            <div className="hidden grid-cols-[170px_repeat(3,minmax(0,1fr))] border-b border-[#E4DCCB] bg-[#F3EDE0]/65 text-xs font-semibold text-[#1F241E] md:grid">
              <div className="px-4 py-3">
                {isEn ? "Observed Part" : "Bộ phận quan sát"}
              </div>
              <div className="border-l border-[#E4DCCB] px-4 py-3 text-[#24613A]">
                {isEn ? "Healthy Shoot / Leaf" : "Lá & đọt khỏe mạnh"}
              </div>
              <div className="border-l border-[#E4DCCB] px-4 py-3 text-[#A63A2B]">
                {isEn ? "Suspect Witches' Broom" : "Nghi bệnh chổi rồng"}
              </div>
              <div className="border-l border-[#E4DCCB] px-4 py-3 text-[#8A3F06]">
                {isEn ? "Common Lookalikes" : "Biểu hiện dễ nhầm lẫn"}
              </div>
            </div>

            <div className="divide-y divide-[#E4DCCB]">
              {SYMPTOM_COMPARISON_ROWS.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 md:grid-cols-[170px_repeat(3,minmax(0,1fr))]"
                >
                  <div className="bg-[#FBF8F1]/60 px-4 py-3 text-xs font-semibold text-[#1F241E] md:bg-white">
                    {isEn ? row.partEn : row.partVi}
                  </div>
                  <div className="border-t border-[#E4DCCB] px-4 py-3 text-sm leading-relaxed text-[#1F241E] md:border-l md:border-t-0">
                    <span className="mb-1 block text-[11px] font-semibold text-[#24613A] md:hidden">
                      {isEn ? "Healthy:" : "Khỏe mạnh:"}
                    </span>
                    {isEn ? row.healthyEn : row.healthyVi}
                  </div>
                  <div className="border-t border-[#E4DCCB] px-4 py-3 text-sm leading-relaxed text-[#1F241E] md:border-l md:border-t-0">
                    <span className="mb-1 block text-[11px] font-semibold text-[#A63A2B] md:hidden">
                      {isEn ? "Suspect Broom:" : "Nghi chổi rồng:"}
                    </span>
                    {isEn ? row.broomEn : row.broomVi}
                  </div>
                  <div className="border-t border-[#E4DCCB] px-4 py-3 text-sm leading-relaxed text-[#525B50] md:border-l md:border-t-0">
                    <span className="mb-1 block text-[11px] font-semibold text-[#8A3F06] md:hidden">
                      {isEn ? "Lookalike:" : "Dễ nhầm lẫn:"}
                    </span>
                    {isEn ? row.lookalikeEn : row.lookalikeVi}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive 4-Question Offline Symptom Self-Check */}
        <section className="mt-7 rounded-xl border border-[#E4DCCB] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DCCB] pb-4">
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#1F241E] sm:text-xl">
                {isEn
                  ? "4-Question Field Symptom Self-Check"
                  : "Bảng tự kiểm 4 câu hỏi triệu chứng tại vườn"}
              </h3>
              <p className="mt-1 text-xs text-[#525B50] sm:text-sm">
                {isEn
                  ? "Answer directly while standing beside the tree—works 100% offline."
                  : "Tự đối chiếu nhanh ngay khi đang đứng cạnh gốc nhãn — chạy hoàn toàn ngoại tuyến."}
              </p>
            </div>
            {answeredCount > 0 ? (
              <button
                type="button"
                onClick={() => setAnswers({})}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#E4DCCB] bg-[#FBF8F1] px-3 py-1.5 text-xs font-semibold text-[#525B50] hover:text-[#1F241E]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isEn ? "Reset" : "Làm lại"}</span>
              </button>
            ) : null}
          </div>

          <div className="divide-y divide-[#E4DCCB]">
            {FOLLOWUP_QUESTIONS.map((q, index) => {
              const localized = t.followUpQuestions[q.id];
              const current = answers[q.id];
              const opts: { value: FollowUpAnswer; label: string }[] = [
                { value: "yes", label: t.screen.yes },
                { value: "no", label: t.screen.no },
                { value: "unknown", label: t.screen.unknown },
              ];
              return (
                <div
                  key={q.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#1F241E]">
                      <span className="mr-1.5 font-mono text-xs text-[#6B756A] tabular-nums">
                        {String(index + 1).padStart(2, "0")}.
                      </span>
                      {localized.prompt}
                    </p>
                    <p className="mt-0.5 text-xs text-[#525B50]">
                      {localized.hint}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {opts.map((opt) => {
                      const active = current === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setAnswer(q.id, opt.value)}
                          className={`min-h-[38px] rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? "border-[#24613A] bg-[#24613A] text-white"
                              : "border-[#E4DCCB] bg-[#FBF8F1] text-[#1F241E] hover:bg-[#F3EDE0]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {answeredCount > 0 ? (
            <div
              role="status"
              className={`mt-2 flex items-start gap-3 rounded-lg border p-4 ${
                followUpResult.action === "escalate" ||
                followUpResult.topLabel === "choi_rong"
                  ? "border-[#E2B9B2] bg-[#FBEAE7]/70 text-[#7A271C]"
                  : followUpResult.action === "request_photo"
                    ? "border-[#E6C99E] bg-[#FBF0DF]/70 text-[#8A3F06]"
                    : "border-[#C6D8CB] bg-[#E7F1EA]/70 text-[#1B4B2C]"
              }`}
            >
              {followUpResult.action === "escalate" ||
              followUpResult.topLabel === "choi_rong" ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              ) : followUpResult.action === "request_photo" ? (
                <HelpCircle className="mt-0.5 h-5 w-5 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <div className="min-w-0 flex-1 text-sm leading-relaxed">
                <p className="font-semibold">{followUpHeadline}</p>
                <p className="mt-1 text-xs leading-relaxed opacity-95">
                  {followUpDetail}
                </p>
                <p className="mt-1.5 text-xs opacity-85">
                  {isEn
                    ? "Preliminary reference only—always confirm suspicious clusters with local agricultural extension staff before pruning or treatment."
                    : "Thông tin chỉ mang tính sàng lọc tham khảo ban đầu — luôn nhờ cán bộ khuyến nông địa phương kiểm tra trước khi xử lý."}
                </p>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
