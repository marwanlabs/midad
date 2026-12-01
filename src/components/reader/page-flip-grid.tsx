"use client";

import { useEffect, useState } from "react";
import type { Book, NavItem } from "epubjs";
import { BookOpen, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

interface PageCardItem {
  id: string;
  pageNumber: number;
  excerpt: string;
  approxPct: number;
  href: string;
}

interface ChapterCardGroup {
  id: string;
  title: string;
  href: string;
  cards: PageCardItem[];
}

interface PageFlipGridProps {
  open: boolean;
  onClose: () => void;
  book: Book | null;
  toc: NavItem[];
  currentPct: number;
  isRtl: boolean;
  googleFont: string;
  themeColors: {
    bg: string;
    fg: string;
    surface: string;
    border: string;
    isDark: boolean;
  };
  onSelectPage: (href: string, approxPct: number, chapterTitle: string) => void;
}

const CHARS_PER_CARD = 950;

function flattenToc(items: NavItem[]): NavItem[] {
  const out: NavItem[] = [];
  for (const item of items) {
    out.push(item);
    if (item.subitems && item.subitems.length > 0) {
      out.push(...flattenToc(item.subitems));
    }
  }
  return out;
}

export function PageFlipGrid({
  open,
  onClose,
  book,
  toc,
  currentPct,
  isRtl,
  googleFont,
  themeColors,
  onSelectPage,
}: PageFlipGridProps) {
  const [groups, setGroups] = useState<ChapterCardGroup[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !book) return;
    let cancelled = false;

    async function buildGrid() {
      setLoading(true);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const spineItems: any[] = (book?.spine as any)?.spineItems || [];
        const flatToc = flattenToc(toc);
        const built: ChapterCardGroup[] = [];
        const totalSpine = Math.max(1, spineItems.length);

        for (let sIdx = 0; sIdx < spineItems.length; sIdx++) {
          if (cancelled) return;
          const item = spineItems[sIdx];
          if (!item) continue;

          try {
            await item.load(book!.load.bind(book));
            const rawText = (item.document?.body?.textContent || "")
              .replace(/\s+/g, " ")
              .trim();
            item.unload();

            if (!rawText || rawText.length < 15) continue;

            const cleanHref = (item.href || "").split("#")[0];
            const tocMatch = flatToc.find((nav) => {
              const navHref = (nav.href || "").split("#")[0];
              return navHref && (cleanHref.endsWith(navHref) || navHref.endsWith(cleanHref));
            });
            const title =
              tocMatch?.label?.trim() ||
              item.idref ||
              `Section ${sIdx + 1}`;

            const pageCount = Math.max(1, Math.min(24, Math.ceil(rawText.length / CHARS_PER_CARD)));
            const cards: PageCardItem[] = [];
            const chapterStartPct = (sIdx / totalSpine) * 100;
            const chapterSpanPct = (1 / totalSpine) * 100;

            for (let p = 0; p < pageCount; p++) {
              const start = p * CHARS_PER_CARD;
              const slice = rawText.slice(start, start + 340).trim();
              const approxPct = Math.min(
                100,
                Math.round(chapterStartPct + ((p + 0.5) / pageCount) * chapterSpanPct)
              );
              cards.push({
                id: `${sIdx}-${p}`,
                pageNumber: p + 1,
                excerpt: slice,
                approxPct,
                href: item.href,
              });
            }

            built.push({
              id: `${item.href || sIdx}-${sIdx}`,
              title,
              href: item.href,
              cards,
            });

            // Stream progressive updates every 3 chapters so the UI feels instant
            if (built.length % 3 === 0 && !cancelled) {
              setGroups([...built]);
            }
          } catch {
            // skip unreadable spine item
          }
        }

        if (!cancelled) {
          setGroups(built);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (groups.length === 0) {
      void buildGrid();
    }

    return () => {
      cancelled = true;
    };
  }, [open, book, toc, groups.length]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col"
      style={{ backgroundColor: themeColors.surface, color: themeColors.fg }}
    >
      {/* Top Bar */}
      <header
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{ borderColor: themeColors.border }}
      >
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold">Page Flip View</h2>
          <Badge variant="secondary" className="text-[11px] tabular-nums">
            {currentPct}%
          </Badge>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X className="h-4 w-4" />
          <span>Normal View</span>
        </Button>
      </header>

      <ScrollArea className="flex-1 px-4 py-5">
        <div className="mx-auto max-w-6xl space-y-7 pb-10">
          {loading && groups.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-20 opacity-70">
              <Loader2 className="h-7 w-7 animate-spin" />
              <p className="text-xs">Generating chapter page cards...</p>
            </div>
          )}

          {groups.map((group) => (
            <section key={group.id} className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b pb-1.5" style={{ borderColor: themeColors.border }}>
                <h3
                  className="truncate text-sm font-semibold"
                  dir={isRtl ? "rtl" : "auto"}
                >
                  {group.title}
                </h3>
                <span className="shrink-0 text-[11px] opacity-60">
                  {group.cards.length} {group.cards.length === 1 ? "page" : "pages"}
                </span>
              </div>

              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                dir={isRtl ? "rtl" : "ltr"}
              >
                {group.cards.map((card) => {
                  const isCurrent = Math.abs(card.approxPct - currentPct) <= 2;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        onSelectPage(card.href, card.approxPct, group.title);
                        onClose();
                      }}
                      style={{
                        backgroundColor: themeColors.bg,
                        color: themeColors.fg,
                        borderColor: isCurrent ? undefined : themeColors.border,
                      }}
                      className={`group relative flex aspect-[3/4] cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-3 text-start shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${
                        isCurrent ? "border-primary ring-2 ring-primary/60" : ""
                      }`}
                    >
                      <p
                        dir={isRtl ? "rtl" : "auto"}
                        className="line-clamp-8 text-[10px] leading-relaxed opacity-85"
                        style={{
                          fontFamily: `'${googleFont}', Georgia, serif`,
                        }}
                      >
                        {card.excerpt}
                      </p>

                      <div
                        className="mt-2 flex items-center justify-between border-t pt-1.5 text-[10px] tabular-nums opacity-70"
                        style={{ borderColor: themeColors.border }}
                      >
                        <span>p. {card.pageNumber}</span>
                        <span className="font-medium">
                          {isCurrent ? "Current · " : ""}
                          {card.approxPct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
