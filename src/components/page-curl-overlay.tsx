"use client";

import { useLayoutEffect, useRef } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";

export interface EpubPageSnapshot {
  headHtml: string;
  bodyHtml: string;
  htmlDir: string;
  htmlStyle: string;
  bodyDir: string;
  bodyStyle: string;
  iframeWidth: number;
  iframeHeight: number;
  scrollLeft: number;
  scrollTop: number;
  containerWidth: number;
  containerHeight: number;
}

/**
 * Captures a pixel-identical snapshot of the currently visible EPUB.js page
 * by reading the active iframe's full <head>, <body>, styles, and exact
 * .epub-container scroll offset (works identically for LTR & RTL books).
 */
export function captureEpubPageSnapshot(
  viewerEl: HTMLDivElement | null
): EpubPageSnapshot | null {
  if (!viewerEl) return null;
  try {
    const iframe = viewerEl.querySelector("iframe") as HTMLIFrameElement | null;
    const doc = iframe?.contentDocument;
    if (!iframe || !doc?.body) return null;

    const epubContainer = viewerEl.querySelector(
      ".epub-container"
    ) as HTMLElement | null;
    const containerRect = (epubContainer || viewerEl).getBoundingClientRect();
    const iframeRect = iframe.getBoundingClientRect();

    return {
      headHtml: doc.head ? doc.head.innerHTML : "",
      bodyHtml: doc.body.innerHTML,
      htmlDir: doc.documentElement.getAttribute("dir") || "",
      htmlStyle: doc.documentElement.getAttribute("style") || "",
      bodyDir: doc.body.getAttribute("dir") || "",
      bodyStyle: doc.body.getAttribute("style") || "",
      iframeWidth: Math.max(
        iframe.offsetWidth || 0,
        Math.round(iframeRect.width),
        Math.round(containerRect.width)
      ),
      iframeHeight: Math.max(
        iframe.offsetHeight || 0,
        Math.round(iframeRect.height),
        Math.round(containerRect.height)
      ),
      scrollLeft: epubContainer ? epubContainer.scrollLeft : 0,
      scrollTop: epubContainer ? epubContainer.scrollTop : 0,
      containerWidth: Math.round(containerRect.width),
      containerHeight: Math.round(containerRect.height),
    };
  } catch {
    return null;
  }
}

interface PageCurlOverlayProps {
  snapshot: EpubPageSnapshot | null;
  spine: "left" | "right";
  curlProgress: MotionValue<number>;
  themeColors: {
    bg: string;
    fg: string;
    surface: string;
    border: string;
    isDark: boolean;
  };
}

/**
 * Computes the exact crease line (topX, botX in %) and curled back-face flap width
 * from a single unified equation so Page X's clip-path, the curled back-face flap,
 * and the cast shadow on Page Y are mathematically locked with ZERO gap or seam.
 */
function computeCrease(p: number, spine: "left" | "right") {
  const clamped = Math.max(0, Math.min(1, p));
  // Smooth bell curve for diagonal slant (bottom corner leads slightly, straightens near spine)
  const slant = Math.sin(clamped * Math.PI) * 11;
  // Curled back-face width grows smoothly in the middle of the turn and tucks away at 0 & 1
  const flapW = Math.sin(clamped * Math.PI) * 24 + (clamped > 0.005 && clamped < 0.995 ? 4 : 0);

  if (spine === "left") {
    // LTR Next / RTL Prev: page peels from right edge (100%) -> left spine (0%)
    const edge = 100 - clamped * 116;
    const topX = Math.max(-25, Math.min(100, edge + slant));
    const botX = Math.max(-25, Math.min(100, edge - slant));
    return { topX, botX, flapW };
  } else {
    // Arabic RTL Next / LTR Prev: page peels from left edge (0%) -> right spine (100%)
    const edge = -16 + clamped * 116;
    const topX = Math.max(0, Math.min(125, edge - slant));
    const botX = Math.max(0, Math.min(125, edge + slant));
    return { topX, botX, flapW };
  }
}

