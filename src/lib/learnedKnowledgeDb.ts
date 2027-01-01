/**
 * Browser-side IndexedDB + localStorage persistence for Trainable Local Text AI
 * & Anonymized Gap Questions for the External Gemini Bridge (v0.5).
 */

import {
  sanitizePlainText,
  validateAndScreenLearnedCandidate,
  type BridgeGapQuestion,
  type LearnedKnowledgeRecord,
} from "../shared/trainableKnowledge.ts";
import { stripDiacritics } from "../shared/textUtils.ts";
import { evaluateQueryAnswerQuality } from "../shared/skillBranchEngine.ts";
import { AUTO_BRIDGE_DEFAULT_ENABLED } from "../shared/selfPlayTrainer.ts";
import { registerLearnedEntriesInIndex } from "./localAiEngine.ts";

const DB_NAME = "nhan-xanh-learned-knowledge-v1";
const DB_VERSION = 1;
const STORE_ENTRIES = "learned_entries";
const STORE_GAPS = "gap_questions";
const LS_ENTRIES_KEY = "nhan_xanh_learned_entries_v1";
const LS_GAPS_KEY = "nhan_xanh_bridge_gaps_v1";
const MAX_GAP_QUESTIONS = 30;

function hasIdb(): boolean {
  return (
    typeof window !== "undefined" && typeof window.indexedDB !== "undefined"
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIdb()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        db.createObjectStore(STORE_ENTRIES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_GAPS)) {
        db.createObjectStore(STORE_GAPS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

function readLocalJson<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalJson<T>(key: string, rows: T[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export async function listLearnedEntries(): Promise<LearnedKnowledgeRecord[]> {
  if (hasIdb()) {
    try {
      const db = await openDb();
      const rows = await new Promise<LearnedKnowledgeRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_ENTRIES, "readonly");
        const req = tx.objectStore(STORE_ENTRIES).getAll();
        req.onsuccess = () => resolve((req.result as LearnedKnowledgeRecord[]) || []);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      });
      return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      // Fallback to localStorage below.
    }
  }
  return readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export async function saveLearnedEntry(
  raw: unknown,
  opts?: { approveImmediately?: boolean }
): Promise<{ ok: boolean; reason?: string; record: LearnedKnowledgeRecord }> {
  const checked = validateAndScreenLearnedCandidate(raw, {
    defaultSource: "user_taught",
    defaultStatus: opts?.approveImmediately ? "approved" : "pending",
  });
  if (!checked.ok) {
    return {
      ok: false,
      reason: checked.record.safetyNote || checked.reason,
      record: checked.record,
    };
  }

  const finalRecord: LearnedKnowledgeRecord = opts?.approveImmediately
    ? { ...checked.record, status: "approved", updatedAt: new Date().toISOString() }
    : checked.record;

  if (hasIdb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ENTRIES, "readwrite");
        tx.objectStore(STORE_ENTRIES).put(finalRecord);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
    } catch {
      const prev = readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY).filter(
        (r) => r.id !== finalRecord.id
      );
      writeLocalJson(LS_ENTRIES_KEY, [finalRecord, ...prev]);
    }
  } else {
    const prev = readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY).filter(
      (r) => r.id !== finalRecord.id
    );
    writeLocalJson(LS_ENTRIES_KEY, [finalRecord, ...prev]);
  }

  await hydrateLocalAiFromLearnedStore();
  return { ok: true, record: finalRecord };
}

export async function deleteLearnedEntry(id: string): Promise<void> {
  if (hasIdb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ENTRIES, "readwrite");
        tx.objectStore(STORE_ENTRIES).delete(id);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
    } catch {
      const prev = readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY).filter(
        (r) => r.id !== id
      );
      writeLocalJson(LS_ENTRIES_KEY, prev);
    }
  } else {
    const prev = readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY).filter(
      (r) => r.id !== id
    );
    writeLocalJson(LS_ENTRIES_KEY, prev);
  }
  await hydrateLocalAiFromLearnedStore();
}

