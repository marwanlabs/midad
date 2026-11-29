"use client";

import { openDB, type IDBPDatabase } from "idb";
import { normalizeArabic } from "./utils";

export interface CachedDictEntry {
  key: string; // normalized lowercase lookup key
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}

const DB_NAME = "maktaba-dict-db";
const STORE_NAME = "entries";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export function normalizeLookupKey(word: string): string {
  return normalizeArabic(word)
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .trim();
}

export async function getDictionaryCount(): Promise<number> {
  const db = await getDb();
  return db.count(STORE_NAME);
}

export async function syncDictionariesToIndexedDB(force = false): Promise<{
  count: number;
  sources: string[];
}> {
  const existingCount = await getDictionaryCount();
  if (existingCount > 0 && !force) {
    return { count: existingCount, sources: ["IndexedDB Offline Cache"] };
  }

  const res = await fetch("/api/dictionaries");
  if (!res.ok) {
    throw new Error("Failed to fetch dictionary data");
  }
  const data = (await res.json()) as {
    entries: Array<{
      word: string;
      definition: string;
      sourceLang: string;
      targetLang: string;
      dictionaryName: string;
    }>;
    sources: string[];
  };

  const db = await getDb();
  const tx = db.transaction(STORE_NAME, "readwrite");
  for (const entry of data.entries) {
    const key = normalizeLookupKey(entry.word);
    if (!key) continue;
    await tx.store.put({
      key,
      word: entry.word,
      definition: entry.definition,
      sourceLang: entry.sourceLang,
      targetLang: entry.targetLang,
      dictionaryName: entry.dictionaryName,
    } satisfies CachedDictEntry);
  }
  await tx.done;

  return { count: data.entries.length, sources: data.sources };
}

export async function lookupWordOffline(word: string): Promise<CachedDictEntry | null> {
  const key = normalizeLookupKey(word);
  if (!key) return null;

  try {
    const count = await getDictionaryCount();
    if (count === 0) {
      await syncDictionariesToIndexedDB();
    }
    const db = await getDb();
    const exact = (await db.get(STORE_NAME, key)) as CachedDictEntry | undefined;
    if (exact) return exact;

    // Try stripping common Arabic definite article "ال"
    if (key.startsWith("ال") && key.length > 3) {
      const withoutAl = (await db.get(STORE_NAME, key.slice(2))) as CachedDictEntry | undefined;
      if (withoutAl) return withoutAl;
    }

    return null;
  } catch (err) {
    console.warn("Offline dictionary lookup failed:", err);
    return null;
  }
}
