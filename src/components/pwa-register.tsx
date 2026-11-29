"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import { flushSyncQueue, getPendingSyncCount } from "@/lib/offline-store";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  isOnline: boolean;
  pendingSync: number;
  canInstall: boolean;
  installPwa: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  pendingSync: 0,
  canInstall: false,
  installPwa: async () => {},
});

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(navigator.onLine);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .catch((err) => console.warn("SW registration skipped:", err));
    }

    async function refreshPending() {
      const count = await getPendingSyncCount();
      setPendingSync(count);
    }

    async function handleOnline() {
      setIsOnline(true);
      const synced = await flushSyncQueue();
      await refreshPending();
      if (synced > 0) {
        toast.success(`Back online — synced ${synced} offline change${synced === 1 ? "" : "s"}`);
      }
    }

    function handleOffline() {
      setIsOnline(false);
      toast.info("You are offline — downloaded books and dictionaries remain available");
    }

    function handleBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("maktaba-sync-queue-changed", refreshPending);

    // Flush any pending changes on startup if online
    if (navigator.onLine) {
      flushSyncQueue().then(refreshPending);
    } else {
      refreshPending();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("maktaba-sync-queue-changed", refreshPending);
    };
  }, []);

  async function installPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      toast.success("Maktaba installed!");
    }
  }

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        pendingSync,
        canInstall: Boolean(installPrompt),
        installPwa,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  return useContext(PwaContext);
}

export function PwaRegister() {
  return null;
}
