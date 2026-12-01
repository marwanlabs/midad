"use client";

import type { Rendition } from "epubjs";

export interface DomHighlightItem {
  id: string;
  cfiRange: string;
  fill: string;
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
 * Wraps every text node segment inside a DOM Range with an inline <mark> element.
 * Because <mark> lives directly inside the text flow, highlights NEVER drift or
 * misalign on RTL Arabic, custom Google Fonts, or CSS scale() zoom-out transforms,
 * and NEVER create an SVG overlay that blocks 3-zone tap navigation.
 */
function wrapRangeInMarks(
  doc: Document,
  range: Range,
  annId: string,
  fill: string
): void {
  const root =
    range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;
  if (!root) return;

  const textNodes: Text[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    try {
      if (range.intersectsNode(node)) {
        textNodes.push(node as Text);
      }
    } catch {
      // ignore detached nodes
    }
  }

  for (const textNode of textNodes) {
    const start =
      textNode === range.startContainer ? range.startOffset : 0;
    const end =
      textNode === range.endContainer
        ? range.endOffset
        : textNode.nodeValue?.length ?? 0;

    if (end <= start) continue;

    try {
      const subRange = doc.createRange();
      subRange.setStart(textNode, start);
      subRange.setEnd(textNode, end);

      const mark = doc.createElement("mark");
      mark.setAttribute("data-midad-ann-id", annId);
      mark.style.backgroundColor = fill;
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

/**
 * Applies all highlights for the currently rendered EPUB.js contents using
 * native inline <mark> elements instead of epubjs's SVG marks-pane overlay.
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

      for (const item of items) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const range: Range | null = (contents as any).range?.(item.cfiRange) || null;
          if (range && !range.collapsed) {
            wrapRangeInMarks(doc, range, item.id, item.fill);
          }
        } catch {
          // CFI belongs to a different chapter — skip silently
        }
      }
    }
  } catch {
    // ignore
  }
}
