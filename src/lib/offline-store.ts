"use client";

import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "maktaba-offline-db";
const DB_VERSION = 1;

export interface OfflineBookMeta {
  id: string;
  title: string;
  author: string | null;
  language: string;
  hasCover: boolean;
  progress: { currentCfi: string; progressPercentage: number } | null;
  annotationsCount?: number;
  vocabularyCount?: number;
}

export interface SyncQueueItem {
  id?: number;
  type:
    | "progress"
    | "createAnnotation"
    | "updateAnnotation"
    | "deleteAnnotation"
    | "createVocab"
    | "toggleMastered"
    | "deleteVocab";
  payload: Record<string, unknown>;
  createdAt: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("books")) {
          db.createObjectStore("books", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("epubFiles")) {
          db.createObjectStore("epubFiles", { keyPath: "bookId" });
        }
        if (!db.objectStoreNames.contains("annotations")) {
          db.createObjectStore("annotations", { keyPath: "bookId" });
        }
        if (!db.objectStoreNames.contains("vocabulary")) {
          db.createObjectStore("vocabulary", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("syncQueue")) {
          db.createObjectStore("syncQueue", { keyPath: "id", autoIncrement: true });
        }
      },
    });
  }
  return dbPromise;
}

// --- Books Metadata Cache ---
export async function cacheBooksList(books: OfflineBookMeta[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction("books", "readwrite");
    for (const b of books) {
      await tx.store.put(b);
    }
    await tx.done;
  } catch {
    // ignore
  }
}

export async function getCachedBooksList(): Promise<OfflineBookMeta[]> {
  try {
    const db = await getDb();
    return (await db.getAll("books")) as OfflineBookMeta[];
  } catch {
    return [];
  }
}

export async function getCachedBook(bookId: string): Promise<OfflineBookMeta | null> {
  try {
    const db = await getDb();
    return ((await db.get("books", bookId)) as OfflineBookMeta | undefined) || null;
  } catch {
    return null;
  }
}

// --- EPUB Binary Offline Storage ---
export async function saveEpubOffline(bookId: string, buffer: ArrayBuffer): Promise<void> {
  const db = await getDb();
  await db.put("epubFiles", {
    bookId,
    buffer,
    savedAt: Date.now(),
  });
}

export async function downloadBookOffline(bookId: string): Promise<void> {
  const res = await fetch(`/api/books/${bookId}/file`);
  if (!res.ok) throw new Error("Failed to download EPUB");
  const buffer = await res.arrayBuffer();
  await saveEpubOffline(bookId, buffer);
}

export async function getOfflineEpub(bookId: string): Promise<ArrayBuffer | null> {
  try {
    const db = await getDb();
    const record = (await db.get("epubFiles", bookId)) as
      | { bookId: string; buffer: ArrayBuffer }
      | undefined;
    return record?.buffer || null;
  } catch {
    return null;
  }
}

export async function listOfflineBookIds(): Promise<string[]> {
  try {
    const db = await getDb();
    const keys = await db.getAllKeys("epubFiles");
    return keys.map(String);
  } catch {
    return [];
  }
}

export async function removeOfflineBook(bookId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete("epubFiles", bookId);
  } catch {
    // ignore
  }
}

// --- Annotations Cache per Book ---
export async function cacheBookAnnotations(
  bookId: string,
  annotations: unknown[]
): Promise<void> {
  try {
    const db = await getDb();
    await db.put("annotations", { bookId, annotations });
  } catch {
    // ignore
  }
}

export async function getCachedBookAnnotations<T = unknown>(bookId: string): Promise<T[]> {
  try {
    const db = await getDb();
    const rec = (await db.get("annotations", bookId)) as
      | { bookId: string; annotations: T[] }
      | undefined;
    return rec?.annotations || [];
  } catch {
    return [];
  }
}

// --- Vocabulary Cache ---
export async function cacheVocabularyList(items: Array<{ id: string }>): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction("vocabulary", "readwrite");
    for (const item of items) {
      await tx.store.put(item);
    }
    await tx.done;
  } catch {
    // ignore
  }
}

export async function getCachedVocabularyList<T = unknown>(): Promise<T[]> {
  try {
    const db = await getDb();
    return (await db.getAll("vocabulary")) as T[];
  } catch {
    return [];
  }
}

// --- Offline Mutation Sync Queue ---
export async function enqueueSync(
  type: SyncQueueItem["type"],
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const db = await getDb();
    await db.add("syncQueue", {
      type,
      payload,
      createdAt: Date.now(),
    } satisfies SyncQueueItem);
    window.dispatchEvent(new Event("maktaba-sync-queue-changed"));
  } catch {
    // ignore
  }
}

export async function getPendingSyncCount(): Promise<number> {
  try {
    const db = await getDb();
    return await db.count("syncQueue");
  } catch {
    return 0;
  }
}

export async function flushSyncQueue(): Promise<number> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;
  try {
    const db = await getDb();
    const items = (await db.getAll("syncQueue")) as SyncQueueItem[];
    if (items.length === 0) return 0;

    let synced = 0;
    for (const item of items) {
      try {
        let ok = false;
        if (item.type === "progress") {
          const r = await fetch("/api/progress", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.payload),
          });
          ok = r.ok;
        } else if (item.type === "createAnnotation") {
          const r = await fetch("/api/annotations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.payload),
          });
          ok = r.ok;
        } else if (item.type === "updateAnnotation") {
          const r = await fetch(`/api/annotations/${item.payload.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.payload.data ?? {}),
          });
          ok = r.ok || r.status === 404;
        } else if (item.type === "deleteAnnotation") {
          const r = await fetch(`/api/annotations/${item.payload.id}`, {
            method: "DELETE",
          });
          ok = r.ok || r.status === 404;
        } else if (item.type === "createVocab") {
          const r = await fetch("/api/vocabulary", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.payload),
          });
          ok = r.ok;
        } else if (item.type === "toggleMastered") {
          const r = await fetch(`/api/vocabulary/${item.payload.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mastered: item.payload.mastered }),
          });
          ok = r.ok || r.status === 404;
        } else if (item.type === "deleteVocab") {
          const r = await fetch(`/api/vocabulary/${item.payload.id}`, {
            method: "DELETE",
          });
          ok = r.ok || r.status === 404;
        }

        if (ok && item.id !== undefined) {
          await db.delete("syncQueue", item.id);
          synced++;
        }
      } catch {
        // stop flushing if network dropped again
        break;
      }
    }

    if (synced > 0) {
      window.dispatchEvent(new Event("maktaba-sync-queue-changed"));
    }
    return synced;
  } catch {
    return 0;
  }
}
