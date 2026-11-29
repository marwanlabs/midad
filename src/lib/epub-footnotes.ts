import type { Book } from "epubjs";

const FOOTNOTE_MARKER_REGEX =
  /^[\s\[\(\{]*([0-9\u0660-\u0669\u06F0-\u06F9]+|[*†‡§#])[\s\]\)\}]*$/;

const FOOTNOTE_HREF_REGEX =
  /#(fn|ftn|note|footnote|_ftn|endnote|h_|hashiya|margin|ref)/i;

/**
 * Detects whether an <a> element inside an EPUB chapter is a footnote reference.
 * Supports EPUB 3 (epub:type="noteref", role="doc-noteref") and
 * EPUB 2 / Shamela / Hindawi Arabic markers ([1], [١], (1), superscripts).
 */
export function isFootnoteLink(anchor: HTMLAnchorElement): boolean {
  const href = anchor.getAttribute("href") || "";
  if (!href || !href.includes("#")) return false;

  const epubType =
    anchor.getAttribute("epub:type") ||
    anchor.getAttributeNS("http://www.idpf.org/2007/ops", "type") ||
    "";
  const role = anchor.getAttribute("role") || "";

  if (epubType.includes("noteref") || role.includes("doc-noteref")) {
    return true;
  }

  const text = (anchor.textContent || "").trim();
  if (FOOTNOTE_MARKER_REGEX.test(text)) {
    return true;
  }

  if (anchor.closest("sup") || anchor.querySelector("sup")) {
    if (text.length <= 8) return true;
  }

  if (FOOTNOTE_HREF_REGEX.test(href)) {
    return true;
  }

  return false;
}

/**
 * Extracts clean plain text for a footnote target element by id (or legacy a[name]).
 */
export function extractFootnoteContent(
  doc: Document,
  targetId: string
): string | null {
  if (!targetId) return null;

  let el: Element | null = doc.getElementById(targetId);
  if (!el) {
    try {
      el = doc.querySelector(`a[name="${CSS.escape(targetId)}"]`);
    } catch {
      el = null;
    }
  }
  if (!el) return null;

  // If target is an empty anchor or tiny marker inside a paragraph/list-item, grab its block parent
  const rawText = (el.textContent || "").trim();
  let container: Element = el;
  if (
    rawText.length < 8 &&
    el.parentElement &&
    ["P", "LI", "DIV", "ASIDE", "DD", "TD"].includes(el.parentElement.tagName)
  ) {
    container = el.parentElement;
  }

  const clone = container.cloneNode(true) as Element;
  // Remove back-to-text links (↩, ↑, رجوع)
  clone.querySelectorAll("a").forEach((a) => {
    const t = (a.textContent || "").trim();
    if (/^[↩↑⌃⇧«»]|^رجوع$|^عودة$|^back$/i.test(t) || FOOTNOTE_MARKER_REGEX.test(t)) {
      a.remove();
    }
  });

  const cleaned = (clone.textContent || "")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.length > 0 ? cleaned : null;
}

export interface ResolvedFootnote {
  label: string;
  content: string;
  href: string;
}

/**
 * Resolves a footnote from either the current chapter Document or a cross-file XHTML document.
 */
export async function resolveFootnoteFromBook(
  book: Book,
  currentDoc: Document,
  currentSectionHref: string,
  anchor: HTMLAnchorElement
): Promise<ResolvedFootnote | null> {
  const rawHref = anchor.getAttribute("href") || "";
  const [filePart, hashPart] = rawHref.split("#");
  const targetId = hashPart ? decodeURIComponent(hashPart) : "";
  const label = (anchor.textContent || "").trim() || "Footnote";

  if (!targetId) return null;

  // 1. Try same-document lookup first
  if (!filePart) {
    const content = extractFootnoteContent(currentDoc, targetId);
    if (content) {
      return { label, content, href: rawHref };
    }
  }

  // 2. Cross-file lookup via EPUB.js book.load(...)
  try {
    let resolvedPath = filePart;
    if (filePart && currentSectionHref && !filePart.startsWith("/")) {
      const baseDir = currentSectionHref.includes("/")
        ? currentSectionHref.slice(0, currentSectionHref.lastIndexOf("/") + 1)
        : "";
      resolvedPath = baseDir + filePart;
    }

    if (resolvedPath) {
      const loaded = await book.load(resolvedPath);
      let targetDoc: Document | null = null;
      if (loaded instanceof Document) {
        targetDoc = loaded;
      } else if (typeof loaded === "string") {
        targetDoc = new DOMParser().parseFromString(loaded, "application/xhtml+xml");
      }
      if (targetDoc) {
        const content = extractFootnoteContent(targetDoc, targetId);
        if (content) {
          return { label, content, href: `${resolvedPath}#${targetId}` };
        }
      }
    }
  } catch {
    // ignore cross-file resolution errors
  }

  return null;
}
