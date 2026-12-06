"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { runSwallowCanvasAnimation } from "@/lib/swallow-particles";

export type TrashPhase = "idle" | "open" | "swallow";

export interface AnimatedTrashIconProps {
  phase?: TrashPhase;
  /**
   * True when incoming dust particles arrive from the right (e.g. bin is on
   * the left in Arabic/RTL layouts). False when particles arrive from the left
   * (e.g. bin is on the right in English/LTR layouts).
   */
  particlesFromRight?: boolean;
  className?: string;
}

/**
 * Lucide-style Trash2 SVG with an articulated lid and squash-and-stretch
 * gulp animation. Tilts toward the incoming dust stream and swings its lid
 * open on the far hinge so the mouth faces the particles.
 */
export function AnimatedTrashIcon({
  phase = "idle",
  particlesFromRight = false,
  className = "h-4 w-4",
}: AnimatedTrashIconProps) {
  const shouldReduceMotion = useReducedMotion();

  // Particles from right (bin on left): tilt +12deg right, hinge left (4,6), open -58deg
  // Particles from left (bin on right): tilt -12deg left, hinge right (20,6), open +58deg
  const openRotate = particlesFromRight ? -58 : 58;
  const tiltRotate = particlesFromRight ? 12 : -12;
  const lidOrigin = particlesFromRight ? "4px 6px" : "20px 6px";

  const bodyAnimate =
    shouldReduceMotion || phase === "idle"
      ? { scale: 1, scaleX: 1, scaleY: 1, rotate: 0, y: 0 }
      : phase === "open"
        ? { scale: 1.18, scaleX: 1.18, scaleY: 1.18, rotate: tiltRotate, y: 0 }
        : {
            scale: 1,
            scaleX: [1.18, 1.32, 0.92, 1.06, 1],
            scaleY: [1.18, 0.84, 1.15, 0.96, 1],
            rotate: particlesFromRight
              ? [12, -7, 4, -1.5, 0]
              : [-12, 7, -4, 1.5, 0],
            y: [0, 2, -1.5, 0],
          };

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("overflow-visible", className)}
      animate={bodyAnimate}
      transition={
        phase === "open"
          ? { duration: 0.14, ease: [0.23, 1, 0.32, 1] }
          : { duration: 0.22, ease: [0.23, 1, 0.32, 1] }
      }
    >
      {/* Articulated lid */}
      <motion.g
        style={{ transformOrigin: lidOrigin }}
        animate={
          shouldReduceMotion
            ? { rotate: 0, y: 0 }
            : phase === "open"
              ? { rotate: openRotate, y: -3 }
              : { rotate: 0, y: 0 }
        }
        transition={
          phase === "open"
            ? { duration: 0.14, ease: [0.23, 1, 0.32, 1] }
            : { type: "spring", stiffness: 750, damping: 20 }
        }
      >
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </motion.g>

      {/* Bin body */}
      <g>
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <line x1="10" x2="10" y1="11" y2="17" />
        <line x1="14" x2="14" y1="11" y2="17" />
      </g>
    </motion.svg>
  );
}

/**
 * Resolves whether particles arrive from the right side of the bin.
 * Uses actual horizontal geometry when both target and bin rects exist,
 * falling back to CSS direction (`rtl` vs `ltr`) otherwise.
 */
function resolveParticlesFromRight(
  targetRect: DOMRect | null,
  binRect: DOMRect | null | undefined,
  hasBin: boolean,
  isRtl: boolean
): boolean {
  if (hasBin && binRect && targetRect) {
    const binCenterX = binRect.left + binRect.width / 2;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    return binCenterX < targetCenterX;
  }
  return isRtl;
}

/**
 * Fades all content inside `targetEl` EXCEPT the branch containing `buttonEl`,
 * staggering child fades slightly along the disintegration wave so the real
 * trash bin icon stays 100% visible in place while eating the dust stream.
 */
function fadeTargetContentExceptButton(
  targetEl: HTMLElement,
  buttonEl: HTMLElement | null | undefined,
  binRect: DOMRect | null | undefined,
  particlesFromRight: boolean
): () => void {
  const modified: {
    el: HTMLElement;
    prevOpacity: string;
    prevTransition: string;
  }[] = [];

  const targetRect = targetEl.getBoundingClientRect();
  const spanX = Math.max(1, targetRect.width);
  const binX = binRect
    ? binRect.left + binRect.width / 2
    : particlesFromRight
      ? targetRect.left
      : targetRect.right;

  const applyFade = (el: HTMLElement) => {
    modified.push({
      el,
      prevOpacity: el.style.opacity,
      prevTransition: el.style.transition,
    });
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const distNorm = Math.min(1, Math.max(0, Math.abs(centerX - binX) / spanX));
    const delayMs = Math.round(distNorm * 85);
    el.style.transition = `opacity 150ms ease-out ${delayMs}ms`;
    el.style.opacity = "0";
  };

  if (!buttonEl || !targetEl.contains(buttonEl)) {
    applyFade(targetEl);
  } else {
    const ancestors = new Set<HTMLElement>();
    let cur: HTMLElement | null = buttonEl;
    while (cur && cur !== targetEl) {
      ancestors.add(cur);
      cur = cur.parentElement;
    }

    const walk = (parent: HTMLElement) => {
      for (const child of Array.from(parent.children)) {
        if (!(child instanceof HTMLElement)) continue;
        if (child === buttonEl) continue;
        if (ancestors.has(child)) {
          walk(child);
        } else {
          applyFade(child);
        }
      }
    };
    walk(targetEl);
  }

  return () => {
    for (const item of modified) {
      if (document.body.contains(item.el)) {
        item.el.style.opacity = item.prevOpacity;
        item.el.style.transition = item.prevTransition;
      }
    }
  };
}

