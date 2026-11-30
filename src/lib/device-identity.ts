"use client";

export type DevicePlatform = "mobile" | "tablet" | "desktop";

export interface DeviceIdentity {
  deviceId: string;
  deviceName: string;
  platform: DevicePlatform;
}

const DEVICE_ID_KEY = "maktaba-device-id";
const DEVICE_NAME_KEY = "maktaba-device-name";
export const DEVICE_NAME_CHANGED_EVENT = "maktaba:device-name-changed";

function detectPlatformAndDefaultName(): {
  platform: DevicePlatform;
  defaultName: string;
} {
  if (typeof navigator === "undefined") {
    return { platform: "desktop", defaultName: "My Device" };
  }

  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) {
    return { platform: "mobile", defaultName: "iPhone" };
  }
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    return { platform: "tablet", defaultName: "iPad" };
  }
  if (/Android/i.test(ua)) {
    const isMobile = /Mobile/i.test(ua);
    return {
      platform: isMobile ? "mobile" : "tablet",
      defaultName: isMobile ? "Android Phone" : "Android Tablet",
    };
  }
  if (/Macintosh|Mac OS X/i.test(ua)) {
    return { platform: "desktop", defaultName: "Mac" };
  }
  if (/Windows/i.test(ua)) {
    return { platform: "desktop", defaultName: "Windows PC" };
  }
  if (/Linux/i.test(ua)) {
    return { platform: "desktop", defaultName: "Linux PC" };
  }
  return { platform: "desktop", defaultName: "Web Browser" };
}

function generateDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateDeviceIdentity(): DeviceIdentity {
  const { platform, defaultName } = detectPlatformAndDefaultName();

  if (typeof window === "undefined") {
    return { deviceId: "ssr-device", deviceName: defaultName, platform };
  }

  let deviceId = "";
  let deviceName = "";
  try {
    deviceId = localStorage.getItem(DEVICE_ID_KEY) || "";
    if (!deviceId) {
      deviceId = generateDeviceId();
      localStorage.setItem(DEVICE_ID_KEY, deviceId);
    }

    deviceName = localStorage.getItem(DEVICE_NAME_KEY) || "";
    if (!deviceName) {
      deviceName = defaultName;
      localStorage.setItem(DEVICE_NAME_KEY, deviceName);
    }
  } catch {
    if (!deviceId) deviceId = generateDeviceId();
    if (!deviceName) deviceName = defaultName;
  }

  return { deviceId, deviceName, platform };
}

export function setLocalDeviceName(name: string): DeviceIdentity {
  const trimmed = name.trim().slice(0, 100);
  const current = getOrCreateDeviceIdentity();
  const nextName = trimmed || current.deviceName;
  try {
    localStorage.setItem(DEVICE_NAME_KEY, nextName);
    window.dispatchEvent(
      new CustomEvent(DEVICE_NAME_CHANGED_EVENT, { detail: { deviceName: nextName } })
    );
  } catch {
    // ignore storage errors
  }
  return { ...current, deviceName: nextName };
}

export async function registerDeviceWithServer(
  customName?: string
): Promise<DeviceIdentity> {
  const identity = customName
    ? setLocalDeviceName(customName)
    : getOrCreateDeviceIdentity();

  try {
    await fetch("/api/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: identity.deviceId,
        name: identity.deviceName,
        platform: identity.platform,
      }),
    });
  } catch {
    // offline or transient failure
  }

  return identity;
}

export function formatRelativeTime(isoString: string | Date): string {
  const date = typeof isoString === "string" ? new Date(isoString) : isoString;
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return "just now";
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}
