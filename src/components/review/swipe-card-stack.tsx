"use client";

import { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import type { SrsRating } from "@/lib/srs";

interface SwipeCardStackProps {
  cardKey: string;
  children: React.ReactNode;
  onRate: (rating: SrsRating) => void;
  onFlip?: () => void;
  leftLabel?: string;
  rightLabel?: string;
  disabled?: boolean;
}

const SWIPE_THRESHOLD = 110;
const VELOCITY_THRESHOLD = 500;

interface SwipeCardProps {
  children: React.ReactNode;
  onSwipe: (dir: "left" | "right") => void;
  leftLabel: string;
  rightLabel: string;
  disabled: boolean;
}

const cardVariants = {
  initial: { scale: 0.96, opacity: 0, y: 12 },
  animate: { scale: 1, opacity: 1, y: 0 },
  exit: (dir: "left" | "right" | null) => ({
    x: dir === "left" ? -360 : dir === "right" ? 360 : 0,
    opacity: 0,
    rotate: dir === "left" ? -14 : dir === "right" ? 14 : 0,
    transition: { duration: 0.22, ease: "easeOut" as const },
  }),
};

function SwipeCard({
  children,
  onSwipe,
  leftLabel,
  rightLabel,
  disabled,
}: SwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-10, 0, 10]);
  const leftStampOpacity = useTransform(x, [-130, -35, 0], [1, 0.25, 0]);
  const rightStampOpacity = useTransform(x, [0, 35, 130], [0, 0.25, 1]);

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (disabled) return;
    if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -VELOCITY_THRESHOLD) {
      onSwipe("left");
    } else if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > VELOCITY_THRESHOLD) {
      onSwipe("right");
    }
  }

  return (
    <motion.div
      style={{ x, rotate, touchAction: "pan-y" }}
      drag={disabled ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      variants={cardVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
      className="relative cursor-grab active:cursor-grabbing"
    >
      {/* Swipe Left Stamp */}
      <motion.div
        style={{ opacity: leftStampOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-20 rotate-12 rounded-xl border-2 border-rose-500 bg-background/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-600 shadow-xs backdrop-blur-xs dark:text-rose-400"
      >
        {leftLabel}
      </motion.div>

      {/* Swipe Right Stamp */}
      <motion.div
        style={{ opacity: rightStampOpacity }}
        className="pointer-events-none absolute top-5 left-5 z-20 -rotate-12 rounded-xl border-2 border-emerald-500 bg-background/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-600 shadow-xs backdrop-blur-xs dark:text-emerald-400"
      >
        {rightLabel}
      </motion.div>

      {children}
    </motion.div>
  );
}

export function SwipeCardStack({
  cardKey,
  children,
  onRate,
  onFlip,
  leftLabel = "Again",
  rightLabel = "Good",
  disabled = false,
}: SwipeCardStackProps) {
  const [exitDir, setExitDir] = useState<"left" | "right" | null>(null);

  useEffect(() => {
    setExitDir(null);
  }, [cardKey]);

  useEffect(() => {
    if (disabled) return;
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space" && onFlip) {
        e.preventDefault();
        onFlip();
      } else if (e.key === "ArrowLeft" || e.key === "1") {
        e.preventDefault();
        setExitDir("left");
        onRate(1);
      } else if (e.key === "2") {
        e.preventDefault();
        setExitDir("left");
        onRate(2);
      } else if (e.key === "ArrowRight" || e.key === "3") {
        e.preventDefault();
        setExitDir("right");
        onRate(3);
      } else if (e.key === "4") {
        e.preventDefault();
        setExitDir("right");
        onRate(4);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disabled, onFlip, onRate]);

  function handleSwipe(dir: "left" | "right") {
    setExitDir(dir);
    onRate(dir === "left" ? 1 : 3);
  }

  return (
    <div className="relative mx-auto w-full max-w-xl select-none">
      {/* Subtle stacked background card for depth */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-4 top-3 bottom-0 -z-10 rounded-3xl border bg-muted/40"
      />

      <AnimatePresence mode="popLayout" initial={false} custom={exitDir}>
        <SwipeCard
          key={cardKey}
          onSwipe={handleSwipe}
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          disabled={disabled}
        >
          {children}
        </SwipeCard>
      </AnimatePresence>
    </div>
  );
}
