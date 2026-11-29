import fs from "fs/promises";
import path from "path";
import zlib from "zlib";
import { getDictionaryStorageDir } from "./storage";

export interface DictionaryEntry {
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}

const STARTER_ENTRIES: DictionaryEntry[] = [
  { word: "ephemeral", definition: "Lasting for a very short time; transitory. (عابر، زائل)", sourceLang: "en", targetLang: "en/ar", dictionaryName: "Built-in Starter" },
  { word: "eloquent", definition: "Fluent or persuasive in speaking or writing. (فصيح، بليغ)", sourceLang: "en", targetLang: "en/ar", dictionaryName: "Built-in Starter" },
  { word: "serendipity", definition: "The occurrence of finding valuable or agreeable things not sought for. (صدفة سعيدة)", sourceLang: "en", targetLang: "en/ar", dictionaryName: "Built-in Starter" },
  { word: "ubiquitous", definition: "Present, appearing, or found everywhere. (منتشر في كل مكان)", sourceLang: "en", targetLang: "en/ar", dictionaryName: "Built-in Starter" },
  { word: "resilient", definition: "Able to withstand or recover quickly from difficult conditions. (مرن، قادر على التكيف)", sourceLang: "en", targetLang: "en/ar", dictionaryName: "Built-in Starter" },
  { word: "كتاب", definition: "مجموعة من الأوراق المكتوبة أو المطبوعة والمجموعة في مجلد. (Book)", sourceLang: "ar", targetLang: "ar/en", dictionaryName: "Built-in Starter" },
  { word: "معرفة", definition: "إدراك الشيء على ما هو عليه؛ العلم والفهم. (Knowledge)", sourceLang: "ar", targetLang: "ar/en", dictionaryName: "Built-in Starter" },
  { word: "حكمة", definition: "وضع الشيء في موضعه الصحيح؛ الصواب في القول والعمل. (Wisdom)", sourceLang: "ar", targetLang: "ar/en", dictionaryName: "Built-in Starter" },
  { word: "قراءة", definition: "تتبع الكلمات المكتوبة وفهم معانيها. (Reading)", sourceLang: "ar", targetLang: "ar/en", dictionaryName: "Built-in Starter" },
  { word: "بلاغة", definition: "مطابقة الكلام لمقتضى الحال مع فصاحته. (Eloquence / Rhetoric)", sourceLang: "ar", targetLang: "ar/en", dictionaryName: "Built-in Starter" },
];

/**
 * Parses a StarDict dictionary set (.ifo + .idx + .dict/.dict.dz).
 * Caps entries per dictionary to keep browser IndexedDB hydration fast.
 */
async function parseStarDictSet(
  dir: string,
  baseName: string,
  maxEntries = 10000
): Promise<DictionaryEntry[]> {
  const ifoPath = path.join(dir, `${baseName}.ifo`);
  const idxPath = path.join(dir, `${baseName}.idx`);
  const dictPath = path.join(dir, `${baseName}.dict`);
  const dictDzPath = path.join(dir, `${baseName}.dict.dz`);

  const ifoText = await fs.readFile(ifoPath, "utf-8");
  const bookNameMatch = ifoText.match(/^bookname=(.+)$/m);
  const dictName = bookNameMatch ? bookNameMatch[1].trim() : baseName;

  const idxBuf = await fs.readFile(idxPath);
  let dictBuf: Buffer;
  try {
    dictBuf = await fs.readFile(dictPath);
  } catch {
    const dzBuf = await fs.readFile(dictDzPath);
    dictBuf = zlib.gunzipSync(dzBuf);
  }

  const entries: DictionaryEntry[] = [];
  let offset = 0;

  while (offset < idxBuf.length && entries.length < maxEntries) {
    const nullPos = idxBuf.indexOf(0, offset);
    if (nullPos === -1 || nullPos + 9 > idxBuf.length) break;

    const word = idxBuf.subarray(offset, nullPos).toString("utf-8").trim();
    const dataOffset = idxBuf.readUInt32BE(nullPos + 1);
    const dataSize = idxBuf.readUInt32BE(nullPos + 5);
    offset = nullPos + 9;

    if (word && dataOffset + dataSize <= dictBuf.length) {
      const definition = dictBuf
        .subarray(dataOffset, dataOffset + dataSize)
        .toString("utf-8")
        .trim();
      if (definition) {
        entries.push({
          word,
          definition,
          sourceLang: /[\u0600-\u06FF]/.test(word) ? "ar" : "en",
          targetLang: /[\u0600-\u06FF]/.test(definition) ? "ar" : "en",
          dictionaryName: dictName,
        });
      }
    }
  }

  return entries;
}

export async function loadDictionariesFromDisk(): Promise<{
  entries: DictionaryEntry[];
  sources: string[];
}> {
  const dir = getDictionaryStorageDir();
  const entries: DictionaryEntry[] = [];
  const sources: string[] = [];

  try {
    const files = await fs.readdir(dir);

    // 1. Parse StarDict (.ifo) sets
    const ifoFiles = files.filter((f) => f.endsWith(".ifo"));
    for (const ifoFile of ifoFiles) {
      const baseName = ifoFile.replace(/\.ifo$/, "");
      try {
        const parsed = await parseStarDictSet(dir, baseName);
        entries.push(...parsed);
        sources.push(baseName);
      } catch (err) {
        console.warn(`Failed to parse StarDict ${baseName}:`, err);
      }
    }

    // 2. Parse optional custom JSON dictionaries ([{ word, definition, sourceLang?, targetLang? }])
    const jsonFiles = files.filter((f) => f.endsWith(".json"));
    for (const jsonFile of jsonFiles) {
      try {
        const raw = await fs.readFile(path.join(dir, jsonFile), "utf-8");
        const parsed = JSON.parse(raw) as Array<Partial<DictionaryEntry>>;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item.word && item.definition) {
              entries.push({
                word: item.word,
                definition: item.definition,
                sourceLang: item.sourceLang || "en",
                targetLang: item.targetLang || "ar",
                dictionaryName: jsonFile.replace(/\.json$/, ""),
              });
            }
          }
          sources.push(jsonFile);
        }
      } catch (err) {
        console.warn(`Failed to parse JSON dictionary ${jsonFile}:`, err);
      }
    }
  } catch {
    // Directory may not exist yet
  }

  if (entries.length === 0) {
    return {
      entries: STARTER_ENTRIES,
      sources: ["Built-in Starter (Mount StarDict files to /data/dictionaries)"],
    };
  }

  return { entries, sources };
}