export function PageCurlOverlay({
  snapshot,
  spine,
  curlProgress,
  themeColors,
}: PageCurlOverlayProps) {
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const snapshotIframeRef = useRef<HTMLIFrameElement>(null);

  // Synchronously populate the snapshot iframe before paint (0ms flash, 100% pixel-identical)
  useLayoutEffect(() => {
    const iframe = snapshotIframeRef.current;
    const wrapper = scrollWrapperRef.current;
    if (!iframe || !snapshot) return;

    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      doc.open();
      doc.write(
        `<!DOCTYPE html><html${
          snapshot.htmlDir ? ` dir="${snapshot.htmlDir}"` : ""
        }${
          snapshot.htmlStyle
            ? ` style="${snapshot.htmlStyle.replace(/"/g, "&quot;")}"`
            : ""
        }><head>${snapshot.headHtml}</head><body${
          snapshot.bodyDir ? ` dir="${snapshot.bodyDir}"` : ""
        }${
          snapshot.bodyStyle
            ? ` style="${snapshot.bodyStyle.replace(/"/g, "&quot;")}"`
            : ""
        }>${snapshot.bodyHtml}</body></html>`
      );
      doc.close();
      if (wrapper) {
        wrapper.scrollLeft = snapshot.scrollLeft;
        wrapper.scrollTop = snapshot.scrollTop;
      }
    } catch {
      // ignore cross-origin or detached iframe errors
    }
  }, [snapshot]);

  // 1. Page X Front Clip Polygon (exact crease line)
  const pageXClipPath = useTransform(curlProgress, (p) => {
    const { topX, botX } = computeCrease(p, spine);
    const t = Math.max(0, Math.min(100, topX));
    const b = Math.max(0, Math.min(100, botX));
    if (spine === "left") {
      return `polygon(0% 0%, ${t}% 0%, ${b}% 100%, 0% 100%)`;
    }
    return `polygon(${t}% 0%, 100% 0%, 100% 100%, ${b}% 100%)`;
  });

  // 2. Curled Back-Face Flap Polygon (mathematically locked to the exact same crease!)
  const flapClipPath = useTransform(curlProgress, (p) => {
    const { topX, botX, flapW } = computeCrease(p, spine);
    if (spine === "left") {
      const outerTop = Math.max(0, Math.min(100, topX - flapW));
      const outerBot = Math.max(0, Math.min(100, botX - flapW));
      const innerTop = Math.max(0, Math.min(100, topX));
      const innerBot = Math.max(0, Math.min(100, botX));
      return `polygon(${outerTop}% 0%, ${innerTop}% 0%, ${innerBot}% 100%, ${outerBot}% 100%)`;
    } else {
      const innerTop = Math.max(0, Math.min(100, topX));
      const innerBot = Math.max(0, Math.min(100, botX));
      const outerTop = Math.max(0, Math.min(100, topX + flapW));
      const outerBot = Math.max(0, Math.min(100, botX + flapW));
      return `polygon(${innerTop}% 0%, ${outerTop}% 0%, ${outerBot}% 100%, ${innerBot}% 100%)`;
    }
  });

  // 3. Cast Shadow Polygon on Page Y (extends smoothly behind the lifting crease)
  const castShadowClipPath = useTransform(curlProgress, (p) => {
    const { topX, botX } = computeCrease(p, spine);
    const shadowW = 14 + Math.sin(p * Math.PI) * 10;
    if (spine === "left") {
      const innerTop = Math.max(0, Math.min(100, topX));
      const innerBot = Math.max(0, Math.min(100, botX));
      const farTop = Math.max(0, Math.min(100, topX + shadowW));
      const farBot = Math.max(0, Math.min(100, botX + shadowW));
      return `polygon(${innerTop}% 0%, ${farTop}% 0%, ${farBot}% 100%, ${innerBot}% 100%)`;
    } else {
      const farTop = Math.max(0, Math.min(100, topX - shadowW));
      const farBot = Math.max(0, Math.min(100, botX - shadowW));
      const innerTop = Math.max(0, Math.min(100, topX));
      const innerBot = Math.max(0, Math.min(100, botX));
      return `polygon(${farTop}% 0%, ${innerTop}% 0%, ${innerBot}% 100%, ${farBot}% 100%)`;
    }
  });

  const effectOpacity = useTransform(
    curlProgress,
    [0, 0.06, 0.5, 0.94, 1],
    [0, 1, 1, 0.9, 0]
  );

  // Cylindrical paper lighting gradient for the curled back-face
  const darkAlpha = themeColors.isDark ? 0.55 : 0.24;
  const highlightAlpha = themeColors.isDark ? 0.14 : 0.55;
  const flapBackground =
    spine === "left"
      ? `linear-gradient(90deg, rgba(0,0,0,${darkAlpha}) 0%, ${themeColors.surface} 14%, rgba(255,255,255,${highlightAlpha}) 48%, ${themeColors.bg} 78%, rgba(0,0,0,${darkAlpha * 0.85}) 100%)`
      : `linear-gradient(270deg, rgba(0,0,0,${darkAlpha}) 0%, ${themeColors.surface} 14%, rgba(255,255,255,${highlightAlpha}) 48%, ${themeColors.bg} 78%, rgba(0,0,0,${darkAlpha * 0.85}) 100%)`;

  const castShadowBackground =
    spine === "left"
      ? `linear-gradient(90deg, rgba(0,0,0,${themeColors.isDark ? 0.55 : 0.28}) 0%, rgba(0,0,0,${themeColors.isDark ? 0.22 : 0.1}) 45%, rgba(0,0,0,0) 100%)`
      : `linear-gradient(270deg, rgba(0,0,0,${themeColors.isDark ? 0.55 : 0.28}) 0%, rgba(0,0,0,${themeColors.isDark ? 0.22 : 0.1}) 45%, rgba(0,0,0,0) 100%)`;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none">
      {/* Layer 1: Soft Cast Shadow sweeping across Page Y underneath */}
      <motion.div
        className="absolute inset-0"
        style={{
          clipPath: castShadowClipPath,
          opacity: effectOpacity,
          background: castShadowBackground,
        }}
      />

      {/* Layer 2: Pixel-Identical Page X Front, clipped along the exact fold crease */}
      <motion.div
        className="absolute inset-0 overflow-hidden"
        style={{
          clipPath: pageXClipPath,
          backgroundColor: themeColors.bg,
        }}
      >
        {snapshot && (
          <div
            ref={scrollWrapperRef}
            className="h-full w-full overflow-hidden"
            style={{
              backgroundColor: themeColors.bg,
            }}
          >
            <iframe
              ref={snapshotIframeRef}
              title="Turning page snapshot"
              aria-hidden="true"
              tabIndex={-1}
              className="pointer-events-none block border-0"
              style={{
                width: `${snapshot.iframeWidth}px`,
                height: `${snapshot.iframeHeight}px`,
                backgroundColor: themeColors.bg,
              }}
            />
          </div>
        )}
      </motion.div>

      {/* Layer 3: Curled Paper Back-Face Flap (mathematically locked to the exact crease) */}
      <motion.div
        className="absolute inset-0"
        style={{
          clipPath: flapClipPath,
          opacity: effectOpacity,
          backgroundColor: themeColors.surface,
          backgroundImage: flapBackground,
        }}
      />
    </div>
  );
}
