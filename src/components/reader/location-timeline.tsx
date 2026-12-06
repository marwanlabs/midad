"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  History,
  Monitor,
  Smartphone,
  Tablet,
  Undo2,
  X,
} from "lucide-react";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { formatRelativeTime } from "@/lib/device-identity";

export interface TimelineEntry {
  id: string;
  cfi: string;
  pct: number;
  chapterLabel?: string;
  timestamp: number;
}

export interface DeviceTimelineMarker {
  deviceId: string;
  deviceName: string;
  platform: string;
  currentCfi: string;
  progressPercentage: number;
  updatedAt: string;
}

const timelineKey = (bookId: string) => `maktaba-timeline-${bookId}`;

export function loadTimelineHistory(bookId: string): TimelineEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(timelineKey(bookId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TimelineEntry[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveTimelineHistory(bookId: string, entries: TimelineEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(timelineKey(bookId), JSON.stringify(entries.slice(0, 12)));
  } catch {
    // ignore
  }
}

function DeviceIcon({ platform, className }: { platform: string; className?: string }) {
  if (platform === "tablet") return <Tablet className={className} />;
  if (platform === "desktop") return <Monitor className={className} />;
  return <Smartphone className={className} />;
}

interface LocationTimelineTrackProps {
  entries: TimelineEntry[];
  devices: DeviceTimelineMarker[];
  onJump: (cfi: string, pct: number, label?: string) => void;
}

/**
 * Interactive dots overlaid on the bottom reading progress scrubber.
 * Shows recent jump history dots (amber) and other synced devices (sky/blue rings).
 */
export function LocationTimelineTrack({
  entries,
  devices,
  onJump,
}: LocationTimelineTrackProps) {
  if (entries.length === 0 && devices.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-5 -translate-y-1/2">
      {entries.map((entry) => {
        const left = Math.max(1, Math.min(99, entry.pct));
        return (
          <button
            key={entry.id}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onJump(entry.cfi, entry.pct, entry.chapterLabel);
            }}
            title={`Jump back to ${entry.pct}%${entry.chapterLabel ? ` · ${entry.chapterLabel}` : ""}`}
            style={{ left: `${left}%` }}
            className="pointer-events-auto absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-background bg-amber-500 shadow-xs transition-transform hover:scale-150"
          />
        );
      })}

      {devices.map((dev) => {
        const pct = Math.round(dev.progressPercentage);
        const left = Math.max(1, Math.min(99, pct));
        return (
          <button
            key={dev.deviceId}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onJump(dev.currentCfi, pct, dev.deviceName);
            }}
            title={`${dev.deviceName} is at ${pct}% (${formatRelativeTime(dev.updatedAt)})`}
            style={{ left: `${left}%` }}
            className="pointer-events-auto absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-background bg-sky-500 ring-2 ring-sky-500/35 transition-transform hover:scale-150"
          />
        );
      })}
    </div>
  );
}

interface LocationTimelineStripProps {
  entries: TimelineEntry[];
  devices: DeviceTimelineMarker[];
  currentPct: number;
  surfaceColor: string;
  borderColor: string;
  onJump: (cfi: string, pct: number, label?: string) => void;
  onClearHistory: () => void;
}

/**
 * Floating Kindle-style Timeline pill & expandable strip above the bottom HUD.
 * Displays the chronological jump trail (e.g. 16% -> 70% -> 50%) and other synced devices.
 */
export function LocationTimelineStrip({
  entries,
  devices,
  currentPct,
  surfaceColor,
  borderColor,
  onJump,
  onClearHistory,
}: LocationTimelineStripProps) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || (entries.length === 0 && devices.length === 0)) return null;

  const latest = entries[0];

  return (
    <div className="fixed inset-x-3 bottom-16 z-30 mx-auto flex max-w-lg flex-col items-center gap-1.5">
      {expanded && (
        <div
          className="w-full rounded-2xl border p-3 text-xs shadow-xl backdrop-blur-md"
          style={{ backgroundColor: surfaceColor, borderColor }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <History className="h-3.5 w-3.5 text-amber-500" />
              Reading Timeline
            </span>
            <div className="flex items-center gap-1">
              {entries.length > 0 && (
                <DeleteSwallowButton
                  variant="ghost"
                  size="sm"
                  onDelete={onClearHistory}
                  title="Clear jump history"
                  iconClassName="h-3 w-3"
                  className="h-auto gap-1 rounded-md px-1.5 py-0.5 text-[11px] opacity-65 hover:bg-accent hover:opacity-100"
                >
                  Clear
                </DeleteSwallowButton>
              )}
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse timeline"
                className="cursor-pointer rounded-md p-1 opacity-65 hover:bg-accent hover:opacity-100"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Chronological jump history */}
          {entries.length > 0 && (
            <div className="mb-2.5">
              <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider opacity-60">
                Recent Locations
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {[...entries].reverse().map((entry, idx) => (
                  <div key={entry.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onJump(entry.cfi, entry.pct, entry.chapterLabel)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-medium transition-colors hover:bg-amber-500/20"
                    >
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      <span className="tabular-nums">{entry.pct}%</span>
                      {entry.chapterLabel && (
                        <span className="max-w-[7rem] truncate opacity-75" dir="auto">
                          · {entry.chapterLabel}
                        </span>
                      )}
                    </button>
                    {idx < entries.length - 1 && (
                      <span className="opacity-40">→</span>
                    )}
                  </div>
                ))}
                <span className="opacity-40">→</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 font-semibold text-primary tabular-nums">
                  {currentPct}% (Now)
                </span>
              </div>
            </div>
          )}

          {/* Other synced devices on the same timeline */}
          {devices.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider opacity-60">
                Other Devices
              </p>
              <div className="flex flex-wrap gap-1.5">
                {devices.map((dev) => {
                  const pct = Math.round(dev.progressPercentage);
                  return (
                    <button
                      key={dev.deviceId}
                      type="button"
                      onClick={() => onJump(dev.currentCfi, pct, dev.deviceName)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-medium transition-colors hover:bg-sky-500/20"
                    >
                      <DeviceIcon
                        platform={dev.platform}
                        className="h-3 w-3 text-sky-500"
                      />
                      <span>{dev.deviceName}</span>
                      <span className="font-semibold tabular-nums text-sky-500">
                        {pct}%
                      </span>
                      <span className="opacity-65">
                        · {formatRelativeTime(dev.updatedAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact Floating Pill */}
      <div
        className="flex items-center gap-1 rounded-full border px-2 py-1 text-xs shadow-lg backdrop-blur-md"
        style={{ backgroundColor: surfaceColor, borderColor }}
      >
        {latest ? (
          <button
            type="button"
            onClick={() => onJump(latest.cfi, latest.pct, latest.chapterLabel)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-primary hover:bg-accent"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Back to {latest.pct}%
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-1 font-medium opacity-85 hover:bg-accent hover:opacity-100"
        >
          <span className="flex items-center gap-1">
            {entries.slice(0, 3).map((e) => (
              <span key={e.id} className="h-2 w-2 rounded-full bg-amber-500" />
            ))}
            {devices.slice(0, 2).map((d) => (
              <span key={d.deviceId} className="h-2 w-2 rounded-full bg-sky-500" />
            ))}
          </span>
          <span>
            Timeline ({entries.length + devices.length})
          </span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Hide timeline"
          className="cursor-pointer rounded-full p-1 opacity-60 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
