"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Keyboard } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useAppTheme } from "@/components/theme-provider";

const SHORTCUT_GROUPS = [
  {
    title: "Global",
    items: [
      { keys: ["Ctrl", "K"], desc: "Open Command Palette" },
      { keys: ["?"], desc: "Show Keyboard Shortcuts" },
      { keys: ["Alt", "1"], desc: "Go to Library" },
      { keys: ["Alt", "2"], desc: "Go to Vocabulary Builder" },
      { keys: ["Alt", "3"], desc: "Go to Settings" },
      { keys: ["Shift", "D"], desc: "Toggle Light / Dark Theme" },
    ],
  },
  {
    title: "Reader Navigation",
    items: [
      { keys: ["←", "→"], desc: "Previous / Next Page (RTL-aware)" },
      { keys: ["Space"], desc: "Next Page" },
      { keys: ["Shift", "Space"], desc: "Previous Page" },
      { keys: ["M"], desc: "Toggle Paginated / Scrolled Mode" },
    ],
  },
  {
    title: "Reader Panels & Typography",
    items: [
      { keys: ["T"], desc: "Open Table of Contents / Outline" },
      { keys: ["H"], desc: "Open Highlights & Notes" },
      { keys: ["B"], desc: "Bookmark / Unbookmark Current Page" },
      { keys: ["F"], desc: "Search Inside Book" },
      { keys: ["A"], desc: "Appearance, Fonts & Spacing" },
      { keys: ["Esc"], desc: "Toggle Distraction-Free Reading HUD" },
      { keys: ["+"], desc: "Increase Font Size" },
      { keys: ["-"], desc: "Decrease Font Size" },
      { keys: ["0"], desc: "Reset Typography to Default" },
    ],
  },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function dispatchReaderCmd(cmd: string) {
  window.dispatchEvent(new CustomEvent("maktaba-reader-cmd", { detail: { cmd } }));
}

export function KeyboardShortcuts() {
  const router = useRouter();
  const pathname = usePathname();
  const { toggleTheme } = useAppTheme();
  const [open, setOpen] = useState(false);

  const isReading = pathname.startsWith("/read/");

  useEffect(() => {
    function onOpenHelp() {
      setOpen((prev) => !prev);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return;

      // "?" opens/closes shortcuts viewer
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }

      // Alt+1 / Alt+2 / Alt+3 navigation
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "1") {
          e.preventDefault();
          router.push("/");
          return;
        }
        if (e.key === "2") {
          e.preventDefault();
          router.push("/vocabulary");
          return;
        }
        if (e.key === "3") {
          e.preventDefault();
          router.push("/settings");
          return;
        }
      }

      // Shift+D toggles dark/light mode
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        toggleTheme();
        return;
      }

      // Reader-specific single-key shortcuts
      if (!isReading || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "t") {
        e.preventDefault();
        dispatchReaderCmd("toc");
      } else if (key === "h") {
        e.preventDefault();
        dispatchReaderCmd("highlights");
      } else if (key === "b") {
        e.preventDefault();
        dispatchReaderCmd("bookmark");
      } else if (e.key === "Escape") {
        dispatchReaderCmd("hud-toggle");
      } else if (key === "f" || e.key === "/") {
        e.preventDefault();
        dispatchReaderCmd("search");
      } else if (key === "a") {
        e.preventDefault();
        dispatchReaderCmd("typography");
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        dispatchReaderCmd("font-inc");
      } else if (e.key === "-") {
        e.preventDefault();
        dispatchReaderCmd("font-dec");
      } else if (e.key === "0") {
        e.preventDefault();
        dispatchReaderCmd("font-reset");
      } else if (key === "m") {
        e.preventDefault();
        dispatchReaderCmd("flow-toggle");
      } else if (e.key === " ") {
        e.preventDefault();
        dispatchReaderCmd(e.shiftKey ? "prev" : "next");
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("maktaba-open-shortcuts", onOpenHelp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("maktaba-open-shortcuts", onOpenHelp);
    };
  }, [isReading, router, toggleTheme]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-primary" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>
            Press <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">?</kbd> anytime to toggle this reference.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[65dvh] space-y-4 overflow-y-auto pe-1">
          {SHORTCUT_GROUPS.map((group, gi) => (
            <div key={group.title} className="space-y-2">
              {gi > 0 && <Separator />}
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40"
                  >
                    <span>{item.desc}</span>
                    <div className="flex shrink-0 items-center gap-1" dir="ltr">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-md border bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-foreground shadow-xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
