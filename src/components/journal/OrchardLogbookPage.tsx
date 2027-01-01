import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  HelpCircle,
  MessageSquareText,
  NotebookPen,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import type {
  AgentTaskCheckpoint,
  OrchardTreeLogEntry,
} from "@/src/shared/agentCore";
import { LONGAN_CULTIVARS } from "@/src/shared/longanJournal";
import { stripDiacritics } from "@/src/shared/textUtils";

interface OrchardLogbookPageProps {
  language: AppLanguage;
  entries: OrchardTreeLogEntry[];
  pendingTasks: AgentTaskCheckpoint[];
  prefillVariety?: string | null;
  onAddEntry: (input: {
    treeTag: string;
    variety: string;
    statusLabel: OrchardTreeLogEntry["statusLabel"];
    note: string;
  }) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onCompleteTask: (taskId: string) => void;
  onDismissTask: (taskId: string) => void;
  onAskAiAboutTree: (entry: OrchardTreeLogEntry) => void;
  onScanForTree: () => void;
}

type StatusFilter =
  | "all"
  | "choi_rong_nghi"
  | "theo_doi"
  | "binh_thuong"
  | "khong_ro";

function getStatusMeta(
  status: OrchardTreeLogEntry["statusLabel"],
  isEn: boolean
) {
  if (status === "choi_rong_nghi") {
    return {
      label: isEn ? "Suspect Broom" : "Nghi chổi rồng",
      tone: "text-[#A63A2B]",
      Icon: AlertTriangle,
    };
  }
  if (status === "theo_doi") {
    return {
      label: isEn ? "Monitor" : "Cần theo dõi",
      tone: "text-[#B45309]",
      Icon: HelpCircle,
    };
  }
  if (status === "binh_thuong") {
    return {
      label: isEn ? "Healthy" : "Bình thường",
      tone: "text-[#24613A]",
      Icon: CheckCircle2,
    };
  }
  return {
    label: isEn ? "Unclear" : "Chưa rõ",
    tone: "text-[#525B50]",
    Icon: HelpCircle,
  };
}