export async function voteLearnedEntry(
  id: string,
  delta: 1 | -1
): Promise<LearnedKnowledgeRecord | null> {
  const all = await listLearnedEntries();
  const target = all.find((e) => e.id === id);
  if (!target) return null;
  const nextVotes = Math.max(0, target.helpfulVotes + delta);
  const nextBoost = Number(
    Math.max(0.7, Math.min(3.0, target.priorityBoost + delta * 0.15)).toFixed(2)
  );
  const updated: LearnedKnowledgeRecord = {
    ...target,
    helpfulVotes: nextVotes,
    priorityBoost: nextBoost,
    updatedAt: new Date().toISOString(),
  };
  await saveLearnedEntry(updated, {
    approveImmediately: updated.status === "approved",
  });
  return updated;
}

export async function hydrateLocalAiFromLearnedStore(): Promise<number> {
  const entries = await listLearnedEntries();
  const approved = entries.filter((e) => e.status === "approved");
  registerLearnedEntriesInIndex(approved);
  return approved.length;
}

export async function countPendingLearnedEntries(): Promise<number> {
  const entries = await listLearnedEntries();
  return entries.filter((e) => e.status === "pending").length;
}

export async function listGapQuestions(): Promise<BridgeGapQuestion[]> {
  if (hasIdb()) {
    try {
      const db = await openDb();
      const rows = await new Promise<BridgeGapQuestion[]>((resolve, reject) => {
        const tx = db.transaction(STORE_GAPS, "readonly");
        const req = tx.objectStore(STORE_GAPS).getAll();
        req.onsuccess = () => resolve((req.result as BridgeGapQuestion[]) || []);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      });
      return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch {
      // Fallback below.
    }
  }
  return readLocalJson<BridgeGapQuestion>(LS_GAPS_KEY).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export async function logUnresolvedQueryForBridge(
  query: string,
  language: "vi" | "en",
  reason = "no_direct_match"
): Promise<void> {
  const clean = sanitizePlainText(query, 220);
  if (clean.length < 8) return;
  const existing = await listGapQuestions();
  const normNew = stripDiacritics(clean);
  if (existing.some((g) => stripDiacritics(g.query) === normNew)) return;

  const item: BridgeGapQuestion = {
    id: `gap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    query: clean,
    language,
    reason,
    createdAt: new Date().toISOString(),
  };

  const trimmed = [item, ...existing].slice(0, MAX_GAP_QUESTIONS);
  if (hasIdb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_GAPS, "readwrite");
        const store = tx.objectStore(STORE_GAPS);
        store.clear();
        for (const g of trimmed) {
          store.put(g);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
      return;
    } catch {
      // Fall back to localStorage below.
    }
  }
  writeLocalJson(LS_GAPS_KEY, trimmed);
}

export async function clearGapQuestions(): Promise<void> {
  if (hasIdb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_GAPS, "readwrite");
        tx.objectStore(STORE_GAPS).clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
      return;
    } catch {
      // Fall back below.
    }
  }
  writeLocalJson(LS_GAPS_KEY, []);
}

const LS_TRAIN_RUNS_KEY = "nhan_xanh_train_runs_v1";
const LS_AUTO_TRAIN_LAST_KEY = "nhan_xanh_auto_train_last_v1";
const LS_AUTO_BRIDGE_PREF_KEY = "nhan_xanh_wifi_auto_bridge_v1";
const MAX_TRAIN_RUNS = 20;

export interface StoredTrainingRun {
  id: string;
  ranAt: string;
  trigger: "auto_wifi" | "manual";
  topicFilter: string;
  requested: number;
  accepted: number;
  rejectedSafety: number;
  rejectedDuplicate: number;
  avgScore: number;
  model: string;
}

export async function saveBatchLearnedCandidates(
  records: readonly LearnedKnowledgeRecord[]
): Promise<number> {
  if (records.length === 0) return 0;
  let saved = 0;
  if (hasIdb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ENTRIES, "readwrite");
        const store = tx.objectStore(STORE_ENTRIES);
        for (const rec of records) {
          store.put(rec);
          saved += 1;
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
      await hydrateLocalAiFromLearnedStore();
      return saved;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  const existing = readLocalJson<LearnedKnowledgeRecord>(LS_ENTRIES_KEY);
  const incomingIds = new Set(records.map((r) => r.id));
  const merged = [...records, ...existing.filter((e) => !incomingIds.has(e.id))];
  writeLocalJson(LS_ENTRIES_KEY, merged);
  await hydrateLocalAiFromLearnedStore();
  return records.length;
}

export async function approveMultipleLearnedEntries(
  ids: readonly string[]
): Promise<number> {
  if (ids.length === 0) return 0;
  const targetIds = new Set(ids);
  const all = await listLearnedEntries();
  const now = new Date().toISOString();
  const toUpdate = all
    .filter((e) => targetIds.has(e.id) && e.status !== "approved")
    .map((e) => ({ ...e, status: "approved" as const, updatedAt: now }));
  if (toUpdate.length === 0) return 0;
  return saveBatchLearnedCandidates(toUpdate);
}

export function listTrainingRuns(): StoredTrainingRun[] {
  return readLocalJson<StoredTrainingRun>(LS_TRAIN_RUNS_KEY).slice(
    0,
    MAX_TRAIN_RUNS
  );
}

export function saveTrainingRun(run: StoredTrainingRun): void {
  const prev = listTrainingRuns().filter((r) => r.id !== run.id);
  writeLocalJson(LS_TRAIN_RUNS_KEY, [run, ...prev].slice(0, MAX_TRAIN_RUNS));
}

export function getAutoTrainLastRunAt(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(LS_AUTO_TRAIN_LAST_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function markAutoTrainCompleted(ts: number = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_AUTO_TRAIN_LAST_KEY, String(ts));
  } catch {
    // Ignore storage quota errors.
  }
}

export function getAutoBridgePreference(): boolean {
  if (typeof window === "undefined") return AUTO_BRIDGE_DEFAULT_ENABLED;
  try {
    const raw = window.localStorage.getItem(LS_AUTO_BRIDGE_PREF_KEY);
    if (raw === null) return AUTO_BRIDGE_DEFAULT_ENABLED;
    return raw === "1" || raw === "true";
  } catch {
    return AUTO_BRIDGE_DEFAULT_ENABLED;
  }
}

export function setAutoBridgePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_AUTO_BRIDGE_PREF_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage quota errors.
  }
}

export async function autoLearnAndBranchQuery(
  query: string,
  answer: string,
  language: "vi" | "en"
): Promise<boolean> {
  const qClean = sanitizePlainText(query, 240);
  const aClean = sanitizePlainText(answer, 1200);
  if (qClean.length < 8 || aClean.length < 12) return false;

  const existing = await listLearnedEntries();
  const evalRes = evaluateQueryAnswerQuality({
    query: qClean,
    answer: aClean,
    language,
    existingRecords: existing,
  });

  if (
    evalRes.verdict === "skipped_noise" ||
    evalRes.verdict === "skipped_duplicate" ||
    evalRes.verdict === "rejected_safety"
  ) {
    return false;
  }

  // Always route newly auto-captured candidates through the quick-review queue.
  const approveImmediately = false;
  const isHighScoreDraft = evalRes.verdict === "approved";
  const now = new Date().toISOString();
  const candidate = {
    id: `branch_${evalRes.branchId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    category: evalRes.category,
    titleVi: qClean.slice(0, 90),
    titleEn: qClean.slice(0, 90),
    qVi: qClean,
    qEn: qClean,
    aVi: aClean,
    aEn: aClean,
    synonyms: evalRes.suggestedQuestionsVi.slice(0, 3).map((s) => s.slice(0, 48)),
    keywords: [
      `branch:${evalRes.branchId}`,
      "tu_hoc",
      "nhanh_ky_nang",
      evalRes.verdict,
    ],
    priorityBoost: isHighScoreDraft ? 1.35 : 1.0,
    helpfulVotes: isHighScoreDraft ? 1 : 0,
    source: "user_taught" as const,
    status: "pending" as const,
    seedOrigin: "gap" as const,
    questionStyle: evalRes.branchId,
    rubricScore: {
      total: evalRes.rubric.total,
      naturalness: evalRes.rubric.conciseness,
      novelty: Math.round((1 - evalRes.rubric.maxSimilarity) * 100),
      grounding: evalRes.rubric.grounding,
      maxSimilarity: evalRes.rubric.maxSimilarity,
      styleNotes: [
        ...evalRes.rubric.styleNotes,
        ...evalRes.issuesVi,
      ].slice(0, 5),
    },
    createdAt: now,
    updatedAt: now,
  };

  const res = await saveLearnedEntry(candidate, { approveImmediately });
  return res.ok;
}