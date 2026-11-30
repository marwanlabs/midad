"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Laptop,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { MidadLogo } from "@/components/midad-logo";
import { Button } from "@/components/ui/button";

const DOCKER_SNIPPET = `git clone https://github.com/marawanlabs/midad.git
cd midad
cp .env.example .env
docker compose up -d --build
docker compose exec web npx prisma db push`;

export function WelcomeLanding() {
  const shouldReduceMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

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
  const heroCardY = useTransform(heroScroll, [0, 1], [0, shouldReduceMotion ? 0 : -48]);
  const heroCardRotate = useTransform(heroScroll, [0, 1], [0, shouldReduceMotion ? 0 : -2.5]);
  const heroGlowOpacity = useTransform(heroScroll, [0, 0.8], [0.9, 0.25]);

  async function handleCopyDocker() {
    try {
      await navigator.clipboard.writeText(DOCKER_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="min-h-dvh bg-[#070910] text-slate-100 selection:bg-amber-500/30 selection:text-amber-100">
      {/* Scroll-Driven Golden Ink Progress Hairline */}
      <motion.div
        className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-amber-300 via-amber-500 to-amber-600"
        style={{ scaleX: shouldReduceMotion ? 0 : smoothProgress }}
      />

      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070910]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/welcome" className="flex items-center gap-2.5">
            <MidadLogo className="h-8 w-8 shrink-0 rounded-lg shadow-md" />
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                Midad
              </span>
              <span className="font-serif text-sm text-amber-300/90" dir="rtl">
                مداد
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <a href="#typography" className="transition-colors hover:text-white">
              Typography
            </a>
            <a href="#whispersync" className="transition-colors hover:text-white">
              Whispersync
            </a>
            <a href="#offline" className="transition-colors hover:text-white">
              Offline PWA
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
              className="bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              <Link href="/">
                Open Reader
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section ref={heroRef} className="relative overflow-hidden px-4 pb-24 pt-16 sm:px-6 sm:pt-24">
        {/* Ambient Ink & Gold Glow */}
        <motion.div
          aria-hidden="true"
          style={{ opacity: heroGlowOpacity }}
          className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[520px] w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-b from-amber-500/18 via-indigo-500/10 to-transparent blur-3xl"
        />

        <div className="mx-auto max-w-5xl text-center">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-slate-300"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span>Open-Source EPUB Reader</span>
            <span className="text-white/25">•</span>
            <a
              href="https://marawanlabs.com"
              target="_blank"
              rel="noopener"
              className="font-medium text-amber-300 underline-offset-4 hover:underline"
            >
              Built by Marawan Labs
            </a>
          </motion.div>

          <motion.h1
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-white sm:text-6xl sm:leading-[1.08]"
          >
            Your personal library,{" "}
            <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200 bg-clip-text text-transparent">
              inked for every screen.
            </span>
          </motion.h1>

          <motion.p
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg"
          >
            Midad (<span className="font-serif text-amber-200/90">مداد</span>) is a
            self-hosted, offline-first EPUB reader with native Arabic &amp; English RTL
            typography, realistic 3D page curls, named-device Whispersync, and instant
            StarDict dictionaries.
          </motion.p>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Button
              asChild
              size="lg"
              className="bg-amber-500 px-6 text-slate-950 hover:bg-amber-400"
            >
              <Link href="/">
                Launch Midad
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/15 bg-white/[0.03] px-6 text-white hover:bg-white/[0.08]"
            >
              <a href="#self-host">
                <Server className="h-4 w-4 text-amber-400" />
                Self-Host with Docker
              </a>
            </Button>
          </motion.div>

          {/* Scroll-Linked Reader Showcase Card */}
          <motion.div
            style={{ y: heroCardY, rotate: heroCardRotate }}
            className="mx-auto mt-14 max-w-4xl overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-b from-[#131826] to-[#0b0e17] p-5 text-start shadow-2xl shadow-black/60 sm:p-8"
          >
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                <span className="ms-2 font-medium text-slate-300">
                  Midad Reader · OLED Black
                </span>
              </div>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                iPhone synced · 42%
              </span>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Arabic RTL Preview */}
              <div
                dir="rtl"
                className="rounded-2xl border border-white/10 bg-black/80 p-5 font-serif leading-loose text-slate-100"
              >
                <p className="mb-2 text-xs font-sans text-amber-400">
                  أيها الولد • الفصل الثالث
                </p>
                <p className="text-lg">
                  العلم بلا عمل جنون، والعمل بغير علم لا يكون. واعلم أن العلم الذي لا
                  يبعدك اليوم عن المعاصي لن يبعدك غداً عن نار جهنم.
                </p>
                <div className="mt-4 flex items-center justify-between text-[11px] font-sans text-slate-500">
                  <span>صفحة 14 من 38</span>
                  <span>~12m left</span>
                </div>
              </div>

              {/* English + Dictionary Preview */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d111d] p-5">
                <div>
                  <p className="mb-2 text-xs font-medium text-amber-400">
                    Instant Offline Lookup &amp; Vocabulary
                  </p>
                  <p className="text-sm leading-relaxed text-slate-300">
                    Tap any word in Arabic or English to look it up instantly from your
                    local{" "}
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                      StarDict
                    </span>{" "}
                    cache and save it to your Vocabulary Builder automatically.
                  </p>
                </div>
                <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-200">مِداد (Midād)</span>
                    <span className="text-[10px] text-emerald-400">Saved offline</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    Ink; the medium of writing, scholarship, and lasting knowledge.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Chapter 1: Bilingual RTL & Typography */}
      <section id="typography" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
              <Globe className="h-3.5 w-3.5" />
              Chapter 01 · Native RTL &amp; Typography
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Built from day one for Arabic &amp; English readers.
            </h2>
            <p className="mt-4 text-slate-400 leading-relaxed">
              Most web readers treat right-to-left books as an afterthought. Midad
              respects RTL page turns, Arabic manuscript fonts, footnote popovers, and
              13 handcrafted themes — including true zero-glow OLED Black.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-amber-400" />
                Pixel-exact 3D page curl with 1:1 touch drag
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-amber-400" />
                Live font previews for Amiri, Cairo, Tajawal, and serif/sans pairings
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-amber-400" />
                In-place Arabic footnote popovers without losing your page
              </li>
            </ul>
          </motion.div>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-2 gap-3"
          >
            {[
              { name: "OLED Black", bg: "#000000", fg: "#e5e7eb", accent: "#f59e0b" },
              { name: "Warm Sepia", bg: "#f4ecd8", fg: "#3b2f2f", accent: "#b45309" },
              { name: "Catppuccin Mocha", bg: "#1e1e2e", fg: "#cdd6f4", accent: "#cba6f7" },
              { name: "Nord Night", bg: "#2e3440", fg: "#eceff4", accent: "#88c0d0" },
            ].map((t) => (
              <div
                key={t.name}
                className="rounded-2xl border border-white/10 p-4 shadow-lg"
                style={{ backgroundColor: t.bg, color: t.fg }}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{t.name}</span>
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: t.accent }}
                  />
                </div>
                <p className="mt-3 font-serif text-sm opacity-85" dir="rtl">
                  اقرأ باسم ربك الذي خلق
                </p>
                <p className="mt-1 text-xs opacity-65">
                  Crisp contrast for long sessions.
                </p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Chapter 2: Named-Device Whispersync */}
      <section id="whispersync" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="order-2 space-y-3 lg:order-1"
          >
            <div className="rounded-2xl border border-white/10 bg-[#0d111d] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Laptop className="h-3.5 w-3.5" />
                  Continue Reading · Work Laptop
                </span>
                <span>28%</span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-white">
                The Muqaddimah — Ibn Khaldun
              </p>
            </div>

            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/[0.07] p-4 shadow-lg shadow-amber-500/5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Smartphone className="h-3.5 w-3.5" />
                  Continue from Maro&apos;s iPhone • 4m ago
                </span>
                <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-semibold text-slate-950">
                  Jump to 64%
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-white">
                Deep Work — Cal Newport
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="order-1 lg:order-2"
          >
            <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
              <Smartphone className="h-3.5 w-3.5" />
              Chapter 02 · Named-Device Whispersync
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Know exactly where every device left off.
            </h2>
            <p className="mt-4 text-slate-400 leading-relaxed">
              Give each browser a name — your phone, tablet, or desktop. Midad tracks
              progress per device so your Home Screen surfaces newer sessions from other
              devices only when they happen after your current device, and the reader
              offers one-tap jumps.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Chapter 3: Offline-First PWA & Dictionaries */}
      <section id="offline" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
              <WifiOff className="h-3.5 w-3.5" />
              Chapter 03 · Offline-First Architecture
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Zero internet? Zero interruption.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: WifiOff,
                title: "Installable PWA",
                desc: "Save full EPUB binaries to IndexedDB. Read on flights or commutes, and Midad automatically queues and syncs progress when you reconnect.",
              },
              {
                icon: BookOpen,
                title: "StarDict & JSON Dictionaries",
                desc: "Drop your favorite Arabic or English dictionaries into /data/dictionaries or upload them in Settings for instant offline word lookups.",
              },
              {
                icon: ShieldCheck,
                title: "100% Private & Yours",
                desc: "No cloud lock-in, no telemetry, no subscriptions. Your library, highlights, notes, and vocabulary live in your own PostgreSQL database.",
              },
            ].map((item, idx) => (
              <motion.div
                key={item.title}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className="rounded-2xl border border-white/10 bg-[#0d111d] p-6"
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

      {/* Chapter 4: Self-Host in 60 Seconds */}
      <section id="self-host" className="border-t border-white/10 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
              <Server className="h-3.5 w-3.5" />
              Chapter 04 · Open-Source Self-Hosting
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Deploy on your own server in 60 seconds.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400 sm:text-base">
              Docker Compose ships with PostgreSQL 16 and Next.js standalone mode pre-wired.
              Full Caddy, Nginx, and Cloudflare Tunnel configs are included in{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">
                SELF_HOSTING.md
              </code>
              .
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-2xl border border-white/12 bg-[#0b0e17] shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-slate-400">
              <span>bash — Docker Compose Quick Start</span>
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
      </section>

      {/* Footer & Marawan Labs Attribution */}
      <footer className="border-t border-white/10 bg-[#05070c] px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-3">
            <MidadLogo className="h-8 w-8 rounded-lg" />
            <div>
              <p className="text-sm font-semibold text-white">
                Midad <span className="font-serif text-amber-300">مداد</span>
              </p>
              <p className="text-xs text-slate-400">
                Open-source EPUB Reader &amp; Vocabulary Builder
              </p>
            </div>
          </div>

          <div className="text-center text-xs text-slate-400 sm:text-end">
            <p>
              Designed &amp; engineered by{" "}
              <a
                href="https://marawanlabs.com"
                target="_blank"
                rel="noopener"
                className="font-semibold text-amber-300 underline-offset-4 hover:underline"
              >
                Marawan Labs (marawanlabs.com)
              </a>
            </p>
            <p className="mt-1 text-slate-500">MIT Licensed • Built for readers everywhere</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
