"use client";

export interface SwallowCanvasOptions {
  targetEl: HTMLElement | null;
  buttonEl?: HTMLElement | null;
  binRect?: DOMRect | null;
  hasBin: boolean;
  particlesFromRight: boolean;
}

interface SampleRegion {
  left: number;
  top: number;
  width: number;
  height: number;
  r: number;
  g: number;
  b: number;
  weight: number;
}

interface DustParticle {
  startX: number;
  startY: number;
  scatterX: number;
  scatterY: number;
  destX: number;
  destY: number;
  size: number;
  r: number;
  g: number;
  b: number;
  baseAlpha: number;
  spawnDelay: number;
  duration: number;
  waveAmp: number;
  wavePhase: number;
  twinklePhase: number;
  isSquare: boolean;
}

/**
 * Resolves any valid CSS color string (rgb, rgba, oklch, hsl, hex, etc.)
 * into [r, g, b, a] bytes using a cached 1x1 offscreen canvas.
 */
function createColorResolver() {
  const cache = new Map<string, [number, number, number, number]>();
  let ctx: CanvasRenderingContext2D | null = null;

  return (cssColor: string | null | undefined): [number, number, number, number] => {
    if (!cssColor || cssColor === "transparent" || cssColor === "none") {
      return [0, 0, 0, 0];
    }
    const cached = cache.get(cssColor);
    if (cached) return cached;

    if (!ctx) {
      const c = document.createElement("canvas");
      c.width = 1;
      c.height = 1;
      ctx = c.getContext("2d", { willReadFrequently: true });
    }
    if (!ctx) return [160, 160, 175, 220];

    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const result: [number, number, number, number] = [
      data[0],
      data[1],
      data[2],
      data[3],
    ];
    cache.set(cssColor, result);
    return result;
  };
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Collects tight visual bounding boxes and computed colors from text nodes,
 * badges, switches, icons, and thumbnails inside `targetEl` while skipping
 * the delete button subtree.
 */
function collectSampleRegions(
  targetEl: HTMLElement,
  buttonEl: HTMLElement | null | undefined,
  resolveColor: (c: string | null | undefined) => [number, number, number, number]
): SampleRegion[] {
  const regions: SampleRegion[] = [];
  const targetRect = targetEl.getBoundingClientRect();
  if (targetRect.width <= 0 || targetRect.height <= 0) return regions;

  const isExcluded = (el: Element): boolean => {
    if (!buttonEl) return false;
    return el === buttonEl || buttonEl.contains(el);
  };

  const range = document.createRange();

  const walk = (node: Node, depth: number) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      if (!text || !text.trim()) return;
      const parent = node.parentElement;
      if (!parent || isExcluded(parent)) return;

      const style = getComputedStyle(parent);
      if (style.visibility === "hidden" || parseFloat(style.opacity) === 0) return;

      const [r, g, b, a] = resolveColor(style.color);
      if (a < 20) return;

      range.selectNodeContents(node);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const rect = rects[i];
        if (rect.width < 1 || rect.height < 1) continue;
        regions.push({
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          r,
          g,
          b,
          weight: 2.8,
        });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (isExcluded(el)) return;

    const style = getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) === 0
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;

    const tag = el.tagName.toLowerCase();

    // Sample SVG icons directly
    if (tag === "svg") {
      const stroke = resolveColor(style.stroke);
      const fill = resolveColor(style.fill);
      const color = resolveColor(style.color);
      const [r, g, b, a] =
        stroke[3] > 30 ? stroke : fill[3] > 30 ? fill : color;
      if (a > 20) {
        regions.push({
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          r,
          g,
          b,
          weight: 3.0,
        });
      }
      return;
    }

    // Sample images / thumbnails safely without CORS taint
    if (tag === "img") {
      const [r, g, b, a] = resolveColor(style.backgroundColor);
      regions.push({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        r: a > 30 ? r : 170,
        g: a > 30 ? g : 175,
        b: a > 30 ? b : 195,
        weight: 1.4,
      });
      return;
    }

    // Sample elements with a visible background (badges, toggles, pills, swatches, cards)
    const [br, bg, bb, ba] = resolveColor(style.backgroundColor);
    if (ba > 22) {
      const isOuterContainer = depth === 0;
      const areaRatio =
        (rect.width * rect.height) /
        Math.max(1, targetRect.width * targetRect.height);
      regions.push({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        r: br,
        g: bg,
        b: bb,
        // Give inner badges/toggles/pills high density; keep outer card background subtle
        weight: isOuterContainer ? 0.22 : areaRatio > 0.55 ? 0.35 : 2.4,
      });
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], depth + 1);
    }
  };

  walk(targetEl, 0);
  return regions;
}

/**
 * Generates 360–640 tiny pixel-dust particles positioned over the real visual
 * elements of `targetEl`, matching their computed colors and ready to stream
 * into the trash bin mouth (or disperse toward the inline-end edge).
 */
