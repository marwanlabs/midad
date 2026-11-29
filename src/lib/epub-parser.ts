import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import path from "path";
import { normalizeArabic, isArabicText } from "./utils";

export interface ParsedChapter {
  chapterId: string;
  textContent: string;
}

export interface ParsedEpub {
  title: string;
  author: string | null;
  language: string;
  coverBuffer: Buffer | null;
  coverExt: string | null;
  chapters: ParsedChapter[];
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function toArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractTextValue(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === "string") return val.trim() || null;
  if (typeof val === "object" && val !== null && "#text" in val) {
    const text = (val as { "#text"?: unknown })["#text"];
    return typeof text === "string" ? text.trim() || null : null;
  }
  if (Array.isArray(val) && val.length > 0) {
    return extractTextValue(val[0]);
  }
  return null;
}

export async function parseEpubBuffer(
  buffer: Buffer,
  fallbackFilename: string
): Promise<ParsedEpub> {
  const zip = await JSZip.loadAsync(buffer);
  const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
  });

  // 1. Locate OPF via META-INF/container.xml
  let opfPath = "";
  const containerFile = zip.file("META-INF/container.xml");
  if (containerFile) {
    const containerXml = await containerFile.async("string");
    const containerObj = xmlParser.parse(containerXml);
    const rootfiles = toArray(containerObj?.container?.rootfiles?.rootfile);
    opfPath = rootfiles[0]?.["@_full-path"] || "";
  }

  if (!opfPath) {
    // Fallback: find first .opf file in zip
    const opfEntry = Object.keys(zip.files).find((f) => f.endsWith(".opf"));
    if (opfEntry) opfPath = opfEntry;
  }

  const fallbackTitle = fallbackFilename.replace(/\.epub$/i, "");
  if (!opfPath || !zip.file(opfPath)) {
    return {
      title: fallbackTitle,
      author: null,
      language: "en",
      coverBuffer: null,
      coverExt: null,
      chapters: [],
    };
  }

  const opfDir = path.posix.dirname(opfPath);
  const opfXml = await zip.file(opfPath)!.async("string");
  const opfObj = xmlParser.parse(opfXml);
  const pkg = opfObj?.package || {};
  const metadata = pkg?.metadata || {};

  const title = extractTextValue(metadata.title) || fallbackTitle;
  const author = extractTextValue(metadata.creator) || null;
  const rawLang = (extractTextValue(metadata.language) || "").toLowerCase();

  // Build manifest map
  const manifestItems = toArray(pkg?.manifest?.item);
  const manifestById = new Map<
    string,
    { href: string; mediaType: string; properties: string }
  >();
  for (const item of manifestItems) {
    if (item?.["@_id"] && item?.["@_href"]) {
      manifestById.set(item["@_id"], {
        href: decodeURIComponent(item["@_href"]),
        mediaType: item["@_media-type"] || "",
        properties: item["@_properties"] || "",
      });
    }
  }

  // Extract Cover Image
  let coverBuffer: Buffer | null = null;
  let coverExt: string | null = null;

  let coverHref: string | null = null;
  // EPUB 3: properties="cover-image"
  for (const item of manifestById.values()) {
    if (item.properties.includes("cover-image")) {
      coverHref = item.href;
      break;
    }
  }
  // EPUB 2: <meta name="cover" content="cover-id" />
  if (!coverHref) {
    const metas = toArray(metadata.meta);
    const coverMeta = metas.find((m) => m?.["@_name"] === "cover");
    const coverId = coverMeta?.["@_content"];
    if (coverId && manifestById.has(coverId)) {
      coverHref = manifestById.get(coverId)!.href;
    }
  }
  // Fallback: manifest item with id containing "cover" and image media-type
  if (!coverHref) {
    for (const [id, item] of manifestById.entries()) {
      if (id.toLowerCase().includes("cover") && item.mediaType.startsWith("image/")) {
        coverHref = item.href;
        break;
      }
    }
  }

  if (coverHref) {
    const resolvedCoverPath =
      opfDir === "." ? coverHref : path.posix.join(opfDir, coverHref);
    const coverFile = zip.file(resolvedCoverPath);
    if (coverFile) {
      coverBuffer = await coverFile.async("nodebuffer");
      coverExt = path.posix.extname(coverHref) || ".jpg";
    }
  }

  // Extract Chapters from spine for Full-Text Search
  const spineRefs = toArray(pkg?.spine?.itemref);
  const chapters: ParsedChapter[] = [];
  let sampleText = "";

  for (const ref of spineRefs) {
    const idref = ref?.["@_idref"];
    if (!idref) continue;
    const manifestItem = manifestById.get(idref);
    if (!manifestItem) continue;

    const chapterPath =
      opfDir === "."
        ? manifestItem.href
        : path.posix.join(opfDir, manifestItem.href);
    const chapterFile = zip.file(chapterPath);
    if (!chapterFile) continue;

    const rawHtml = await chapterFile.async("string");
    const plainText = stripHtml(rawHtml);
    if (plainText.length > 0) {
      if (sampleText.length < 500) sampleText += " " + plainText;
      // Store both original and normalized Arabic text so PG full-text & ILIKE match tashkeel-agnostically
      const normalized = isArabicText(plainText)
        ? `${plainText}\n${normalizeArabic(plainText)}`
        : plainText;
      chapters.push({
        chapterId: idref,
        textContent: normalized,
      });
    }
  }

  const language = rawLang.startsWith("ar")
    ? "ar"
    : rawLang.startsWith("en")
      ? "en"
      : isArabicText(title + " " + sampleText)
        ? "ar"
        : "en";

  return {
    title: title.slice(0, 255),
    author: author ? author.slice(0, 255) : null,
    language,
    coverBuffer,
    coverExt,
    chapters,
  };
}
