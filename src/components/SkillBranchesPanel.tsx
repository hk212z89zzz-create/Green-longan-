import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import {
  autoLearnAndBranchQuery,
  deleteLearnedEntry,
  listLearnedEntries,
  saveLearnedEntry,
} from "@/src/lib/learnedKnowledgeDb";
import {
  SKILL_BRANCH_META,
  evaluateQueryAnswerQuality,
  groupLearnedEntriesByBranch,
  type SkillBranchId,
} from "@/src/shared/skillBranchEngine";
import type { LearnedKnowledgeRecord } from "@/src/shared/trainableKnowledge";

interface SkillBranchesPanelProps {
  language: AppLanguage;
}

export function SkillBranchesPanel({ language }: SkillBranchesPanelProps) {
  const isEn = language === "en";
  const [entries, setEntries] = useState<LearnedKnowledgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState<SkillBranchId | "all">("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Interactive self-evaluation sandbox
  const [probeQuery, setProbeQuery] = useState("");
  const [probeAnswer, setProbeAnswer] = useState("");
  const [probeNotice, setProbeNotice] = useState<string | null>(null);
  const [savingProbe, setSavingProbe] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const list = await listLearnedEntries();
      setEntries(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const groups = useMemo(() => groupLearnedEntriesByBranch(entries), [entries]);
  const totalBranchRecords = useMemo(
    () => groups.reduce((acc, g) => acc + g.records.length, 0),
    [groups]
  );
  const approvedCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.approvedCount, 0),
    [groups]
  );
  const pendingCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.pendingCount, 0),
    [groups]
  );
  const overallAvgScore = useMemo(() => {
    const scored = groups
      .flatMap((g) => g.records)
      .filter((r) => typeof r.rubricScore?.total === "number");
    if (scored.length === 0) return 0;
    return Math.round(
      scored.reduce((s, r) => s + (r.rubricScore?.total ?? 0), 0) / scored.length
    );
  }, [groups]);

  const probeEval = useMemo(() => {
    if (!probeQuery.trim()) return null;
    const answerText =
      probeAnswer.trim() ||
      (isEn
        ? "Tag suspect shoots and contact your local extension officer for confirmation."
        : "Đánh dấu cành nghi ngờ và liên hệ cán bộ khuyến nông kiểm tra trực tiếp.");
    return evaluateQueryAnswerQuality({
      query: probeQuery,
      answer: answerText,
      language,
      existingRecords: entries,
    });
  }, [probeQuery, probeAnswer, language, isEn, entries]);

  const handleSaveProbe = async () => {
    if (!probeQuery.trim() || !probeAnswer.trim() || savingProbe) return;
    setSavingProbe(true);
    setProbeNotice(null);
    try {
      const saved = await autoLearnAndBranchQuery(
        probeQuery.trim(),
        probeAnswer.trim(),
        language
      );
      if (saved) {
        setProbeNotice(
          isEn ? "Saved to the matching skill branch." : "Đã lưu vào nhánh kỹ năng phù hợp."
        );
        setProbeQuery("");
        setProbeAnswer("");
        await reload();
      } else {
        setProbeNotice(
          isEn
            ? "Skipped (noise, duplicate, or safety violation)."
            : "Đã bỏ qua (nhiễu, trùng lặp hoặc vi phạm an toàn)."
        );
      }
    } finally {
      setSavingProbe(false);
    }
  };

  const handleApprove = async (rec: LearnedKnowledgeRecord) => {
    setBusyId(rec.id);
    try {
      await saveLearnedEntry({ ...rec, status: "approved" }, { approveImmediately: true });
      await reload();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await deleteLearnedEntry(id);
      await reload();
    } finally {
      setBusyId(null);
    }
  };

  const visibleGroups =
    selectedBranch === "all"
      ? groups
      : groups.filter((g) => g.meta.id === selectedBranch);

  const verdictBadge = (verdict: string) => {
    switch (verdict) {
      case "approved":
        return {
          cls: "border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C]",
          label: isEn ? "Approved" : "Đạt chuẩn",
        };
      case "needs_review":
        return {
          cls: "border-[#E6C79C] bg-[#FDF6EB] text-[#7C4B12]",
          label: isEn ? "Needs review" : "Cần duyệt",
        };
      case "rejected_safety":
        return {
          cls: "border-[#E6B5AE] bg-[#FDF0EE] text-[#942D20]",
          label: isEn ? "Blocked (safety)" : "Chặn an toàn",
        };
      case "skipped_duplicate":
        return {
          cls: "border-[#CFD5D0] bg-[#F2F4F2] text-[#4B554E]",
          label: isEn ? "Duplicate" : "Trùng lặp",
        };
      default:
        return {
          cls: "border-[#CFD5D0] bg-[#F2F4F2] text-[#4B554E]",
          label: isEn ? "Skipped (noise)" : "Bỏ qua",
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Summary metrics */}
      <div className="rounded-xl border border-[#DCE2DC] bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
              <GitBranch className="h-4 w-4 text-[#24613A]" aria-hidden="true" />
              {isEn
                ? "Auto-learning Skill Branches"
                : "Nhánh kỹ năng tự học & tự đánh giá"}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#525B50]">
              {isEn
                ? "Each real query is evaluated for safety, relevance, conciseness, and duplication before branching into better follow-up questions."
                : "Mỗi câu hỏi thực tế được tự động chấm điểm an toàn, đúng phạm vi, ngắn gọn và lọc trùng trước khi phân nhánh và sinh câu hỏi tốt hơn."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2E3A30] hover:bg-[#F3F6F3] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isEn ? "Refresh" : "Làm mới"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E6EBE6] bg-[#F8FAF8] px-3 py-2">
            <div className="text-[11px] text-[#5B655D]">
              {isEn ? "Saved nodes" : "Mục đã phân nhánh"}
            </div>
            <div className="text-lg font-bold text-[#1F241E]">{totalBranchRecords}</div>
          </div>
          <div className="rounded-lg border border-[#E6EBE6] bg-[#F8FAF8] px-3 py-2">
            <div className="text-[11px] text-[#5B655D]">
              {isEn ? "Approved" : "Tự duyệt đạt"}
            </div>
            <div className="text-lg font-bold text-[#1B4B2C]">{approvedCount}</div>
          </div>
          <div className="rounded-lg border border-[#E6EBE6] bg-[#F8FAF8] px-3 py-2">
            <div className="text-[11px] text-[#5B655D]">
              {isEn ? "Pending review" : "Chờ duyệt"}
            </div>
            <div className="text-lg font-bold text-[#8A5416]">{pendingCount}</div>
          </div>
          <div className="rounded-lg border border-[#E6EBE6] bg-[#F8FAF8] px-3 py-2">
            <div className="text-[11px] text-[#5B655D]">
              {isEn ? "Avg score" : "Điểm TB"}
            </div>
            <div className="text-lg font-bold text-[#1F241E]">
              {overallAvgScore}/100
            </div>
          </div>
        </div>
      </div>

      {/* Live self-evaluation tester */}
      <div className="rounded-xl border border-[#DCE2DC] bg-white p-3.5 sm:p-4">
        <div className="text-xs font-semibold text-[#1F241E]">
          {isEn
            ? "Test the self-evaluation algorithm"
            : "Thử thuật toán tự chấm đúng/sai & phân nhánh"}
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={probeQuery}
            onChange={(e) => {
              setProbeQuery(e.target.value);
              setProbeNotice(null);
            }}
            placeholder={
              isEn
                ? "Enter a question (e.g., young shoots curling on T1)…"
                : "Nhập câu hỏi thử (VD: đọt non nhãn T1 bị xoăn chụm)…"
            }
            className="w-full rounded-lg border border-[#CFD7CF] bg-white px-3 py-2 text-xs text-[#1F241E] outline-none focus:border-[#24613A]"
          />
          <input
            type="text"
            value={probeAnswer}
            onChange={(e) => {
              setProbeAnswer(e.target.value);
              setProbeNotice(null);
            }}
            placeholder={
              isEn
                ? "Optional sample answer to score…"
                : "Câu trả lời mẫu để chấm điểm (tùy chọn)…"
            }
            className="w-full rounded-lg border border-[#CFD7CF] bg-white px-3 py-2 text-xs text-[#1F241E] outline-none focus:border-[#24613A]"
          />
        </div>

        {probeEval ? (
          <div className="mt-2.5 rounded-lg border border-[#E3E8E3] bg-[#F8FAF8] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    verdictBadge(probeEval.verdict).cls
                  }`}
                >
                  {verdictBadge(probeEval.verdict).label}
                </span>
                <span className="font-semibold text-[#1F241E]">
                  {isEn
                    ? SKILL_BRANCH_META[probeEval.branchId].labelEn
                    : SKILL_BRANCH_META[probeEval.branchId].labelVi}
                </span>
              </div>
              <span className="font-mono font-semibold text-[#1B4B2C]">
                {probeEval.score}/100 (G:{probeEval.rubric.grounding} · C:
                {probeEval.rubric.conciseness} · S:{probeEval.rubric.specificity})
              </span>
            </div>

            {probeEval.issuesVi.length > 0 ? (
              <ul className="mt-2 space-y-0.5 text-[#8A3B22]">
                {(isEn ? probeEval.issuesEn : probeEval.issuesVi).map((issue, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="mt-2">
              <div className="text-[11px] font-semibold text-[#47524A]">
                {isEn ? "Generated follow-up questions:" : "Câu hỏi tốt hơn được sinh tự động:"}
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#2E3A30]">
                {(isEn
                  ? probeEval.suggestedQuestionsEn
                  : probeEval.suggestedQuestionsVi
                ).map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ul>
            </div>

            {probeAnswer.trim() ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveProbe()}
                  disabled={savingProbe}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#24613A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1B4B2C] disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn ? "Evaluate & save" : "Chấm & lưu vào nhánh"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {probeNotice ? (
          <div className="mt-2 text-xs font-medium text-[#1B4B2C]">{probeNotice}</div>
        ) : null}
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedBranch("all")}
          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
            selectedBranch === "all"
              ? "border-[#24613A] bg-[#24613A] text-white"
              : "border-[#D4DCD4] bg-white text-[#47524A] hover:bg-[#F3F6F3]"
          }`}
        >
          {isEn ? `All (${totalBranchRecords})` : `Tất cả (${totalBranchRecords})`}
        </button>
        {groups.map((g) => (
          <button
            key={g.meta.id}
            type="button"
            onClick={() => setSelectedBranch(g.meta.id)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              selectedBranch === g.meta.id
                ? "border-[#24613A] bg-[#24613A] text-white"
                : "border-[#D4DCD4] bg-white text-[#47524A] hover:bg-[#F3F6F3]"
            }`}
          >
            {isEn ? g.meta.labelEn : g.meta.labelVi} ({g.records.length})
          </button>
        ))}
      </div>

      {/* Branch list */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#525B50]">
          <Loader2 className="h-4 w-4 animate-spin text-[#24613A]" />
          {isEn ? "Loading skill branches..." : "Đang tải nhánh kỹ năng..."}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map((group) => (
            <div
              key={group.meta.id}
              className="rounded-xl border border-[#DCE2DC] bg-white p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold text-[#1F241E] sm:text-sm">
                    {isEn ? group.meta.labelEn : group.meta.labelVi}
                  </h4>
                  <p className="text-[11px] text-[#5B655D]">
                    {isEn ? group.meta.descEn : group.meta.descVi}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="rounded border border-[#C6D8CB] bg-[#E7F1EA] px-2 py-0.5 text-[#1B4B2C]">
                    {group.approvedCount} {isEn ? "ok" : "đạt"}
                  </span>
                  {group.pendingCount > 0 ? (
                    <span className="rounded border border-[#E6C79C] bg-[#FDF6EB] px-2 py-0.5 text-[#7C4B12]">
                      {group.pendingCount} {isEn ? "pending" : "chờ"}
                    </span>
                  ) : null}
                  {group.avgScore > 0 ? (
                    <span className="font-mono text-[#47524A]">
                      TB: {group.avgScore}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Suggested better questions for this branch */}
              <div className="mt-2.5 rounded-lg bg-[#F7FAF7] px-3 py-2 text-[11px] text-[#2E3A30]">
                <span className="font-semibold text-[#1B4B2C]">
                  {isEn ? "Branch prompt seeds: " : "Gợi ý câu hỏi cho nhánh: "}
                </span>
                {(isEn ? group.sampleQuestionsEn : group.sampleQuestionsVi).join(" · ")}
              </div>

              {group.records.length > 0 ? (
                <div className="mt-2.5 space-y-2">
                  {group.records.map((rec) => {
                    const score = rec.rubricScore?.total;
                    return (
                      <div
                        key={rec.id}
                        className="rounded-lg border border-[#E6EBE6] bg-[#FCFCFB] p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[#1F241E]">
                              {isEn ? rec.qEn : rec.qVi}
                            </div>
                            <div className="mt-1 text-[11px] leading-relaxed text-[#4F5951]">
                              {isEn ? rec.aEn : rec.aVi}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-[#5B655D]">
                              <span
                                className={`rounded border px-1.5 py-0.5 font-semibold ${
                                  verdictBadge(
                                    rec.status === "approved"
                                      ? "approved"
                                      : rec.status === "blocked"
                                        ? "rejected_safety"
                                        : "needs_review"
                                  ).cls
                                }`}
                              >
                                {rec.status === "approved"
                                  ? isEn
                                    ? "Approved"
                                    : "Đạt chuẩn"
                                  : isEn
                                    ? "Pending"
                                    : "Chờ duyệt"}
                              </span>
                              {typeof score === "number" ? (
                                <span className="font-mono font-semibold text-[#1B4B2C]">
                                  {score}/100
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {rec.status !== "approved" ? (
                              <button
                                type="button"
                                onClick={() => void handleApprove(rec)}
                                disabled={busyId === rec.id}
                                aria-label={isEn ? "Approve" : "Duyệt"}
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#C6D8CB] bg-[#E7F1EA] text-[#1B4B2C] hover:bg-[#D7E8DC] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => void handleDelete(rec.id)}
                              disabled={busyId === rec.id}
                              aria-label={isEn ? "Delete" : "Xóa"}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#E6CFCB] bg-white text-[#942D20] hover:bg-[#FDF0EE] disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-2 text-[11px] text-[#768078]">
                  {isEn
                    ? "No auto-learned entries in this branch yet."
                    : "Chưa có mục tự học nào trong nhánh này."}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}