function buildDustParticles(options: SwallowCanvasOptions): DustParticle[] {
  const { targetEl, buttonEl, binRect, hasBin, particlesFromRight } = options;
  const resolveColor = createColorResolver();
  const targetRect = targetEl ? targetEl.getBoundingClientRect() : null;

  let destX: number;
  let destY: number;

  if (hasBin && binRect) {
    // Aim at the open mouth of the tilted bin (upper third, slightly toward incoming stream)
    destX =
      binRect.left +
      binRect.width * (particlesFromRight ? 0.58 : 0.42);
    destY = binRect.top + binRect.height * 0.34;
  } else if (targetRect) {
    destX = particlesFromRight ? targetRect.left - 24 : targetRect.right + 24;
    destY = targetRect.top + targetRect.height / 2;
  } else {
    return [];
  }

  let regions: SampleRegion[] = targetEl
    ? collectSampleRegions(targetEl, hasBin ? buttonEl : null, resolveColor)
    : [];

  // Fallback region when there is no targetEl (e.g. canvas/timeline clear)
  if (regions.length === 0) {
    const fallbackRect = targetRect
      ? {
          left: targetRect.left + 8,
          top: targetRect.top + 6,
          width: Math.max(24, targetRect.width - 16),
          height: Math.max(16, targetRect.height - 12),
        }
      : binRect
        ? {
            left: particlesFromRight
              ? binRect.right + 12
              : binRect.left - 84,
            top: binRect.top - 10,
            width: 72,
            height: binRect.height + 20,
          }
        : null;

    if (!fallbackRect) return [];

    const fgColor = resolveColor(
      getComputedStyle(targetEl || buttonEl || document.body).color
    );
    regions = [
      {
        ...fallbackRect,
        r: fgColor[3] > 20 ? fgColor[0] : 165,
        g: fgColor[3] > 20 ? fgColor[1] : 175,
        b: fgColor[3] > 20 ? fgColor[2] : 205,
        weight: 1,
      },
    ];
  }

  const area = targetRect ? targetRect.width * targetRect.height : 4800;
  const targetCount = Math.max(
    360,
    Math.min(640, Math.round(320 + Math.sqrt(area) * 1.45))
  );

  // Weighted sampling across regions
  const regionWeights = regions.map((reg) => {
    const regArea = Math.max(24, reg.width * reg.height);
    // Sublinear area scaling so small bright badges/toggles stay dense & vivid
    return Math.pow(regArea, 0.58) * reg.weight;
  });
  const totalWeight = regionWeights.reduce((sum, w) => sum + w, 0) || 1;

  const minX = targetRect
    ? targetRect.left
    : Math.min(...regions.map((r) => r.left));
  const maxX = targetRect
    ? targetRect.right
    : Math.max(...regions.map((r) => r.left + r.width));
  const spanX = Math.max(20, maxX - minX);

  const particles: DustParticle[] = [];

  for (let i = 0; i < targetCount; i++) {
    // Pick region proportionally
    let pick = Math.random() * totalWeight;
    let regionIdx = 0;
    for (let j = 0; j < regionWeights.length; j++) {
      pick -= regionWeights[j];
      if (pick <= 0) {
        regionIdx = j;
        break;
      }
    }
    const reg = regions[regionIdx];

    const startX = reg.left + Math.random() * reg.width;
    const startY = reg.top + Math.random() * reg.height;

    // Slight color variation + occasional bright Telegram-style sparkle fleck
    const isSparkle = Math.random() < 0.18;
    const jitter = (Math.random() - 0.5) * 32;
    const r = isSparkle
      ? clampByte(reg.r + (255 - reg.r) * 0.5)
      : clampByte(reg.r + jitter);
    const g = isSparkle
      ? clampByte(reg.g + (255 - reg.g) * 0.5)
      : clampByte(reg.g + jitter);
    const b = isSparkle
      ? clampByte(reg.b + (255 - reg.b) * 0.55)
      : clampByte(reg.b + jitter);

    // Normalized horizontal position from the bin side (0 = near bin, 1 = far edge)
    const distFromBinNorm = hasBin
      ? Math.min(1, Math.max(0, Math.abs(startX - destX) / spanX))
      : particlesFromRight
        ? Math.min(1, Math.max(0, (maxX - startX) / spanX))
        : Math.min(1, Math.max(0, (startX - minX) / spanX));

    // Brief local dust scatter before vacuum pull
    const scatterAngle = Math.random() * Math.PI * 2;
    const scatterRadius = 3 + Math.random() * 11;
    const scatterX = Math.cos(scatterAngle) * scatterRadius;
    const scatterY = Math.sin(scatterAngle) * scatterRadius * 0.85;

    // Closer particles begin moving into the bin first; far particles trail in a comet tail
    const spawnDelay = hasBin
      ? distFromBinNorm * 115 + Math.random() * 45
      : distFromBinNorm * 90 + Math.random() * 40;

    const duration = hasBin
      ? 265 + distFromBinNorm * 125 + Math.random() * 45
      : 280 + Math.random() * 110;

    // Target destination (slight spread at bin mouth so particles fill the opening naturally)
    const particleDestX = hasBin
      ? destX + (Math.random() - 0.5) * 6
      : startX + (particlesFromRight ? -1 : 1) * (48 + Math.random() * 96);
    const particleDestY = hasBin
      ? destY + (Math.random() - 0.5) * 7
      : startY + (Math.random() - 0.5) * 38;

    particles.push({
      startX,
      startY,
      scatterX,
      scatterY,
      destX: particleDestX,
      destY: particleDestY,
      size: isSparkle ? 1.2 + Math.random() * 1.1 : 1.3 + Math.random() * 1.4,
      r,
      g,
      b,
      baseAlpha: isSparkle ? 0.95 : 0.72 + Math.random() * 0.25,
      spawnDelay,
      duration,
      waveAmp: (Math.random() - 0.5) * (hasBin ? 16 : 12),
      wavePhase: Math.random() * Math.PI * 2,
      twinklePhase: Math.random() * Math.PI * 2,
      isSquare: Math.random() < 0.65,
    });
  }

  return particles;
}

