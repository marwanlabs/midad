import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalize Arabic text for tashkeel-agnostic search:
 * - Removes diacritics (harakat/tashkeel) and tatweel
 * - Normalizes Alef variants (أ, إ, آ -> ا)
 * - Normalizes Teh Marbuta (ة -> ه) and Alef Maksura (ى -> ي)
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

export function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}
