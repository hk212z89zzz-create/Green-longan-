/**
 * Client-side persistence & write-only Firestore submission for simplified
 * user bug reports and star ratings (/user_reports/{reportId}).
 *
 * Anyone can submit without logging in (plus localStorage backup when offline).
 * Only authorized `/admins/{uid}` maintainers can read, triage, or delete reports.
 */

import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/src/lib/firebase";
import { detectDeviceKind } from "@/src/lib/submissions";
import {
  MAX_LOCAL_REPORTS,
  REPORT_RECEIVER_INBOX,
  VALID_REPORT_ID_RE,
  isValidReportStatus,
  sanitizeReceiverNote,
  validateUserReportInput,
  type LocalUserReportRecord,
  type RemoteUserReportRecord,
  type ReportCategory,
  type ReportLanguage,
  type ReportReceiverStatus,
} from "@/src/shared/userReports";

const STORAGE_KEY = "nhan_xanh_user_reports_v1";

function createReportId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const id = `rpt_${Date.now()}_${rand}`;
  return VALID_REPORT_ID_RE.test(id) ? id : `rpt_${Date.now()}`;
}

export async function checkIsReportAdmin(uid: string): Promise<boolean> {
  if (!uid || !VALID_REPORT_ID_RE.test(uid)) return false;
  try {
    const snap = await getDoc(doc(db, "admins", uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function loadLocalUserReports(): LocalUserReportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LocalUserReportRecord =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as LocalUserReportRecord).id === "string" &&
          typeof (item as LocalUserReportRecord).rating === "number"
      )
      .slice(0, MAX_LOCAL_REPORTS);
  } catch {
    return [];
  }
}

function saveLocalUserReports(records: LocalUserReportRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_LOCAL_REPORTS))
    );
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function clearLocalUserReports(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly.
  }
}

async function pushReportToFirestore(
  record: LocalUserReportRecord
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, error: "offline" };
  }

  const path = `user_reports/${record.id}`;
  const payload: Record<string, unknown> = {
    category: record.category,
    rating: record.rating,
    message: record.message,
    language: record.language,
    deviceKind: record.deviceKind,
    includeContext: record.includeContext,
    consentGiven: true,
    receiverInbox: REPORT_RECEIVER_INBOX,
    receiverStatus: "new",
    createdAt: serverTimestamp(),
  };
  if (record.contextSummary) {
    payload.contextSummary = record.contextSummary;
  }

  try {
    await setDoc(doc(db, "user_reports", record.id), payload);
    return { ok: true };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch (wrapped) {
      return {
        ok: false,
        error:
          wrapped instanceof Error
            ? wrapped.message.slice(0, 180)
            : "sync_failed",
      };
    }
    return { ok: false, error: "sync_failed" };
  }
}

export interface SubmitReportParams {
  category: ReportCategory;
  rating: number;
  message: string;
  language: ReportLanguage;
  includeContext: boolean;
  contextSummary?: string;
}

export interface SubmitReportResult {
  ok: boolean;
  record?: LocalUserReportRecord;
  error?: string;
}

export async function submitUserReport(
  params: SubmitReportParams
): Promise<SubmitReportResult> {
  const validated = validateUserReportInput({
    category: params.category,
    rating: params.rating,
    message: params.message,
    language: params.language,
    deviceKind: detectDeviceKind(),
    includeContext: params.includeContext,
    contextSummary: params.contextSummary,
    consentGiven: true,
  });

  if (!validated.ok) {
    return {
      ok: false,
      error: params.language === "en" ? validated.errorEn : validated.errorVi,
    };
  }

  const id = createReportId();
  const baseRecord: LocalUserReportRecord = {
    ...validated.value,
    id,
    createdAtIso: new Date().toISOString(),
    syncStatus: "local_only",
  };

  // Persist locally immediately so user feedback is never lost
  const existing = loadLocalUserReports();
  saveLocalUserReports([baseRecord, ...existing]);

  const remote = await pushReportToFirestore(baseRecord);
  const finalRecord: LocalUserReportRecord = remote.ok
    ? {
        ...baseRecord,
        syncStatus: "synced",
      }
    : {
        ...baseRecord,
        syncStatus: remote.error === "offline" ? "local_only" : "failed",
        syncError: remote.error,
      };

  const refreshed = loadLocalUserReports().map((r) =>
    r.id === id ? finalRecord : r
  );
  saveLocalUserReports(refreshed);

  return { ok: true, record: finalRecord };
}

