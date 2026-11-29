import { NextRequest, NextResponse } from "next/server";
import { isArabicText, normalizeArabic } from "@/lib/utils";

interface LookupEntry {
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(request: NextRequest) {
  const rawWord = (request.nextUrl.searchParams.get("word") || "").trim();
  const cleanWord = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").trim();

  if (!cleanWord) {
    return NextResponse.json({ entries: [] });
  }

  const entries: LookupEntry[] = [];
  const isAr = isArabicText(cleanWord);

  try {
    if (!isAr) {
      // 1. English: Free Dictionary API (dictionaryapi.dev)
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(
          cleanWord.toLowerCase()
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        const first = Array.isArray(data) ? data[0] : null;
        const meanings = Array.isArray(first?.meanings) ? first.meanings : [];
        const defs: string[] = [];
        for (const m of meanings.slice(0, 3)) {
          const pos = m.partOfSpeech ? `(${m.partOfSpeech}) ` : "";
          const d = m.definitions?.[0]?.definition;
          if (d) defs.push(`${pos}${d}`);
        }
        if (defs.length > 0) {
          entries.push({
            word: first?.word || cleanWord,
            definition: defs.join(" • "),
            sourceLang: "en",
            targetLang: "en",
            dictionaryName: "Free Dictionary (EN–EN)",
          });
        }
      }
    } else {
      // 2. Arabic: Query Wiktionary REST API (Arabic & English Wiktionary)
      const candidates = [cleanWord, normalizeArabic(cleanWord)];
      const stripped = normalizeArabic(cleanWord).replace(/^(وال|بال|فال|كال|لل|ال)/, "");
      if (stripped && stripped.length >= 2 && !candidates.includes(stripped)) {
        candidates.push(stripped);
      }

      for (const candidate of candidates) {
        // English Wiktionary REST definition (often has clean Arabic->English definitions)
        try {
          const enWikt = await fetch(
            `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(
              candidate
            )}`,
            {
              headers: { "User-Agent": "MaktabaEpubReader/1.0" },
              cache: "no-store",
            }
          );
          if (enWikt.ok) {
            const wData = await enWikt.json();
            const arSection = Array.isArray(wData?.ar) ? wData.ar : [];
            const defs: string[] = [];
            for (const sec of arSection.slice(0, 2)) {
              const pos = sec.partOfSpeech ? `(${sec.partOfSpeech}) ` : "";
              const d = sec.definitions?.[0]?.definition;
              if (d) defs.push(`${pos}${stripHtmlTags(d)}`);
            }
            if (defs.length > 0) {
              entries.push({
                word: candidate,
                definition: defs.join(" • "),
                sourceLang: "ar",
                targetLang: "en",
                dictionaryName: "Wiktionary (AR–EN)",
              });
            }
          }
        } catch {
          // ignore
        }

        // Arabic Wiktionary extract (AR->AR)
        try {
          const arWikt = await fetch(
            `https://ar.wiktionary.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&format=json&titles=${encodeURIComponent(
              candidate
            )}`,
            {
              headers: { "User-Agent": "MaktabaEpubReader/1.0" },
              cache: "no-store",
            }
          );
          if (arWikt.ok) {
            const arData = await arWikt.json();
            const pages = arData?.query?.pages || {};
            const firstPage = Object.values(pages)[0] as
              | { extract?: string; missing?: string }
              | undefined;
            if (firstPage && !("missing" in firstPage) && firstPage.extract) {
              const cleanExtract = firstPage.extract
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 320);
              if (cleanExtract) {
                entries.push({
                  word: candidate,
                  definition: cleanExtract,
                  sourceLang: "ar",
                  targetLang: "ar",
                  dictionaryName: "ويكاموس العربي (AR–AR)",
                });
              }
            }
          }
        } catch {
          // ignore
        }

        if (entries.length > 0) break;
      }
    }
  } catch (err) {
    console.warn("Live dictionary lookup error:", err);
  }

  return NextResponse.json({ entries });
}
