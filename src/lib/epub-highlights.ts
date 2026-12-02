"use client";

import type { Rendition } from "epubjs";

export interface DomHighlightItem {
  id: string;
  cfiRange: string;
  fill: string;
  selectedText?: string;
}

/**
 * Unwraps all previously injected <mark data-midad-ann-id> elements in a document
 * and normalizes adjacent text nodes so CFI offsets remain 100% intact.
 */
export function clearDomHighlights(doc: Document): void {
  const marks = doc.querySelectorAll("mark[data-midad-ann-id]");
  const parents = new Set<Node>();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parents.add(parent);
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });
  parents.forEach((p) => {
    try {
      p.normalize();
    } catch {
      // ignore
    }
  });
}

/**
 * Clears all injected <mark> elements from every currently rendered iframe in a Rendition.
 * MUST be called before rendition.display(cfi) so epubjs's EpubCFI.toRange() always
 * resolves against the unmutated EPUB DOM and never throws IndexSizeError.
 */
export function clearDomHighlightsFromRendition(rendition: Rendition): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contentsList = (rendition.getContents() as any) || [];
    const arr = Array.isArray(contentsList) ? contentsList : [contentsList];
    for (const contents of arr) {
      const doc: Document | undefined = contents?.document;
      if (doc) clearDomHighlights(doc);
    }
  } catch {
    // ignore
  }
}

interface TextSlice {
  annId: string;
  fill: string;
  start: number;
  end: number;
}

function collectSlicesFromRange(
  doc: Document,
  range: Range,
  annId: string,
  fill: string,
  slicesByNode: Map<Text, TextSlice[]>
): void {
  const root =
    range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;
  if (!root) return;

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    try {
      if (!range.intersectsNode(node)) continue;
    } catch {
      continue;
    }

    const textNode = node as Text;
    const len = textNode.nodeValue?.length ?? 0;
    const start =
      textNode === range.startContainer ? Math.max(0, Math.min(range.startOffset, len)) : 0;
    const end =
      textNode === range.endContainer ? Math.max(0, Math.min(range.endOffset, len)) : len;

    if (end <= start) continue;

    const list = slicesByNode.get(textNode) || [];
    list.push({ annId, fill, start, end });
    slicesByNode.set(textNode, list);
  }
}

/**
 * Fallback range resolver when an existing highlight's CFI offset was recorded
 * against a slightly different DOM (e.g. a paragraph that already had a <mark>).
 * Only runs when the highlight's CFI belongs to the currently rendered spine section.
 */
function findTextRangeInDocument(doc: Document, needle: string): Range | null {
  const clean = needle.trim();
  if (clean.length < 2 || !doc.body) return null;

  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const val = node.nodeValue;
    if (!val) continue;
    const idx = val.indexOf(clean);
    if (idx !== -1) {
      try {
        const r = doc.createRange();
        r.setStart(node, idx);
        r.setEnd(node, idx + clean.length);
        return r;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Applies all highlights for the currently rendered EPUB.js contents using
 * native inline <mark> elements instead of epubjs's SVG marks-pane overlay.
 *
 * Resolves ALL highlight ranges against the clean, unmutated DOM FIRST, then
 * wraps text slices in descending offset order per text node so multiple
 * highlights in the same paragraph never corrupt each other's CFI offsets.
 */
export function applyDomHighlightsToRendition(
  rendition: Rendition,
  items: DomHighlightItem[]
): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contentsList = (rendition.getContents() as any) || [];
    const arr = Array.isArray(contentsList) ? contentsList : [contentsList];

    for (const contents of arr) {
      const doc: Document | undefined = contents?.document;
      if (!doc) continue;

      clearDomHighlights(doc);

      const cfiBase: string = contents?.cfiBase || "";
      const slicesByNode = new Map<Text, TextSlice[]>();

      // Phase 1: Resolve all ranges on the clean, unmutated DOM
      for (const item of items) {
        let range: Range | null = null;
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          range = (contents as any).range?.(item.cfiRange) || null;
        } catch {
          range = null;
        }

        // Same-chapter text fallback if CFI offset was shifted
        if (
          (!range || range.collapsed) &&
          item.selectedText &&
          cfiBase &&
          item.cfiRange.includes(cfiBase)
        ) {
          range = findTextRangeInDocument(doc, item.selectedText);
        }

        if (range && !range.collapsed) {
          collectSlicesFromRange(doc, range, item.id, item.fill, slicesByNode);
        }
      }

      // Phase 2: Wrap slices back-to-front per text node so earlier offsets stay valid
      for (const [textNode, slices] of slicesByNode.entries()) {
        // Sort descending by start offset
        slices.sort((a, b) => b.start - a.start);
        let lastStart = Infinity;

        for (const slice of slices) {
          const clampedEnd = Math.min(slice.end, lastStart);
          if (clampedEnd <= slice.start) continue;
          lastStart = slice.start;

          try {
            const subRange = doc.createRange();
            subRange.setStart(textNode, slice.start);
            subRange.setEnd(textNode, clampedEnd);

            const mark = doc.createElement("mark");
            mark.setAttribute("data-midad-ann-id", slice.annId);
            mark.style.setProperty("background-color", slice.fill, "important");
            mark.style.color = "inherit";
            mark.style.borderRadius = "3px";
            mark.style.padding = "0 1px";
            mark.style.cursor = "pointer";
            subRange.surroundContents(mark);
          } catch {
            // skip if a sub-range cannot be surrounded cleanly
          }
        }
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Strips a CFI range/character offset down to its chapter-level base CFI
 * (e.g. "epubcfi(/6/14!/4/2/1:216)" -> "epubcfi(/6/14!/4/2)") as a safe
 * fallback when epubjs throws IndexSizeError on a stale character offset.
 */
export function toFallbackChapterCfi(cfi: string): string | null {
  if (!cfi.startsWith("epubcfi(")) return null;
  const bangIdx = cfi.indexOf("!");
  if (bangIdx === -1) return null;
  // Take up to the first element step after "!" without comma or character offset
  const base = cfi.slice(0, bangIdx + 1) + "/4)";
  return base !== cfi ? base : null;
}
