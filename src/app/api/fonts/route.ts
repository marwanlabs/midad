import { NextRequest, NextResponse } from "next/server";

export interface GoogleFontItem {
  family: string;
  category: string;
  subsets: string[];
}

const FALLBACK_FONTS: GoogleFontItem[] = [
  { family: "Amiri", category: "Serif", subsets: ["arabic", "latin"] },
  { family: "Amiri Quran", category: "Serif", subsets: ["arabic", "latin"] },
  { family: "Cairo", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "Noto Naskh Arabic", category: "Serif", subsets: ["arabic", "latin"] },
  { family: "Noto Kufi Arabic", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "Tajawal", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "IBM Plex Sans Arabic", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "Scheherazade New", category: "Serif", subsets: ["arabic", "latin"] },
  { family: "Readex Pro", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "Aref Ruqaa", category: "Serif", subsets: ["arabic", "latin"] },
  { family: "Almarai", category: "Sans Serif", subsets: ["arabic", "latin"] },
  { family: "Literata", category: "Serif", subsets: ["latin"] },
  { family: "Merriweather", category: "Serif", subsets: ["latin"] },
  { family: "Lora", category: "Serif", subsets: ["latin"] },
  { family: "Inter", category: "Sans Serif", subsets: ["latin"] },
  { family: "Crimson Pro", category: "Serif", subsets: ["latin"] },
  { family: "EB Garamond", category: "Serif", subsets: ["latin"] },
  { family: "Source Serif 4", category: "Serif", subsets: ["latin"] },
  { family: "Roboto", category: "Sans Serif", subsets: ["latin"] },
];

let cachedFonts: GoogleFontItem[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function getAllGoogleFonts(): Promise<GoogleFontItem[]> {
  if (cachedFonts && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedFonts;
  }

  try {
    const res = await fetch("https://fonts.google.com/metadata/fonts", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let text = await res.text();
    // Google Fonts metadata endpoint prefixes JSON with ")]}'\n"
    if (text.startsWith(")]}'")) {
      text = text.slice(text.indexOf("\n") + 1);
    }
    const parsed = JSON.parse(text) as {
      familyMetadataList?: Array<{
        family: string;
        category: string;
        subsets?: string[];
      }>;
    };

    const list = (parsed.familyMetadataList || []).map((item) => ({
      family: item.family,
      category: item.category || "Sans Serif",
      subsets: Array.isArray(item.subsets) ? item.subsets : ["latin"],
    }));

    if (list.length > 0) {
      cachedFonts = list;
      cacheTimestamp = Date.now();
      return list;
    }
  } catch (err) {
    console.warn("Failed to fetch Google Fonts catalog, using fallback:", err);
  }

  return FALLBACK_FONTS;
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const subset = (request.nextUrl.searchParams.get("subset") || "all").toLowerCase();
  const limit = Math.min(100, Number(request.nextUrl.searchParams.get("limit") || 48));

  const all = await getAllGoogleFonts();

  let filtered = all;
  if (subset === "arabic") {
    filtered = filtered.filter((f) => f.subsets.includes("arabic"));
  } else if (subset === "latin") {
    filtered = filtered.filter((f) => f.subsets.includes("latin"));
  }

  if (q) {
    filtered = filtered.filter(
      (f) =>
        f.family.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({
    totalCatalog: all.length,
    totalMatches: filtered.length,
    fonts: filtered.slice(0, limit),
  });
}