export async function retrySyncUserReport(
  reportId: string
): Promise<LocalUserReportRecord | null> {
  const all = loadLocalUserReports();
  const target = all.find((r) => r.id === reportId);
  if (!target) return null;

  const remote = await pushReportToFirestore(target);
  const updated: LocalUserReportRecord = remote.ok
    ? {
        ...target,
        syncStatus: "synced",
        syncError: undefined,
      }
    : {
        ...target,
        syncStatus: remote.error === "offline" ? "local_only" : "failed",
        syncError: remote.error,
      };

  saveLocalUserReports(all.map((r) => (r.id === reportId ? updated : r)));
  return updated;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === "object" && "toDate" in val) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

function mapRemoteReportDoc(
  id: string,
  data: DocumentData
): RemoteUserReportRecord | null {
  if (!data || typeof data !== "object") return null;
  const cat = String(data.category || "other");
  const statusRaw = String(data.receiverStatus || "new");
  const langRaw = data.language === "en" ? "en" : "vi";
  const devRaw =
    data.deviceKind === "mobile" ||
    data.deviceKind === "tablet" ||
    data.deviceKind === "desktop"
      ? data.deviceKind
      : "desktop";

  return {
    id,
    category: (
      cat === "bug" ||
      cat === "wrong_scan" ||
      cat === "wrong_answer" ||
      cat === "suggestion" ||
      cat === "other"
        ? cat
        : "other"
    ) as ReportCategory,
    rating: Number(data.rating) || 5,
    message: typeof data.message === "string" ? data.message : "",
    language: langRaw,
    deviceKind: devRaw,
    includeContext: Boolean(data.includeContext),
    ...(typeof data.contextSummary === "string" && data.contextSummary
      ? { contextSummary: data.contextSummary }
      : {}),
    consentGiven: true,
    ...(typeof data.senderUid === "string" && data.senderUid
      ? { senderUid: data.senderUid }
      : {}),
    ...(typeof data.senderEmail === "string" && data.senderEmail
      ? { senderEmail: data.senderEmail }
      : {}),
    ...(typeof data.senderName === "string" && data.senderName
      ? { senderName: data.senderName }
      : {}),
    receiverInbox:
      typeof data.receiverInbox === "string"
        ? data.receiverInbox
        : REPORT_RECEIVER_INBOX,
    receiverStatus: isValidReportStatus(statusRaw) ? statusRaw : "new",
    ...(typeof data.receiverNote === "string" && data.receiverNote
      ? { receiverNote: data.receiverNote }
      : {}),
    createdAtIso: toIsoString(data.createdAt),
    ...(data.updatedAt ? { updatedAtIso: toIsoString(data.updatedAt) } : {}),
  };
}

/**
 * Maintainer-only query (authorized via /admins/{uid}) for the Dev Mode Google Report Inbox.
 */
export async function fetchGoogleUserReportsForAdmin(): Promise<
  RemoteUserReportRecord[]
> {
  const path = "user_reports";
  try {
    const q = query(
      collection(db, "user_reports"),
      orderBy("createdAt", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    const out: RemoteUserReportRecord[] = [];
    snap.forEach((docSnap) => {
      const mapped = mapRemoteReportDoc(docSnap.id, docSnap.data());
      if (mapped) out.push(mapped);
    });
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Receiver-only triage update on a specific report.
 */
export async function updateReportReceiverStatus(params: {
  reportId: string;
  receiverStatus: ReportReceiverStatus;
  receiverNote?: string;
}): Promise<void> {
  const path = `user_reports/${params.reportId}`;
  try {
    const cleanNote = sanitizeReceiverNote(params.receiverNote ?? "");
    await updateDoc(doc(db, "user_reports", params.reportId), {
      receiverStatus: params.receiverStatus,
      receiverNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Receiver-only deletion of a processed or spam report.
 */
export async function deleteRemoteUserReport(reportId: string): Promise<void> {
  const path = `user_reports/${reportId}`;
  try {
    await deleteDoc(doc(db, "user_reports", reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}