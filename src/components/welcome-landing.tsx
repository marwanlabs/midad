"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Laptop,
  Minus,
  Server,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { MidadLogo } from "@/components/midad-logo";
import { Button } from "@/components/ui/button";

const DOCKER_SNIPPET = `git clone https://github.com/marawanlabs/midad.git
cd midad && cp .env.example .env
docker compose up -d --build
docker compose exec web npx prisma db push`;

interface DemoTheme {
  id: string;
  label: string;
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  accent: string;
  border: string;
}

const DEMO_THEMES: DemoTheme[] = [
  {
    id: "oled",
    label: "OLED Black",
    bg: "#000000",
    surface: "#0d0d10",
    fg: "#f1f5f9",
    muted: "#94a3b8",
    accent: "#f59e0b",
    border: "rgba(255,255,255,0.12)",
  },
  {
    id: "sepia",
    label: "Warm Sepia",
    bg: "#f4ecd8",
    surface: "#ebe0c6",
    fg: "#3b2f2f",
    muted: "#786652",
    accent: "#b45309",
    border: "rgba(59,47,47,0.15)",
  },
  {
    id: "mocha",
    label: "Catppuccin",
    bg: "#1e1e2e",
    surface: "#181825",
    fg: "#cdd6f4",
    muted: "#a6adc8",
    accent: "#cba6f7",
    border: "rgba(205,214,244,0.12)",
  },
  {
    id: "paper",
    label: "Paper Light",
    bg: "#fafaf9",
    surface: "#f5f5f4",
    fg: "#1c1917",
    muted: "#57534e",
    accent: "#d97706",
    border: "rgba(28,25,23,0.12)",
  },
];

const DEMO_PAGES = [
  {
    dir: "rtl" as const,
    chapter: "أيها الولد • الإمام الغزالي",
    pageLabel: "صفحة ١٤ من ٣٨",
    pct: 37,
    timeLeft: "~12m left",
    body: "العلم بلا عمل جنون، والعمل بغير علم لا يكون. واعلم أن العلم الذي لا يبعدك اليوم عن المعاصي لن يبعدك غداً عن نار جهنم، وإن لم تعمل اليوم ولم تتدارك الأيام الماضية تقول غداً يوم القيامة: فارجعنا نعمل صالحاً.",
    highlightWord: "تتدارك",
    definition: "To make up for, remedy, or catch up on what was missed.",
  },
  {
    dir: "ltr" as const,
    chapter: "The Muqaddimah • Ibn Khaldun",
    pageLabel: "Page 112 of 480",
    pct: 23,
    timeLeft: "~4h 18m left",
    body: "History is a discipline that has a great number of approaches. Its useful aspects are very many. Its goal is distinguished. It makes us acquainted with the conditions of past nations as they are reflected in their national character.",
    highlightWord: "distinguished",
    definition: "Marked by eminence, dignity, or lasting intellectual merit.",
  },
  {
    dir: "rtl" as const,
    chapter: "مقدمة ابن خلدون • فصل في الكتابة",
    pageLabel: "صفحة ٨٢ من ٢١٠",
    pct: 39,
    timeLeft: "~1h 40m left",
    body: "الخط والكتابة من عداد الصنائع الإنسانية، وهو رسوم وأشكال حرفية تدل على الكلمات المسموعة الدالة على ما في النفس، فهو ثاني رتبة من الدلالة اللغوية، وهو صناعة شريفة إذ الكتابة من خواص الإنسان التي يميز بها عن الحيوان.",
    highlightWord: "الكتابة",
    definition: "The art of writing — preserved in ink (مِداد) across generations.",
  },
];

const COMPARISON_ROWS = [
  {
    feature: "Own your EPUBs forever (zero DRM)",
    midad: true,
    kindle: false,
  },
  {
    feature: "Native Arabic RTL, Amiri/Cairo & footnotes",
    midad: true,
    kindle: "partial" as const,
  },
  {
    feature: "Named-device Whispersync & Continue Reading",
    midad: true,
    kindle: "partial" as const,
  },
  {
    feature: "Offline PWA on iOS, Android & Desktop",
    midad: true,
    kindle: true,
  },
  {
    feature: "Custom StarDict dictionaries + auto Vocabulary Builder",
    midad: true,
    kindle: false,
  },
  {
    feature: "100% Private self-hosted PostgreSQL (no tracking)",
    midad: true,
    kindle: false,
  },
  {
    feature: "13 reading themes including true OLED Black",
    midad: true,
    kindle: false,
  },
];