function formatEntryDate(iso: string, isEn: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(isEn ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function OrchardLogbookPage({
  language,
  entries,
  pendingTasks,
  prefillVariety,
  onAddEntry,
  onDeleteEntry,
  onCompleteTask,
  onDismissTask,
  onAskAiAboutTree,
  onScanForTree,
}: OrchardLogbookPageProps) {
  const isEn = language === "en";
  const defaultVariety = prefillVariety || LONGAN_CULTIVARS[0]?.nameVi || "Nhãn Hương Chi";

  const [treeTag, setTreeTag] = useState("");
  const [variety, setVariety] = useState(defaultVariety);
  const [statusLabel, setStatusLabel] =
    useState<OrchardTreeLogEntry["statusLabel"]>("binh_thuong");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (prefillVariety) {
      setVariety(prefillVariety);
    }
  }, [prefillVariety]);

  const filteredEntries = useMemo(() => {
    const cleanQ = stripDiacritics(searchQuery.trim().toLowerCase());
    return [...entries]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((entry) => {
        if (statusFilter !== "all" && entry.statusLabel !== statusFilter) {
          return false;
        }
        if (!cleanQ) return true;
        const hay = stripDiacritics(
          `${entry.treeTag} ${entry.variety} ${entry.note}`.toLowerCase()
        );
        return hay.includes(cleanQ);
      });
  }, [entries, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    const uniqueTrees = new Set(entries.map((e) => e.normalizedTag));
    const suspectCount = entries.filter(
      (e) => e.statusLabel === "choi_rong_nghi"
    ).length;
    const monitorCount = entries.filter(
      (e) => e.statusLabel === "theo_doi"
    ).length;
    return {
      totalNotes: entries.length,
      uniqueTrees: uniqueTrees.size,
      suspectCount,
      monitorCount,
    };
  }, [entries]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTag = treeTag.trim();
    const cleanNote = note.trim();
    if (!cleanTag) {
      setFormError(
        isEn
          ? "Please enter a tree tag or row code (e.g., Tree #2)."
          : "Vui lòng nhập mã cây hoặc vị trí hàng (ví dụ: Cây số 2)."
      );
      return;
    }
    if (!cleanNote) {
      setFormError(
        isEn
          ? "Please write a short observation note for this tree."
          : "Vui lòng ghi một dòng nhận xét ngắn về cây này."
      );
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onAddEntry({
        treeTag: cleanTag,
        variety,
        statusLabel,
        note: cleanNote,
      });
      setTreeTag("");
      setNote("");
      setStatusLabel("binh_thuong");
    } finally {
      setSaving(false);
    }
  };

  const filterButtons: { id: StatusFilter; labelVi: string; labelEn: string }[] =
    [
      { id: "all", labelVi: "Tất cả", labelEn: "All" },
      { id: "choi_rong_nghi", labelVi: "Nghi chổi rồng", labelEn: "Suspect" },
      { id: "theo_doi", labelVi: "Cần theo dõi", labelEn: "Monitor" },
      { id: "binh_thuong", labelVi: "Bình thường", labelEn: "Healthy" },
    ];

  return (
    <div className="nx-scroll-touch flex-1 overflow-y-auto bg-[#FBF8F1]/45">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Chapter Masthead & Summary Counts */}
        <div className="border-b border-[#E4DCCB] pb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#525B50]">
            <ShieldCheck className="h-4 w-4 text-[#24613A]" />
            <span>
              {isEn
                ? "Stored privately on this device (IndexedDB + localStorage) · Zero names or GPS"
                : "Lưu riêng tư trên máy bạn · Không hỏi tên, SĐT hay tọa độ GPS"}
            </span>
          </div>

          <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="headline-balance font-serif text-2xl font-semibold tracking-tight text-[#1F241E] sm:text-3xl">
                {isEn
                  ? "Personal Orchard Logbook"
                  : "Sổ ghi chép theo dõi vườn nhãn"}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#3D463C] sm:text-base">
                {isEn
                  ? "Track individual tree tags across flushes and compare changes over weeks. The optional AI helper can also read these notes when you ask about a specific tree."
                  : "Ghi lại tình trạng từng mã cây qua các đợt đọt để theo dõi biến động theo tuần. Khi cần, trợ lý AI hỗ trợ cũng có thể đọc lại các dòng ghi chú này."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-[#E4DCCB] pt-3 text-xs text-[#525B50] lg:border-t-0 lg:pt-0">
              <span>
                <strong className="font-mono text-base font-semibold text-[#1F241E] tabular-nums">
                  {counts.uniqueTrees}
                </strong>{" "}
                {isEn ? "trees logged" : "cây đã ghi"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono text-base font-semibold text-[#1F241E] tabular-nums">
                  {counts.totalNotes}
                </strong>{" "}
                {isEn ? "entries" : "lượt ghi"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#A63A2B]">
                <strong className="font-mono text-base font-semibold tabular-nums">
                  {counts.suspectCount}
                </strong>{" "}
                {isEn ? "suspect" : "nghi bệnh"}
              </span>
            </div>
          </div>
        </div>

        {/* Two-Column Split: Add Log Form (Left) + Timeline & Reminders (Right) */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
          {/* Left: Quick Field Entry Form */}
          <section className="rounded-xl border border-[#E4DCCB] bg-white p-5">
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#1F241E]">
              <NotebookPen className="h-4 w-4 text-[#24613A]" />
              <span>
                {isEn ? "Record New Observation" : "Ghi nhận cây mới"}
              </span>
            </h3>
            <p className="mt-1 text-xs text-[#525B50]">
              {isEn
                ? "Use anonymous tree/lot tags only (e.g. Tree #2, Row B-4)."
                : "Chỉ dùng mã cây hoặc hàng vườn (ví dụ: Cây số 2, Hàng B4)."}
            </p>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="nx-tree-tag"
                  className="block text-xs font-semibold text-[#1F241E]"
                >
                  {isEn ? "Tree tag / Row code" : "Mã cây / vị trí hàng"}
                </label>
                <input
                  id="nx-tree-tag"
                  type="text"
                  maxLength={48}
                  value={treeTag}
                  onChange={(e) => setTreeTag(e.target.value)}
                  placeholder={isEn ? "e.g. Tree #2 - East row" : "VD: Cây số 2 - Hàng Đông"}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[#E4DCCB] bg-[#FBF8F1]/60 px-3 text-sm text-[#1F241E] placeholder:text-[#7A8478] focus:border-[#24613A] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="nx-tree-variety"
                  className="block text-xs font-semibold text-[#1F241E]"
                >
                  {isEn ? "Longan cultivar" : "Giống nhãn"}
                </label>
                <select
                  id="nx-tree-variety"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[#E4DCCB] bg-[#FBF8F1]/60 px-3 text-sm text-[#1F241E] focus:border-[#24613A] focus:bg-white focus:outline-none"
                >
                  {LONGAN_CULTIVARS.map((c) => {
                    const label = isEn ? c.nameEn : c.nameVi;
                    return (
                      <option key={c.code} value={label}>
                        {label} ({c.code})
                      </option>
                    );
                  })}
                  <option value={isEn ? "Other / Unclear" : "Giống khác / Chưa rõ"}>
                    {isEn ? "Other / Unclear" : "Giống khác / Chưa rõ"}
                  </option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#1F241E]">
                  {isEn ? "Observed condition" : "Tình trạng quan sát"}
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        val: "binh_thuong",
                        vi: "Bình thường",
                        en: "Healthy",
                      },
                      {
                        val: "theo_doi",
                        vi: "Cần theo dõi",
                        en: "Monitor",
                      },
                      {
                        val: "choi_rong_nghi",
                        vi: "Nghi chổi rồng",
                        en: "Suspect Broom",
                      },
                      {
                        val: "khong_ro",
                        vi: "Chưa rõ",
                        en: "Unclear",
                      },
                    ] as const
                  ).map((opt) => {
                    const active = statusLabel === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setStatusLabel(opt.val)}
                        className={`min-h-[38px] rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-[#24613A] bg-[#24613A] text-white"
                            : "border-[#E4DCCB] bg-[#FBF8F1] text-[#1F241E] hover:bg-[#F3EDE0]"
                        }`}
                      >
                        {isEn ? opt.en : opt.vi}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="nx-tree-note"
                  className="block text-xs font-semibold text-[#1F241E]"
                >
                  {isEn ? "Field note" : "Ghi chú thực địa"}
                </label>
                <textarea
                  id="nx-tree-note"
                  rows={3}
                  maxLength={180}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    isEn
                      ? "Shoot flush status, curled tips, pruning date..."
                      : "Tình trạng cơi đọt, lá xoăn hay khỏe, ngày đã cắt tỉa..."
                  }
                  className="mt-1 w-full rounded-lg border border-[#E4DCCB] bg-[#FBF8F1]/60 p-3 text-sm text-[#1F241E] placeholder:text-[#7A8478] focus:border-[#24613A] focus:bg-white focus:outline-none"
                />
              </div>

              {formError ? (
                <p role="alert" className="text-xs font-medium text-[#A63A2B]">
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={saving}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#24613A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1B4B2C] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {saving
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? "Save to Logbook"
                      : "Lưu vào Sổ vườn"}
                </span>
              </button>
            </form>
          </section>

          {/* Right: Pending Reminders + Logbook Timeline */}
          <div className="space-y-5">
            {pendingTasks.length > 0 ? (
              <section className="rounded-xl border border-[#E6C99E] bg-[#FBF0DF]/55 p-4">
                <h3 className="text-xs font-semibold tracking-wide text-[#8A3F06]">
                  {isEn
                    ? "Follow-Up Checkpoints"
                    : "Nhắc việc kiểm tra lại vườn"}
                </h3>
                <div className="mt-2.5 divide-y divide-[#E6C99E]/70">
                  {pendingTasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1F241E]">
                          {isEn ? task.titleEn : task.titleVi}
                        </p>
                        <p className="text-xs text-[#525B50]">
                          {isEn ? task.reasonEn : task.reasonVi}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={onScanForTree}
                          className="min-h-[34px] rounded-md border border-[#E4DCCB] bg-white px-2.5 text-xs font-semibold text-[#24613A] hover:bg-[#E7F1EA]"
                        >
                          {isEn ? "Screen photo" : "Soi ảnh"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCompleteTask(task.id)}
                          className="min-h-[34px] rounded-md bg-[#24613A] px-2.5 text-xs font-semibold text-white hover:bg-[#1B4B2C]"
                        >
                          {isEn ? "Done" : "Xong"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissTask(task.id)}
                          className="min-h-[34px] rounded-md px-2 text-xs text-[#525B50] hover:text-[#1F241E]"
                        >
                          {isEn ? "Hide" : "Ẩn"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="rounded-xl border border-[#E4DCCB] bg-white">
              <div className="flex flex-col gap-3 border-b border-[#E4DCCB] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {filterButtons.map((btn) => {
                    const active = statusFilter === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setStatusFilter(btn.id)}
                        className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? "bg-[#24613A] text-white"
                            : "bg-[#F3EDE0]/70 text-[#525B50] hover:text-[#1F241E]"
                        }`}
                      >
                        {isEn ? btn.labelEn : btn.labelVi}
                      </button>
                    );
                  })}
                </div>

                <label className="relative block w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B756A]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isEn ? "Filter tree tag..." : "Lọc mã cây..."}
                    className="min-h-[36px] w-full rounded-md border border-[#E4DCCB] bg-[#FBF8F1]/60 pl-8 pr-2.5 text-xs text-[#1F241E] focus:border-[#24613A] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              {filteredEntries.length === 0 ? (
                <div className="p-8 text-center">
                  <NotebookPen className="mx-auto h-7 w-7 text-[#6B756A]" />
                  <p className="mt-2 font-serif text-lg font-medium text-[#1F241E]">
                    {entries.length === 0
                      ? isEn
                        ? "Your orchard logbook is empty"
                        : "Chưa có dòng ghi chép nào trong sổ vườn"
                      : isEn
                        ? "No matching tree entries"
                        : "Không có ghi chú khớp bộ lọc"}
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-[#525B50]">
                    {entries.length === 0
                      ? isEn
                        ? "Log your first tree on the left, or scan a leaf photo in Chat and mention a tree tag (like Tree #2)."
                        : "Hãy ghi dòng đầu tiên ở khung bên cạnh, hoặc nhắn kèm mã cây (ví dụ: Cây số 2) khi trò chuyện với trợ lý."
                      : isEn
                        ? "Try switching the status filter or clearing the search box."
                        : "Bạn thử đổi bộ lọc tình trạng hoặc xóa từ khóa tìm kiếm."}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E4DCCB]">
                  {filteredEntries.map((entry) => {
                    const meta = getStatusMeta(entry.statusLabel, isEn);
                    const StatusIcon = meta.Icon;
                    return (
                      <article key={entry.id} className="p-4 sm:px-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <h4 className="font-serif text-base font-semibold text-[#1F241E]">
                                {entry.treeTag}
                              </h4>
                              <span aria-hidden="true" className="text-[#CFC4AE]">
                                ·
                              </span>
                              <span className="text-xs font-medium text-[#525B50]">
                                {entry.variety}
                              </span>
                              <span aria-hidden="true" className="text-[#CFC4AE]">
                                ·
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.tone}`}
                              >
                                <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                                <span>{meta.label}</span>
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm leading-relaxed text-[#1F241E]">
                              {entry.note}
                            </p>
                            <p className="mt-1.5 text-[11px] text-[#6B756A] tabular-nums">
                              {formatEntryDate(entry.createdAt, isEn)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onAskAiAboutTree(entry)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#E4DCCB] bg-[#FBF8F1] px-2.5 text-xs font-semibold text-[#24613A] hover:bg-[#E7F1EA]"
                            >
                              <MessageSquareText className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">
                                {isEn ? "Ask AI" : "Hỏi AI"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={onScanForTree}
                              title={isEn ? "Screen leaf" : "Soi ảnh lá"}
                              aria-label={isEn ? "Screen leaf" : "Soi ảnh lá"}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
                            >
                              <Camera className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteEntry(entry.id)}
                              title={isEn ? "Delete note" : "Xóa ghi chú"}
                              aria-label={isEn ? "Delete note" : "Xóa ghi chú"}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#6B756A] hover:bg-[#FBEAE7] hover:text-[#A63A2B]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
