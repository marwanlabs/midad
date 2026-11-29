"use client";

import { openDB, type IDBPDatabase } from "idb";
import { normalizeArabic } from "./utils";

export interface CachedDictEntry {
  key: string; // `${dictionaryName}::${normalizedWord}`
  normalizedWord: string;
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}

const DB_NAME = "maktaba-dict-db";
const STORE_NAME = "entries";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (db.objectStoreNames.contains(STORE_NAME)) {
          db.deleteObjectStore(STORE_NAME);
        }
        const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("by_word", "normalizedWord", { unique: false });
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

export async function cacheWordInIndexedDB(entry: {
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}): Promise<void> {
  const normalizedWord = normalizeLookupKey(entry.word);
  if (!normalizedWord) return;
  try {
    const db = await getDb();
    await db.put(STORE_NAME, {
      key: `${entry.dictionaryName}::${normalizedWord}`,
      normalizedWord,
      word: entry.word,
      definition: entry.definition,
      sourceLang: entry.sourceLang,
      targetLang: entry.targetLang,
      dictionaryName: entry.dictionaryName,
    } satisfies CachedDictEntry);
  } catch {
    // ignore
  }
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
    const normalizedWord = normalizeLookupKey(entry.word);
    if (!normalizedWord) continue;
    await tx.store.put({
      key: `${entry.dictionaryName}::${normalizedWord}`,
      normalizedWord,
      word: entry.word,
      definition: entry.definition,
      sourceLang: entry.sourceLang,
      targetLang: entry.targetLang,
      dictionaryName: entry.dictionaryName,
    } satisfies CachedDictEntry);
  }
  await tx.done;

  return { count: await getDictionaryCount(), sources: data.sources };
}

/**
 * Generates candidate normalized keys for Arabic/English word auto-detection
 * (e.g., strips common Arabic prefixes: وال، بال، فال، كال، لل، ال، و، ف، ب، ك، ل)
 */
function buildLookupCandidates(word: string): string[] {
  const base = normalizeLookupKey(word);
  if (!base) return [];
  const candidates = new Set<string>([base]);

  // Arabic prefix stripping
  const prefixes = ["وال", "بال", "فال", "كال", "لل", "ال", "و", "ف", "ب", "ك", "ل"];
  for (const p of prefixes) {
    if (base.startsWith(p) && base.length - p.length >= 2) {
      candidates.add(base.slice(p.length));
    }
  }

  return Array.from(candidates);
}

/**
 * Returns ALL matching definitions across ALL installed dictionaries for a word.
 */
export async function lookupWordOfflineAll(word: string): Promise<CachedDictEntry[]> {
  const candidates = buildLookupCandidates(word);
  if (candidates.length === 0) return [];

  try {
    const count = await getDictionaryCount();
    if (count === 0) {
      await syncDictionariesToIndexedDB();
    }
    const db = await getDb();
    const seen = new Set<string>();
    const results: CachedDictEntry[] = [];

    for (const candidate of candidates) {
      const matches = (await db.getAllFromIndex(
        STORE_NAME,
        "by_word",
        candidate
      )) as CachedDictEntry[];
      for (const m of matches) {
        if (!seen.has(m.key)) {
          seen.add(m.key);
          results.push(m);
        }
      }
      if (results.length > 0) break;
    }

    return results;
  } catch (err) {
    console.warn("Offline dictionary lookup failed:", err);
    return [];
  }
}

export async function lookupWordOffline(word: string): Promise<CachedDictEntry | null> {
  const all = await lookupWordOfflineAll(word);
  return all[0] || null;
}
