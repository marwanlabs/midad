import { NextRequest, NextResponse } from "next/server";
import { isArabicText } from "@/lib/utils";

interface LookupEntry {
  word: string;
  definition: string;
  sourceLang: string;
  targetLang: string;
  dictionaryName: string;
}

export async function GET(request: NextRequest) {
  const rawWord = (request.nextUrl.searchParams.get("word") || "").trim();
  const cleanWord = rawWord
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .trim();

  if (!cleanWord) {
    return NextResponse.json({ entries: [] });
  }

  const entries: LookupEntry[] = [];
  const isAr = isArabicText(cleanWord);
  const sourceLang = isAr ? "ar" : "en";
  const targetLang = isAr ? "en" : "ar";

  // 1. Primary Smart Dictionary: Google Dictionary senses (dt=t&dt=bd&dt=md&dt=ss)
  // Handles virtually ALL inflected Arabic & English words with part-of-speech senses & definitions
  try {
    const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&dt=bd&dt=md&dt=ss&q=${encodeURIComponent(
      cleanWord
    )}`;
    const gRes = await fetch(gUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });

    if (gRes.ok) {
      const gData = await gRes.json();

      // Bilingual dictionary senses (index 1: [[pos, [terms...], ...], ...])
      const bd = Array.isArray(gData?.[1]) ? gData[1] : [];
      if (bd.length > 0) {
        const senseLines: string[] = [];
        for (const group of bd.slice(0, 4)) {
          const pos = typeof group?.[0] === "string" ? group[0] : "";
          const terms = Array.isArray(group?.[1])
            ? group[1].slice(0, 6).join("، ")
            : "";
          if (terms) {
            senseLines.push(pos ? `(${pos}) ${terms}` : terms);
          }
        }
        if (senseLines.length > 0) {
          entries.push({
            word: cleanWord,
            definition: senseLines.join(" • "),
            sourceLang,
            targetLang,
            dictionaryName: isAr
              ? "Google Dictionary (AR–EN)"
              : "Google Dictionary (EN–AR)",
          });
        }
      }

      // Monolingual definitions (index 12: [[pos, [[def, id, example], ...]], ...])
      const md = Array.isArray(gData?.[12]) ? gData[12] : [];
      if (md.length > 0) {
        const defLines: string[] = [];
        for (const group of md.slice(0, 3)) {
          const pos = typeof group?.[0] === "string" ? group[0] : "";
          const firstDef = group?.[1]?.[0]?.[0];
          if (typeof firstDef === "string" && firstDef.trim()) {
            defLines.push(pos ? `(${pos}) ${firstDef.trim()}` : firstDef.trim());
          }
        }
        if (defLines.length > 0) {
          entries.push({
            word: cleanWord,
            definition: defLines.join(" • "),
            sourceLang,
            targetLang: sourceLang,
            dictionaryName: isAr
              ? "المعجم اللغوي (AR–AR)"
              : "Lexicon Definitions (EN–EN)",
          });
        }
      }

      // Fallback to direct translation if neither bd nor md returned structured senses
      if (entries.length === 0 && Array.isArray(gData?.[0])) {
        const direct = gData[0]
          .map((c: unknown) => (Array.isArray(c) ? String(c[0] || "") : ""))
          .join("")
          .trim();
        if (direct && direct.toLowerCase() !== cleanWord.toLowerCase()) {
          entries.push({
            word: cleanWord,
            definition: direct,
            sourceLang,
            targetLang,
            dictionaryName: isAr
              ? "Google Dictionary (AR–EN)"
              : "Google Dictionary (EN–AR)",
          });
        }
      }
    }
  } catch (err) {
    console.warn("Google dictionary lookup failed:", err);
  }

  // 2. Enrich English words with Free Dictionary API (phonetics + detailed definitions)
  if (!isAr) {
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(
          cleanWord.toLowerCase()
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        const first = Array.isArray(data) ? data[0] : null;
        const phonetic = first?.phonetic ? `[${first.phonetic}] ` : "";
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
            definition: `${phonetic}${defs.join(" • ")}`,
            sourceLang: "en",
            targetLang: "en",
            dictionaryName: "Free Dictionary (EN–EN)",
          });
        }
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({ entries });
}