/**
 * Triggers the 60fps Canvas pixel-dust disintegration + in-place bin eating
 * animation. Never spawns a duplicate bin icon.
 */
export function triggerSwallowDelete(options: {
  targetEl: HTMLElement | null;
  binRect?: DOMRect | null;
  buttonEl?: HTMLElement | null;
  hasBin?: boolean;
  onDelete: () => void | Promise<void>;
  onPhaseChange?: (phase: TrashPhase) => void;
}): void {
  const {
    targetEl,
    binRect,
    buttonEl,
    hasBin = true,
    onDelete,
    onPhaseChange,
  } = options;

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prefersReducedMotion) {
    if (targetEl) {
      targetEl.style.transition = "opacity 140ms ease-out";
      targetEl.style.opacity = "0";
      window.setTimeout(() => {
        void onDelete();
      }, 140);
    } else {
      void onDelete();
    }
    return;
  }

  const refEl = targetEl || buttonEl || document.documentElement;
  const isRtl = getComputedStyle(refEl).direction === "rtl";
  const targetRect = targetEl ? targetEl.getBoundingClientRect() : null;
  const particlesFromRight = resolveParticlesFromRight(
    targetRect,
    binRect,
    hasBin,
    isRtl
  );

  // Sample colored pixel dust BEFORE fading DOM elements to opacity 0
  const cancelCanvas = runSwallowCanvasAnimation({
    targetEl,
    buttonEl: hasBin ? buttonEl : null,
    binRect: hasBin ? binRect : null,
    hasBin,
    particlesFromRight,
  });

  const restoreOpacity = targetEl
    ? fadeTargetContentExceptButton(
        targetEl,
        hasBin ? buttonEl : null,
        hasBin ? binRect : null,
        particlesFromRight
      )
    : () => {};

  if (hasBin) {
    onPhaseChange?.("open");

    window.setTimeout(() => {
      onPhaseChange?.("swallow");
    }, 460);

    window.setTimeout(() => {
      void onDelete();
      restoreOpacity();
      onPhaseChange?.("idle");
      cancelCanvas();
    }, 660);
  } else {
    window.setTimeout(() => {
      void onDelete();
    }, 380);

    window.setTimeout(() => {
      restoreOpacity();
      cancelCanvas();
    }, 460);
  }
}

export interface DeleteSwallowButtonProps extends Omit<ButtonProps, "onClick"> {
  onDelete: (e: React.MouseEvent<HTMLButtonElement>) => void | Promise<void>;
  iconClassName?: string;
  targetSelector?: string;
  confirmMessage?: string;
}

/**
 * Drop-in replacement for delete icon buttons that animates the existing
 * trash bin icon in place while vacuuming colored pixel dust from the row.
 */
export const DeleteSwallowButton = React.forwardRef<
  HTMLButtonElement,
  DeleteSwallowButtonProps
>(
  (
    {
      onDelete,
      iconClassName = "h-4 w-4",
      targetSelector = "[data-swallow-target]",
      confirmMessage,
      children,
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    const [phase, setPhase] = React.useState<TrashPhase>("idle");
    const [particlesFromRight, setParticlesFromRight] = React.useState(false);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (phase !== "idle" || disabled) return;
      if (confirmMessage && !window.confirm(confirmMessage)) return;

      const buttonEl = e.currentTarget;
      const targetEl = buttonEl.closest(targetSelector) as HTMLElement | null;
      const binRect = buttonEl.getBoundingClientRect();
      const targetRect = targetEl ? targetEl.getBoundingClientRect() : null;
      const isRtl =
        getComputedStyle(targetEl || buttonEl).direction === "rtl";

      setParticlesFromRight(
        resolveParticlesFromRight(targetRect, binRect, true, isRtl)
      );

      triggerSwallowDelete({
        targetEl,
        binRect,
        buttonEl,
        hasBin: true,
        onPhaseChange: setPhase,
        onDelete: () => onDelete(e),
      });
    };

    return (
      <Button
        ref={ref}
        type="button"
        disabled={disabled || phase !== "idle"}
        onClick={handleClick}
        className={cn(className)}
        {...props}
      >
        <AnimatedTrashIcon
          phase={phase}
          particlesFromRight={particlesFromRight}
          className={iconClassName}
        />
        {children}
      </Button>
    );
  }
);
DeleteSwallowButton.displayName = "DeleteSwallowButton";