/**
 * Mounts a full-viewport fixed 60fps Canvas overlay that disintegrates the
 * target element into colored pixel dust and funnels it into the trash bin.
 * Returns a cleanup function that cancels the animation and removes the canvas.
 */
export function runSwallowCanvasAnimation(
  options: SwallowCanvasOptions
): () => void {
  const particles = buildDustParticles(options);
  if (particles.length === 0) {
    return () => {};
  }

  const canvas = document.createElement("canvas");
  canvas.setAttribute("data-swallow-canvas", "true");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9999";

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);

  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return () => {};
  }
  ctx.scale(dpr, dpr);

  const startTime = performance.now();
  let rafId = 0;
  let stopped = false;

  const drawFrame = (now: number) => {
    if (stopped) return;
    const elapsedTotal = now - startTime;

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    let aliveCount = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const elapsed = elapsedTotal - p.spawnDelay;
      if (elapsed < 0) {
        aliveCount++;
        continue;
      }

      const u = elapsed / p.duration;
      if (u >= 1) continue;
      aliveCount++;

      let x: number;
      let y: number;
      let alpha: number;
      let scale: number;

      if (options.hasBin) {
        if (u < 0.22) {
          // Phase A: crumble into dust in place
          const t = u / 0.22;
          const easeOut = 1 - (1 - t) * (1 - t);
          x = p.startX + p.scatterX * easeOut;
          y = p.startY + p.scatterY * easeOut;
          alpha = p.baseAlpha * Math.min(1, t * 2.4);
          scale = 0.85 + 0.25 * easeOut;
        } else {
          // Phase B: vacuum funnel stream into bin mouth
          const v = (u - 0.22) / 0.78;
          const sx = p.startX + p.scatterX;
          const sy = p.startY + p.scatterY;

          const easeX = Math.pow(v, 1.55);
          const easeY = Math.pow(v, 1.32);

          // Horizontal vacuum band with gentle decaying vertical flutter
          const flutter =
            Math.sin(v * Math.PI * 1.8 + p.wavePhase) * p.waveAmp * (1 - v);

          x = sx + (p.destX - sx) * easeX;
          y = sy + (p.destY - sy) * easeY + flutter;

          const twinkle =
            0.74 + 0.26 * Math.sin(elapsed * 0.032 + p.twinklePhase);
          const swallowFade = v > 0.84 ? (1 - v) / 0.16 : 1;
          alpha = p.baseAlpha * twinkle * swallowFade;
          scale = v > 0.78 ? 1 - ((v - 0.78) / 0.22) * 0.65 : 1;
        }
      } else {
        // No-bin mode: crumble and drift toward inline-end edge
        const easeOut = 1 - Math.pow(1 - u, 2.2);
        const sx = p.startX + p.scatterX;
        const sy = p.startY + p.scatterY;
        const flutter =
          Math.sin(u * Math.PI * 1.5 + p.wavePhase) * p.waveAmp * (1 - u);

        x = sx + (p.destX - sx) * easeOut;
        y = sy + (p.destY - sy) * easeOut + flutter;

        const fadeIn = u < 0.12 ? u / 0.12 : 1;
        const fadeOut = u > 0.5 ? (1 - u) / 0.5 : 1;
        const twinkle =
          0.76 + 0.24 * Math.sin(elapsed * 0.03 + p.twinklePhase);
        alpha = p.baseAlpha * fadeIn * fadeOut * twinkle;
        scale = 1 - u * 0.45;
      }

      if (alpha <= 0.01) continue;

      const drawSize = p.size * scale;
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;

      if (p.isSquare) {
        ctx.fillRect(x - drawSize * 0.5, y - drawSize * 0.5, drawSize, drawSize);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, drawSize * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (aliveCount > 0) {
      rafId = window.requestAnimationFrame(drawFrame);
    } else {
      cleanup();
    }
  };

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    canvas.remove();
  };

  rafId = window.requestAnimationFrame(drawFrame);
  return cleanup;
}
