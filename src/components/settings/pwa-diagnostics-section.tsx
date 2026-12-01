"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, RefreshCw, Smartphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePwa } from "@/components/pwa-register";

interface CheckResult {
  label: string;
  ok: boolean;
  detail: string;
}

export function PwaDiagnosticsSection() {
  const { canInstall, installPwa } = usePwa();
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [checking, setChecking] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  const runDiagnostics = useCallback(async () => {
    if (typeof window === "undefined") return;
    setChecking(true);
    const results: CheckResult[] = [];

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    // 1. Secure Context
    results.push({
      label: "HTTPS / Secure Context",
      ok: window.isSecureContext,
      detail: window.isSecureContext
        ? window.location.origin
        : `Insecure origin (${window.location.origin}) — HTTPS required`,
    });

    // 2. Manifest fetch (credentials: omit, matching browser spec)
    try {
      const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      const href = link?.getAttribute("href") || "/manifest.webmanifest";
      const res = await fetch(href, { credentials: "omit", cache: "no-store" });
      const clerkHeader = res.headers.get("x-clerk-auth-status");
      if (!res.ok || res.redirected) {
        results.push({
          label: "Web App Manifest",
          ok: false,
          detail: `HTTP ${res.status}${res.redirected ? ` (redirected to ${res.url})` : ""}`,
        });
      } else if (clerkHeader) {
        results.push({
          label: "Web App Manifest",
          ok: false,
          detail: `Intercepted by auth middleware (${clerkHeader})`,
        });
      } else {
        const json = await res.json();
        const pngIcons = Array.isArray(json.icons)
          ? json.icons.filter((i: { type?: string }) => i.type === "image/png").length
          : 0;
        results.push({
          label: "Web App Manifest",
          ok: Boolean(json.name && json.start_url && json.display && pngIcons >= 2),
          detail: `${href} (${res.status}, ${pngIcons} PNG icons, display: ${json.display})`,
        });
      }
    } catch (err) {
      results.push({
        label: "Web App Manifest",
        ok: false,
        detail: err instanceof Error ? err.message : "Failed to fetch manifest",
      });
    }

    // 3. Service Worker
    if ("serviceWorker" in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        const active = regs.find((r) => r.active);
        const controlling = Boolean(navigator.serviceWorker.controller);
        results.push({
          label: "Service Worker",
          ok: Boolean(active),
          detail: active
            ? `${active.active?.state}${controlling ? " (controlling page)" : " (reload once to control)"}`
            : "Not registered yet",
        });
      } catch (err) {
        results.push({
          label: "Service Worker",
          ok: false,
          detail: err instanceof Error ? err.message : "SW check failed",
        });
      }
    } else {
      results.push({
        label: "Service Worker",
        ok: false,
        detail: "Unsupported in this browser",
      });
    }

    // 4. Install Prompt / Installed state
    results.push({
      label: "Install Status",
      ok: standalone || canInstall,
      detail: standalone
        ? "Already running as an installed app"
        : canInstall
          ? "Ready to install"
          : "Waiting for browser installability signal (use Chrome menu → Add to Home screen → Install)",
    });

    setChecks(results);
    setChecking(false);
  }, [canInstall]);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  return (
    <section className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">PWA &amp; Install Status</h2>
          {isStandalone && (
            <Badge variant="secondary" className="text-[11px]">
              Installed
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canInstall && !isStandalone && (
            <Button size="sm" onClick={() => void installPwa()} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Install Midad
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void runDiagnostics()}
            disabled={checking}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            Re-check
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        {checks.map((c) => (
          <div
            key={c.label}
            className="flex items-start justify-between gap-3 rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0">
              {c.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-medium text-foreground">{c.label}</div>
                <div className="text-muted-foreground break-all">{c.detail}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
