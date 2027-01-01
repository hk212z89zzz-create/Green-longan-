import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Flag,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  signInWithGooglePopup,
  signOutGoogle,
  useGoogleAuthUser,
} from "@/src/lib/googleAuth";
import type { AppLanguage } from "@/src/lib/storage";
import {
  checkIsReportAdmin,
  clearLocalUserReports,
  deleteRemoteUserReport,
  fetchGoogleUserReportsForAdmin,
  loadLocalUserReports,
  updateReportReceiverStatus,
} from "@/src/lib/userReports";
import {
  MAX_REPORT_NOTE_LEN,
  REPORT_CATEGORY_LABELS,
  REPORT_RECEIVER_LABEL,
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  buildUserReportsCsv,
  sanitizeReceiverNote,
  type LocalUserReportRecord,
  type RemoteUserReportRecord,
  type ReportReceiverStatus,
} from "@/src/shared/userReports";

interface DevReportInboxSectionProps {
  language: AppLanguage;
  open: boolean;
}

function formatDateTime(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(isEn ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function DevReportInboxSection({
  language,
  open,
}: DevReportInboxSectionProps) {
  const isEn = language === "en";
  const { user: googleUser } = useGoogleAuthUser();
  const [isReceiverAdmin, setIsReceiverAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    if (!open || !googleUser || !googleUser.emailVerified) {
      setIsReceiverAdmin(false);
      return;
    }
    void checkIsReportAdmin(googleUser.uid).then((ok) => {
      if (active) setIsReceiverAdmin(ok);
    });
    return () => {
      active = false;
    };
  }, [open, googleUser]);

  const [remoteReports, setRemoteReports] = useState<RemoteUserReportRecord[]>(
    []
  );
  const [localReports, setLocalReports] = useState<LocalUserReportRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refreshInbox = useCallback(async () => {
    setLocalReports(loadLocalUserReports());
    if (!isReceiverAdmin) {
      setRemoteReports([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await fetchGoogleUserReportsForAdmin();
      setRemoteReports(items);
      const nextNotes: Record<string, string> = {};
      for (const r of items) {
        if (r.receiverNote) nextNotes[r.id] = r.receiverNote;
      }
      setNoteDrafts(nextNotes);
    } catch {
      setErrorMsg(
        isEn
          ? "Could not load Google report inbox from Firestore."
          : "Chưa tải được hộp thư nhận báo lỗi từ Google / Firestore."
      );
    } finally {
      setLoading(false);
    }
  }, [isReceiverAdmin, isEn]);

  useEffect(() => {
    if (!open) return;
    void refreshInbox();
  }, [open, refreshInbox]);

  const handleGoogleSignIn = async (forceAccountSelect = false) => {
    if (authBusy) return;
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      const res = await signInWithGooglePopup(language, { forceAccountSelect });
      if (!res.ok) {
        setErrorMsg(res.error);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateStatus = async (
    reportId: string,
    status: ReportReceiverStatus
  ) => {
    if (savingId) return;
    setSavingId(reportId);
    setErrorMsg(null);
    try {
      const cleanNote = sanitizeReceiverNote(noteDrafts[reportId] ?? "");
      await updateReportReceiverStatus({
        reportId,
        receiverStatus: status,
        receiverNote: cleanNote,
      });
      setNoteDrafts((prev) => ({
        ...prev,
        [reportId]: cleanNote,
      }));
      setRemoteReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, receiverStatus: status, receiverNote: cleanNote }
            : r
        )
      );
    } catch {
      setErrorMsg(
        isEn
          ? "Failed to update report status."
          : "Chưa cập nhật được trạng thái báo lỗi."
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteRemote = async (reportId: string) => {
    if (deletingId) return;
    setDeletingId(reportId);
    setErrorMsg(null);
    try {
      await deleteRemoteUserReport(reportId);
      setRemoteReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch {
      setErrorMsg(
        isEn
          ? "Failed to delete report."
          : "Chưa xóa được báo lỗi trên Firestore."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const records = isReceiverAdmin ? remoteReports : localReports;
    if (records.length === 0) return;
    const csv = buildUserReportsCsv(records);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nhan-xanh-google-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-3 rounded-2xl border border-[#DCE2DB] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241E]">
            <Flag className="h-4 w-4 text-[#24613A]" />
            <span>
              {isEn
                ? `Feedback Inbox (${isReceiverAdmin ? remoteReports.length : localReports.length})`
                : `Hộp thư báo lỗi (${isReceiverAdmin ? remoteReports.length : localReports.length})`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#525B50]">
            {isEn
              ? `${REPORT_RECEIVER_LABEL.en} · anonymous submissions`
              : `${REPORT_RECEIVER_LABEL.vi} · nhận phản hồi ẩn danh`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isReceiverAdmin ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshInbox()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCE2DB] bg-[#F5F7F5] px-2.5 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#24613A] ${
                  loading ? "animate-spin" : ""
                }`}
              />
              <span>{isEn ? "Refresh" : "Tải lại"}</span>
            </button>
          ) : null}

          {(isReceiverAdmin ? remoteReports.length : localReports.length) > 0 ? (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCE2DB] bg-[#F5F7F5] px-2.5 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA]"
            >
              <Download className="h-3.5 w-3.5 text-[#24613A]" />
              <span>{isEn ? "Export CSV" : "Xuất CSV"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Google Receiver Auth Bar */}
      <div className="flex flex-col gap-2 rounded-xl border border-[#E3E7E2] bg-[#F5F7F5] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          {isReceiverAdmin ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#24613A]" />
          ) : (
            <Mail className="h-4 w-4 shrink-0 text-[#525B50]" />
          )}
          <div className="min-w-0">
            {googleUser ? (
              <div className="truncate font-semibold text-[#1F241E]">
                {googleUser.email}
                {isReceiverAdmin
                  ? isEn
                    ? " · Receiver verified"
                    : " · Đúng đầu nhận"
                  : !googleUser.emailVerified
                    ? isEn
                      ? " · Email not verified"
                      : " · Email chưa xác minh"
                    : isEn
                      ? " · Not authorized as inbox admin"
                      : " · Chưa có quyền quản trị hộp thư"}
              </div>
            ) : (
              <div className="font-medium text-[#525B50]">
                {isEn
                  ? "Sign in with an authorized Google admin account to view cloud reports"
                  : "Đăng nhập tài khoản Google quản trị để xem báo lỗi từ người dùng"}
              </div>
            )}
          </div>
        </div>

        {googleUser ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleSignIn(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCE2DB] bg-white px-2.5 text-xs font-semibold text-[#1F241E] transition hover:bg-[#E7F1EA]"
            >
              <span>{isEn ? "Switch Google" : "Đổi tài khoản"}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutGoogle()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCE2DB] bg-white px-2.5 text-xs font-semibold text-[#525B50] transition hover:bg-[#FBEAE7] hover:text-[#7A271C]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleSignIn(true)}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#24613A] px-3 text-xs font-semibold text-white transition hover:bg-[#1B4B2C] disabled:opacity-60"
          >
            {authBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogIn className="h-3.5 w-3.5" />
            )}
            <span>
              {isEn ? "Sign in Google receiver" : "Đăng nhập đầu nhận Google"}
            </span>
          </button>
        )}
      </div>

      {errorMsg ? (
        <p className="rounded-xl bg-[#FBEAE7] px-3 py-2 text-xs font-medium text-[#7A271C]">
          {errorMsg}
        </p>
      ) : null}

      {/* Cloud Receiver Inbox (when signed in with authorized /admins/{uid}) */}
      {isReceiverAdmin ? (
        loading && remoteReports.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-[#525B50]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#24613A]" />
            <span>
              {isEn ? "Loading Google inbox..." : "Đang tải báo lỗi từ Firestore..."}
            </span>
          </div>
        ) : remoteReports.length === 0 ? (
          <p className="text-xs text-[#525B50]">
            {isEn
              ? "No reports received in Google inbox yet."
              : "Chưa có báo lỗi nào được gửi tới hộp thư nhận."}
          </p>
        ) : (
          <ul className="max-h-72 divide-y divide-[#E3E7E2] overflow-y-auto rounded-xl border border-[#E3E7E2] bg-[#F5F7F5]">
            {remoteReports.map((r) => (
              <li key={r.id} className="space-y-2 px-3 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#1F241E] tabular-nums">
                    {REPORT_CATEGORY_LABELS[r.category][isEn ? "en" : "vi"]} · {r.rating}/5 · {r.language.toUpperCase()} · {r.deviceKind}
                  </span>
                  <span className="text-[11px] text-[#525B50] tabular-nums">
                    {formatDateTime(r.createdAtIso, isEn)}
                  </span>
                </div>

                <div className="text-[11px] text-[#355440]">
                  {isEn ? "From:" : "Từ:"}{" "}
                  <span className="font-mono">
                    {r.senderEmail || (isEn ? "Anonymous" : "Ẩn danh")}
                  </span>
                  {r.senderName ? ` (${r.senderName})` : ""}
                </div>

                {r.message ? (
                  <p className="leading-relaxed text-[#1F241E]">{r.message}</p>
                ) : null}

                {r.contextSummary ? (
                  <p className="text-[11px] text-[#525B50]">{r.contextSummary}</p>
                ) : null}

                {/* Receiver triage controls */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {REPORT_STATUSES.map((st) => {
                      const active = r.receiverStatus === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={savingId === r.id}
                          onClick={() => void handleUpdateStatus(r.id, st)}
                          className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                            active
                              ? "border-[#24613A] bg-[#24613A] text-white"
                              : "border-[#DCE2DB] bg-white text-[#1F241E] hover:bg-[#E7F1EA]"
                          }`}
                        >
                          {REPORT_STATUS_LABELS[st][isEn ? "en" : "vi"]}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={deletingId === r.id}
                      onClick={() => void handleDeleteRemote(r.id)}
                      aria-label={isEn ? "Delete report" : "Xóa báo lỗi"}
                      className="ml-auto inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E2B9B2] bg-[#FBEAE7] px-2 text-[11px] font-semibold text-[#7A271C] transition hover:bg-[#F5D8D3]"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{isEn ? "Delete" : "Xóa"}</span>
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={MAX_REPORT_NOTE_LEN}
                      value={noteDrafts[r.id] ?? ""}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [r.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        isEn
                          ? "Optional note sent back to sender..."
                          : "Ghi chú phản hồi lại cho người gửi (tùy chọn)..."
                      }
                      className="min-w-0 flex-1 rounded-lg border border-[#DCE2DB] bg-white px-2.5 py-1.5 text-[11px] text-[#1F241E] focus:border-[#24613A] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingId === r.id}
                      onClick={() =>
                        void handleUpdateStatus(r.id, r.receiverStatus)
                      }
                      className="inline-flex min-h-[32px] shrink-0 items-center rounded-lg border border-[#DCE2DB] bg-white px-2.5 text-[11px] font-semibold text-[#24613A] transition hover:bg-[#E7F1EA]"
                    >
                      {savingId === r.id
                        ? isEn
                          ? "Saving..."
                          : "Lưu..."
                        : isEn
                          ? "Save note"
                          : "Lưu ghi chú"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {/* Local device cache summary (when offline / non-admin testing) */}
      {localReports.length > 0 ? (
        <div className="border-t border-[#E3E7E2] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-[#525B50]">
            <span>
              {isEn
                ? `Local backup on this device (${localReports.length})`
                : `Bản sao lưu trên máy này (${localReports.length})`}
            </span>
            <button
              type="button"
              onClick={() => {
                clearLocalUserReports();
                setLocalReports([]);
              }}
              className="font-semibold text-[#7A271C] hover:underline"
            >
              {isEn ? "Clear local" : "Xóa bản lưu máy"}
            </button>
          </div>
          {!isReceiverAdmin ? (
            <ul className="max-h-40 divide-y divide-[#E3E7E2] overflow-y-auto rounded-xl border border-[#E3E7E2] bg-[#F5F7F5]">
              {localReports.map((r) => (
                <li key={r.id} className="space-y-0.5 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1F241E] tabular-nums">
                      {REPORT_CATEGORY_LABELS[r.category][isEn ? "en" : "vi"]} · {r.rating}/5
                    </span>
                    <span className="text-[11px] text-[#525B50]">
                      {r.syncStatus === "synced"
                        ? isEn
                          ? "Synced"
                          : "Đã đồng bộ"
                        : isEn
                          ? "Local only"
                          : "Trên máy"}
                    </span>
                  </div>
                  {r.message ? (
                    <p className="line-clamp-2 text-[11px] text-[#525B50]">
                      {r.message}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}