export function WelcomeLanding() {
  const shouldReduceMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

  // Interactive Hero Reader state
  const [activeTheme, setActiveTheme] = useState<DemoTheme>(DEMO_THEMES[0]);
  const [pageIdx, setPageIdx] = useState(0);
  const [pageDir, setPageDir] = useState(1);
  const [showDict, setShowDict] = useState(false);
  const [savedVocab, setSavedVocab] = useState(false);

  // Interactive Whispersync simulator state
  const [activeDevice, setActiveDevice] = useState<"laptop" | "iphone">("laptop");
  const [syncedPct, setSyncedPct] = useState(28);

  // Page-wide scroll progress bar
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  // Hero scroll parallax
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const readerY = useTransform(heroScroll, [0, 1], [0, shouldReduceMotion ? 0 : -44]);
  const readerScale = useTransform(heroScroll, [0, 1], [1, shouldReduceMotion ? 1 : 0.97]);

  const currentPage = DEMO_PAGES[pageIdx];

  function turnDemoPage(delta: number) {
    setPageDir(delta);
    setShowDict(false);
    setSavedVocab(false);
    setPageIdx((prev) => (prev + delta + DEMO_PAGES.length) % DEMO_PAGES.length);
  }

  async function handleCopyDocker() {
    try {
      await navigator.clipboard.writeText(DOCKER_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-dvh bg-[#06080e] text-slate-100 selection:bg-amber-500/30 selection:text-amber-100">
      {/* Golden Ink Scroll Progress Bar */}
      <motion.div
        className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-amber-300 via-amber-500 to-amber-600"
        style={{ scaleX: shouldReduceMotion ? 0 : smoothProgress }}
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#06080e]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/welcome" className="flex items-center gap-2.5">
            <MidadLogo className="h-8 w-8 shrink-0 rounded-lg shadow-md" />
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                Midad
              </span>
              <span className="font-serif text-sm text-amber-300" dir="rtl">
                مداد
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <a href="#compare" className="transition-colors hover:text-white">
              vs. Kindle
            </a>
            <a href="#whispersync" className="transition-colors hover:text-white">
              Whispersync
            </a>
            <a href="#features" className="transition-colors hover:text-white">
              Features
            </a>
            <a href="#self-host" className="transition-colors hover:text-white">
              Self-Host
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href="https://marawanlabs.com"
              target="_blank"
              rel="noopener"
              className="hidden items-center gap-1 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20 sm:inline-flex"
            >
              marawanlabs.com
              <ExternalLink className="h-3 w-3" />
            </a>
            <Button
              asChild
              size="sm"
              className="bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Link href="/">
                Open App
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Flagship Hero + Live Interactive Reader */}
      <section ref={heroRef} className="relative overflow-hidden px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[560px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-b from-amber-500/16 via-indigo-500/8 to-transparent blur-3xl"
        />

        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-slate-300"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>The Self-Hosted Kindle Alternative</span>
              <span className="text-white/25">•</span>
              <a
                href="https://marawanlabs.com"
                target="_blank"
                rel="noopener"
                className="font-medium text-amber-300 underline-offset-4 hover:underline"
              >
                by Marawan Labs
              </a>
            </motion.div>

            <motion.h1
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              className="text-4xl font-bold tracking-tight text-white sm:text-6xl sm:leading-[1.06]"
            >
              Everything you love about Kindle.{" "}
              <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200 bg-clip-text text-transparent">
                None of the cage.
              </span>
            </motion.h1>

            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg"
            >
              Meet <strong className="text-white">Midad</strong> (
              <span className="font-serif text-amber-300">مداد</span>) — a fast,
              offline-first EPUB reader you host yourself. Built for serious Arabic &amp;
              English readers with 3D page turns, named-device Whispersync, and instant
              StarDict dictionaries.
            </motion.p>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.16 }}
              className="mt-8 flex flex-wrap items-center justify-center gap-3"
            >
              <Button
                asChild
                size="lg"
                className="bg-amber-500 px-6 font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Link href="/">
                  Try Live Reader
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/15 bg-white/[0.04] px-6 text-white hover:bg-white/[0.09]"
              >
                <a href="#self-host">
                  <Server className="h-4 w-4 text-amber-400" />
                  Self-Host Free (Docker)
                </a>
              </Button>
            </motion.div>
          </div>

          {/* Interactive Try-It-Right-Now Reader Frame */}
          <motion.div
            style={{ y: readerY, scale: readerScale }}
            className="mx-auto mt-14 max-w-4xl"
          >
            {/* Interactive Theme Switcher Pill Bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                Interactive preview — turn pages, switch themes, or tap the highlighted word
              </span>
              <div className="flex items-center gap-1.5">
                {DEMO_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTheme(t)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      activeTheme.id === t.id
                        ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Reader Device */}
            <div
              className="relative overflow-hidden rounded-3xl border shadow-2xl shadow-black/70 transition-colors duration-300"
              style={{
                backgroundColor: activeTheme.bg,
                color: activeTheme.fg,
                borderColor: activeTheme.border,
              }}
            >
              {/* Reader Top Chrome */}
              <div
                className="flex items-center justify-between border-b px-5 py-3 text-xs"
                style={{
                  backgroundColor: activeTheme.surface,
                  borderColor: activeTheme.border,
                  color: activeTheme.muted,
                }}
              >
                <span className="font-medium" dir="auto">
                  {currentPage.chapter}
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: `${activeTheme.accent}22`,
                      color: activeTheme.accent,
                    }}
                  >
                    {currentPage.pct}% · {currentPage.timeLeft}
                  </span>
                </div>
              </div>

              {/* Animated Page Content Area */}
              <div className="relative min-h-[260px] px-6 py-8 sm:px-12 sm:py-10">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={pageIdx}
                    initial={
                      shouldReduceMotion
                        ? false
                        : { opacity: 0, x: pageDir * 36, rotateY: pageDir * -8 }
                    }
                    animate={{ opacity: 1, x: 0, rotateY: 0 }}
                    exit={
                      shouldReduceMotion
                        ? undefined
                        : { opacity: 0, x: pageDir * -36, rotateY: pageDir * 8 }
                    }
                    transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                    dir={currentPage.dir}
                    className={
                      currentPage.dir === "rtl"
                        ? "font-serif text-xl leading-[2.1] sm:text-2xl"
                        : "font-serif text-lg leading-[1.9] sm:text-xl"
                    }
                  >
                    {currentPage.body.split(currentPage.highlightWord).map((part, i, arr) => (
                      <span key={i}>
                        {part}
                        {i < arr.length - 1 && (
                          <button
                            type="button"
                            onClick={() => setShowDict((v) => !v)}
                            className="mx-0.5 inline cursor-pointer rounded px-1.5 py-0.5 underline decoration-dotted underline-offset-4 transition-transform active:scale-95"
                            style={{
                              backgroundColor: `${activeTheme.accent}28`,
                              color: activeTheme.accent,
                            }}
                            title="Tap to look up in offline dictionary"
                          >
                            {currentPage.highlightWord}
                          </button>
                        )}
                      </span>
                    ))}
                  </motion.div>
                </AnimatePresence>

                {/* Live Offline Dictionary Popover */}
                <AnimatePresence>
                  {showDict && (
                    <motion.div
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.2 }}
                      className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border p-4 text-xs shadow-lg sm:flex-row sm:items-center"
                      style={{
                        backgroundColor: activeTheme.surface,
                        borderColor: activeTheme.border,
                      }}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="text-sm font-bold"
                            style={{ color: activeTheme.accent }}
                          >
                            {currentPage.highlightWord}
                          </span>
                          <span style={{ color: activeTheme.muted }}>
                            StarDict Offline • 0ms
                          </span>
                        </div>
                        <p className="mt-1 opacity-90">{currentPage.definition}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSavedVocab(true)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold text-slate-950 transition-opacity hover:opacity-90"
                        style={{ backgroundColor: activeTheme.accent }}
                      >
                        {savedVocab ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Saved to Vocab
                          </>
                        ) : (
                          <>
                            <BookMarked className="h-3.5 w-3.5" />
                            Save Word
                          </>
                        )}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Reader Bottom Controls */}
              <div
                className="flex items-center justify-between border-t px-5 py-3 text-xs"
                style={{
                  backgroundColor: activeTheme.surface,
                  borderColor: activeTheme.border,
                  color: activeTheme.muted,
                }}
              >
                <button
                  type="button"
                  onClick={() => turnDemoPage(-1)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors hover:bg-white/10"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Prev Page
                </button>
                <span className="tabular-nums">{currentPage.pageLabel}</span>
                <button
                  type="button"
                  onClick={() => turnDemoPage(1)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors hover:bg-white/10"
                >
                  Next Page
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Kindle vs Midad Comparison */}
      <section id="compare" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              Why Switch to Midad
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              A Kindle alternative you actually own.
            </h2>
          </div>

          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0c101b]">
            <div className="grid grid-cols-[1fr_92px_92px] border-b border-white/10 bg-white/[0.03] px-5 py-3.5 text-xs font-semibold sm:grid-cols-[1fr_130px_130px]">
              <span className="text-slate-400">Capability</span>
              <span className="text-center text-amber-300">Midad</span>
              <span className="text-center text-slate-500">Kindle</span>
            </div>
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.feature}
                className="grid grid-cols-[1fr_92px_92px] items-center border-b border-white/5 px-5 py-3.5 text-sm last:border-b-0 sm:grid-cols-[1fr_130px_130px]"
              >
                <span className="text-slate-200">{row.feature}</span>
                <span className="flex justify-center">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </span>
                <span className="flex justify-center">
                  {row.kindle === true ? (
                    <Check className="h-4 w-4 text-slate-500" />
                  ) : row.kindle === "partial" ? (
                    <Minus className="h-4 w-4 text-slate-600" />
                  ) : (
                    <X className="h-4 w-4 text-slate-700" />
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Named-Device Whispersync Section */}
      <section id="whispersync" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              Named-Device Whispersync
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Put down your phone. Pick up your laptop. Zero friction.
            </h2>
            <p className="mt-4 leading-relaxed text-slate-400">
              Every browser gets its own name. When{" "}
              <strong className="text-slate-200">Maro&apos;s iPhone</strong> is further
              ahead or reading a newer book, Midad surfaces it automatically on your
              laptop&apos;s Home Screen and reader banner — and stays out of your way
              when you&apos;re already caught up.
            </p>

            <div className="mt-6 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveDevice("laptop");
                  setSyncedPct(28);
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  activeDevice === "laptop"
                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                View on Work Laptop
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveDevice("iphone");
                  setSyncedPct(64);
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  activeDevice === "iphone"
                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                View on Maro&apos;s iPhone
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0c101b] p-5">
            <div className="rounded-2xl border border-white/10 bg-[#070910] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  {activeDevice === "laptop" ? (
                    <Laptop className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Smartphone className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  Continue Reading ·{" "}
                  {activeDevice === "laptop" ? "Work Laptop" : "Maro's iPhone"}
                </span>
                <span className="tabular-nums font-semibold text-amber-300">
                  {syncedPct}%
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-white">
                The Muqaddimah — Ibn Khaldun
              </p>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-amber-400"
                  animate={{ width: `${syncedPct}%` }}
                  transition={{ type: "spring", stiffness: 220, damping: 26 }}
                />
              </div>
            </div>

            <AnimatePresence>
              {activeDevice === "laptop" && syncedPct < 64 && (
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/[0.08] p-4 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Smartphone className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>
                      <strong className="text-white">Maro&apos;s iPhone</strong> is at{" "}
                      <strong className="text-amber-300">64%</strong> (here: {syncedPct}%)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSyncedPct(64)}
                    className="shrink-0 cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Jump to 64%
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              Built for Deep Reading
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Every detail obsessively tuned.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: WifiOff,
                title: "True Offline PWA",
                desc: "Download EPUBs directly into IndexedDB. Read on flights or commutes — progress, highlights, and vocabulary auto-sync when you reconnect.",
              },
              {
                icon: BookOpen,
                title: "StarDict & Vocabulary Builder",
                desc: "Instant offline dictionary lookup on any Arabic or English word, with automatic vocabulary saving and Markdown/JSON export.",
              },
              {
                icon: Server,
                title: "Single Docker Compose",
                desc: "PostgreSQL 16 + Next.js standalone in one compose file. Optional Clerk auth or zero-config single-user mode out of the box.",
              },
            ].map((item, idx) => (
              <motion.div
                key={item.title}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className="rounded-2xl border border-white/10 bg-[#0c101b] p-6"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {item.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* $0 Forever Self-Host Pricing Card */}
      <section id="self-host" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-b from-[#131826] to-[#0a0d16] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 sm:flex-row sm:items-end">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
                  MIT Open Source
                </span>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Self-Host Midad Today
                </h2>
                <p className="mt-2 max-w-lg text-sm text-slate-400">
                  No subscriptions. No per-seat fees. Run it on a \$5 VPS, a Raspberry Pi,
                  or your home server in under a minute.
                </p>
              </div>
              <div className="text-start sm:text-end">
                <div className="text-4xl font-bold text-white">$0</div>
                <div className="text-xs text-slate-400">forever · unlimited books</div>
              </div>
            </div>

            <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-[#06080e]">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-slate-400">
                <span>bash — Docker Compose</span>
                <button
                  type="button"
                  onClick={handleCopyDocker}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto p-5 text-xs leading-relaxed text-amber-100/90 sm:text-sm">
                <code>{DOCKER_SNIPPET}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Footer with Marawan Labs Attribution */}
      <footer className="border-t border-white/10 bg-[#04060a] px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-3">
            <MidadLogo className="h-8 w-8 rounded-lg" />
            <div>
              <p className="text-sm font-semibold text-white">
                Midad <span className="font-serif text-amber-300">مداد</span>
              </p>
              <p className="text-xs text-slate-400">
                The Self-Hosted Kindle Alternative
              </p>
            </div>
          </div>

          <div className="text-center text-xs text-slate-400 sm:text-end">
            <p>
              Built &amp; open-sourced by{" "}
              <a
                href="https://marawanlabs.com"
                target="_blank"
                rel="noopener"
                className="font-semibold text-amber-300 underline-offset-4 hover:underline"
              >
                Marawan Labs (marawanlabs.com)
              </a>
            </p>
            <p className="mt-1 text-slate-500">MIT License • Your books, your server</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
