/**
 * Shared schema constants, validation, and CSV export helpers for simplified
 * write-only user bug reports & star ratings (no login required to submit;
 * readable only by verified maintainers authorized via `/admins/{uid}`).
 *
 * IMPORTANT: Keep all constants and regex patterns verbatim synchronized with
 * `firebase-blueprint.json` and `firestore.rules` (/user_reports/{reportId}).
 */

export const REPORT_RECEIVER_INBOX = "project_inbox";
export const REPORT_RECEIVER_LABEL: { vi: string; en: string } = {
  vi: "Hộp thư quản trị dự án",
  en: "Project maintainer inbox",
};

export const REPORT_CATEGORIES = [
  "bug",
  "wrong_scan",
  "wrong_answer",
  "suggestion",
  "other",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUSES = ["new", "reviewed", "resolved"] as const;
export type ReportReceiverStatus = (typeof REPORT_STATUSES)[number];

export type ReportLanguage = "vi" | "en";
export type ReportDeviceKind = "mobile" | "tablet" | "desktop";
export type ReportSyncStatus = "synced" | "local_only" | "failed";

export const MAX_REPORT_MESSAGE_LEN = 600;
export const MAX_REPORT_CONTEXT_LEN = 280;
export const MAX_REPORT_EMAIL_LEN = 160;
export const MAX_REPORT_NAME_LEN = 80;
export const MAX_REPORT_NOTE_LEN = 400;
export const MAX_LOCAL_REPORTS = 50;
export const VALID_REPORT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export interface UserReportInput {
  category: string;
  rating: number;
  message: string;
  language: ReportLanguage;
  deviceKind: ReportDeviceKind;
  includeContext: boolean;
  contextSummary?: string;
  consentGiven: boolean;
}

export interface SanitizedUserReport {
  category: ReportCategory;
  rating: number;
  message: string;
  language: ReportLanguage;
  deviceKind: ReportDeviceKind;
  includeContext: boolean;
  contextSummary?: string;
  consentGiven: true;
  receiverInbox: string;
  receiverStatus: ReportReceiverStatus;
}

export interface LocalUserReportRecord extends SanitizedUserReport {
  id: string;
  createdAtIso: string;
  syncStatus: ReportSyncStatus;
  syncError?: string;
  senderUid?: string;
  senderEmail?: string;
  senderName?: string;
  receiverNote?: string;
}

export interface RemoteUserReportRecord extends SanitizedUserReport {
  id: string;
  senderUid?: string;
  senderEmail?: string;
  senderName?: string;
  receiverNote?: string;
  createdAtIso: string;
  updatedAtIso?: string;
}

export const REPORT_CATEGORY_LABELS: Record<
  ReportCategory,
  { vi: string; en: string }
> = {
  bug: { vi: "Lỗi kỹ thuật", en: "Technical bug" },
  wrong_scan: { vi: "Quét ảnh chưa đúng", en: "Wrong leaf scan" },
  wrong_answer: { vi: "Trả lời chưa sát ý", en: "Unhelpful answer" },
  suggestion: { vi: "Góp ý tính năng", en: "Feature suggestion" },
  other: { vi: "Ý kiến khác", en: "Other feedback" },
};

export const REPORT_STATUS_LABELS: Record<
  ReportReceiverStatus,
  { vi: string; en: string }
> = {
  new: { vi: "Mới nhận", en: "New" },
  reviewed: { vi: "Đã xem", en: "Reviewed" },
  resolved: { vi: "Đã xử lý", en: "Resolved" },
};

const REPORT_CATEGORY_SET = new Set<string>(REPORT_CATEGORIES);
const REPORT_STATUS_SET = new Set<string>(REPORT_STATUSES);
const DEVICE_KIND_SET = new Set<string>(["mobile", "tablet", "desktop"]);

export function stripControlAndTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isValidReportStatus(val: string): val is ReportReceiverStatus {
  return REPORT_STATUS_SET.has(val);
}

export function sanitizeReceiverNote(raw: string): string {
  return stripControlAndTags(String(raw || "")).slice(0, MAX_REPORT_NOTE_LEN);
}

export function validateUserReportInput(input: UserReportInput):
  | { ok: true; value: SanitizedUserReport }
  | { ok: false; errorVi: string; errorEn: string } {
  if (!REPORT_CATEGORY_SET.has(input.category)) {
    return {
      ok: false,
      errorVi: "Vui lòng chọn loại phản hồi hợp lệ.",
      errorEn: "Please pick a valid feedback category.",
    };
  }

  const ratingInt = Math.round(Number(input.rating));
  if (!Number.isFinite(ratingInt) || ratingInt < 1 || ratingInt > 5) {
    return {
      ok: false,
      errorVi: "Vui lòng chấm từ 1 đến 5 sao.",
      errorEn: "Please choose a rating between 1 and 5 stars.",
    };
  }

  if (input.consentGiven !== true) {
    return {
      ok: false,
      errorVi: "Vui lòng xác nhận gửi phản hồi trước khi gửi.",
      errorEn: "Please confirm report submission first.",
    };
  }

  const cleanMessage = stripControlAndTags(String(input.message || "")).slice(
    0,
    MAX_REPORT_MESSAGE_LEN
  );

  const lang: ReportLanguage = input.language === "en" ? "en" : "vi";
  const deviceKind: ReportDeviceKind = DEVICE_KIND_SET.has(input.deviceKind)
    ? input.deviceKind
    : "desktop";

  const includeContext = Boolean(input.includeContext);
  const cleanContext =
    includeContext && input.contextSummary
      ? stripControlAndTags(String(input.contextSummary)).slice(
          0,
          MAX_REPORT_CONTEXT_LEN
        )
      : "";

  const value: SanitizedUserReport = {
    category: input.category as ReportCategory,
    rating: ratingInt,
    message: cleanMessage,
    language: lang,
    deviceKind,
    includeContext,
    consentGiven: true,
    receiverInbox: REPORT_RECEIVER_INBOX,
    receiverStatus: "new",
    ...(cleanContext ? { contextSummary: cleanContext } : {}),
  };

  return { ok: true, value };
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const s = value === undefined ? "" : String(value);
  // Mitigate spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^(?:[=+\-@\t\r]|\s+[=+\-@])/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildUserReportsCsv(
  records: readonly (LocalUserReportRecord | RemoteUserReportRecord)[]
): string {
  const header = [
    "id",
    "createdAtIso",
    "category",
    "rating",
    "language",
    "deviceKind",
    "senderEmail",
    "receiverInbox",
    "receiverStatus",
    "includeContext",
    "contextSummary",
    "message",
    "receiverNote",
  ].join(",");

  const rows = records.map((r) =>
    [
      escapeCsvCell(r.id),
      escapeCsvCell(r.createdAtIso),
      escapeCsvCell(r.category),
      escapeCsvCell(r.rating),
      escapeCsvCell(r.language),
      escapeCsvCell(r.deviceKind),
      escapeCsvCell(r.senderEmail ?? ""),
      escapeCsvCell(r.receiverInbox ?? REPORT_RECEIVER_INBOX),
      escapeCsvCell(r.receiverStatus ?? "new"),
      escapeCsvCell(r.includeContext),
      escapeCsvCell(r.contextSummary ?? ""),
      escapeCsvCell(r.message),
      escapeCsvCell(r.receiverNote ?? ""),
    ].join(",")
  );

  return [header, ...rows].join("\n");
}