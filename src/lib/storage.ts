import path from "path";
import fs from "fs/promises";

export function getEpubStorageDir(): string {
  return path.resolve(process.env.EPUB_STORAGE_DIR || "./data/epubs");
}

export function getDictionaryStorageDir(): string {
  return path.resolve(process.env.DICTIONARY_STORAGE_DIR || "./data/dictionaries");
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}
