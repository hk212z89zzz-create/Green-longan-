/**
 * Persistent Long-Term Orchard Memory & Pending Agent Task Checkpoints (IndexedDB + localStorage fallback).
 *
 * Privacy-first: Zero PII (no user names, phone numbers, addresses, or raw GPS).
 * Stores only orchard tree/lot tags (e.g. "Cây số 2"), variety/status logs, and follow-up tasks.
 */

import {
  normalizeTreeTag,
  type AgentTaskCheckpoint,
  type OrchardTreeLogEntry,
} from "../shared/agentCore";

const DB_NAME = "nhan-xanh-orchard-memory";
const DB_VERSION = 1;
const STORE_TREES = "tree_logs";
const STORE_TASKS = "agent_tasks";
const LS_TREES_KEY = "nhan_xanh_orchard_trees_v1";
const LS_TASKS_KEY = "nhan_xanh_agent_tasks_v1";
const MAX_TREE_LOGS = 200;
const MAX_TASKS = 40;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openOrchardDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TREES)) {
        db.createObjectStore(STORE_TREES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_TASKS)) {
        db.createObjectStore(STORE_TASKS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open orchard DB"));
  });
}

function readLsArray<T>(key: string): T[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLsArray<T>(key: string, items: T[]): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues safely.
  }
}

export async function listTreeHistory(): Promise<OrchardTreeLogEntry[]> {
  if (!hasIndexedDb()) {
    return readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY);
  }
  try {
    const db = await openOrchardDb();
    return await new Promise<OrchardTreeLogEntry[]>((resolve) => {
      let settled = false;
      const finish = (items: OrchardTreeLogEntry[]) => {
        if (settled) return;
        settled = true;
        try {
          db.close();
        } catch {
          // Ignore close error
        }
        resolve(items);
      };
      const tx = db.transaction(STORE_TREES, "readonly");
      const store = tx.objectStore(STORE_TREES);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result)
          ? (req.result as OrchardTreeLogEntry[])
          : [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        finish(items.slice(-MAX_TREE_LOGS));
      };
      req.onerror = () => finish(readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY));
      tx.onabort = () => finish(readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY));
      tx.onerror = () => finish(readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY));
    });
  } catch {
    return readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY);
  }
}

export async function saveTreeObservation(input: {
  treeTag: string;
  variety?: string;
  statusLabel: OrchardTreeLogEntry["statusLabel"];
  confidence?: number | null;
  note: string;
  weatherRisk?: OrchardTreeLogEntry["weatherRisk"];
}): Promise<OrchardTreeLogEntry> {
  const cleanTag = input.treeTag.trim().slice(0, 48);
  const entry: OrchardTreeLogEntry = {
    id: `tree_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    treeTag: cleanTag,
    normalizedTag: normalizeTreeTag(cleanTag),
    variety: (input.variety || "Chưa rõ giống").trim().slice(0, 40),
    statusLabel: input.statusLabel,
    confidence:
      typeof input.confidence === "number" && Number.isFinite(input.confidence)
        ? Math.max(0, Math.min(1, input.confidence))
        : null,
    note: input.note.trim().slice(0, 180),
    weatherRisk: input.weatherRisk ?? "unknown",
    createdAt: new Date().toISOString(),
  };

  const existing = await listTreeHistory();
  const next = [...existing, entry].slice(-MAX_TREE_LOGS);
  writeLsArray(LS_TREES_KEY, next);

  if (hasIndexedDb()) {
    try {
      const db = await openOrchardDb();
      await new Promise<void>((resolve) => {
        const done = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          resolve();
        };
        const tx = db.transaction(STORE_TREES, "readwrite");
        tx.objectStore(STORE_TREES).put(entry);
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      });
    } catch {
      // localStorage already updated
    }
  }
  return entry;
}

export async function listPendingAgentTasks(): Promise<AgentTaskCheckpoint[]> {
  let items: AgentTaskCheckpoint[] = [];
  if (!hasIndexedDb()) {
    items = readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY);
  } else {
    try {
      const db = await openOrchardDb();
      items = await new Promise<AgentTaskCheckpoint[]>((resolve) => {
        let settled = false;
        const finish = (rows: AgentTaskCheckpoint[]) => {
          if (settled) return;
          settled = true;
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          resolve(rows);
        };
        const tx = db.transaction(STORE_TASKS, "readonly");
        const req = tx.objectStore(STORE_TASKS).getAll();
        req.onsuccess = () =>
          finish(
            Array.isArray(req.result) ? (req.result as AgentTaskCheckpoint[]) : []
          );
        req.onerror = () => finish(readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY));
        tx.onabort = () => finish(readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY));
        tx.onerror = () => finish(readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY));
      });
    } catch {
      items = readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY);
    }
  }
  return items
    .filter((t) => t.status === "pending")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
}

export async function createOrUpdateAgentTask(
  draft: Omit<AgentTaskCheckpoint, "id" | "createdAt" | "status">
): Promise<AgentTaskCheckpoint> {
  const existing = await listPendingAgentTasks();
  const dup = existing.find(
    (t) =>
      t.actionType === draft.actionType &&
      (t.treeTag ?? "") === (draft.treeTag ?? "") &&
      t.titleVi === draft.titleVi
  );
  if (dup) return dup;

  const task: AgentTaskCheckpoint = {
    ...draft,
    id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const all = [...readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY), task].slice(
    -MAX_TASKS
  );
  writeLsArray(LS_TASKS_KEY, all);

  if (hasIndexedDb()) {
    try {
      const db = await openOrchardDb();
      await new Promise<void>((resolve) => {
        const done = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          resolve();
        };
        const tx = db.transaction(STORE_TASKS, "readwrite");
        tx.objectStore(STORE_TASKS).put(task);
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      });
    } catch {
      // localStorage fallback saved
    }
  }
  return task;
}

export async function updateAgentTaskStatus(
  taskId: string,
  status: "done" | "dismissed"
): Promise<void> {
  const lsItems = readLsArray<AgentTaskCheckpoint>(LS_TASKS_KEY).map((t) =>
    t.id === taskId ? { ...t, status } : t
  );
  writeLsArray(LS_TASKS_KEY, lsItems);

  if (hasIndexedDb()) {
    try {
      const db = await openOrchardDb();
      await new Promise<void>((resolve) => {
        const done = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          resolve();
        };
        const tx = db.transaction(STORE_TASKS, "readwrite");
        const store = tx.objectStore(STORE_TASKS);
        const getReq = store.get(taskId);
        getReq.onsuccess = () => {
          const rec = getReq.result as AgentTaskCheckpoint | undefined;
          if (rec) {
            store.put({ ...rec, status });
          }
        };
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      });
    } catch {
      // Ignore error cleanly
    }
  }
}

export async function deleteTreeObservation(entryId: string): Promise<void> {
  const lsItems = readLsArray<OrchardTreeLogEntry>(LS_TREES_KEY).filter(
    (entry) => entry.id !== entryId
  );
  writeLsArray(LS_TREES_KEY, lsItems);

  if (hasIndexedDb()) {
    try {
      const db = await openOrchardDb();
      await new Promise<void>((resolve) => {
        const done = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
          resolve();
        };
        const tx = db.transaction(STORE_TREES, "readwrite");
        tx.objectStore(STORE_TREES).delete(entryId);
        tx.oncomplete = done;
        tx.onerror = done;
        tx.onabort = done;
      });
    } catch {
      // Ignore error cleanly
    }
  }
}

