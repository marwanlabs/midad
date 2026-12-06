import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import {
  DEFAULT_USER_READER_SETTINGS,
  clampMaxRecentLocations,
  sanitizeHighlightColors,
  type UserReaderSettings,
} from "@/lib/reader-config";
import { sanitizeAiConfig } from "@/lib/ai-config";

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    const row = await prisma.userSettings.findUnique({ where: { userId } });
    if (!row) {
      return NextResponse.json({ settings: DEFAULT_USER_READER_SETTINGS });
    }

    const settings: UserReaderSettings = {
      highlightColors: sanitizeHighlightColors(row.highlightColors),
      showClock: row.showClock,
      clockFormat: row.clockFormat === "24h" ? "24h" : "12h",
      pageTurnAnimation: row.pageTurnAnimation,
      pageTurnStyle: row.pageTurnStyle === "slide" ? "slide" : "flip",
      volumeKeyTurn: row.volumeKeyTurn,
      volumeKeyInvert: row.volumeKeyInvert,
      defaultNoteMode: row.defaultNoteMode === "handwritten" ? "handwritten" : "text",
      maxRecentLocations: clampMaxRecentLocations(row.maxRecentLocations),
      aiConfig: sanitizeAiConfig(row.aiConfig),
    };

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = (await request.json()) as Partial<UserReaderSettings>;

    const highlightColors = sanitizeHighlightColors(body.highlightColors);
    const showClock =
      typeof body.showClock === "boolean"
        ? body.showClock
        : DEFAULT_USER_READER_SETTINGS.showClock;
    const clockFormat = body.clockFormat === "24h" ? "24h" : "12h";
    const pageTurnAnimation =
      typeof body.pageTurnAnimation === "boolean"
        ? body.pageTurnAnimation
        : DEFAULT_USER_READER_SETTINGS.pageTurnAnimation;
    const pageTurnStyle = body.pageTurnStyle === "slide" ? "slide" : "flip";
    const volumeKeyTurn =
      typeof body.volumeKeyTurn === "boolean"
        ? body.volumeKeyTurn
        : DEFAULT_USER_READER_SETTINGS.volumeKeyTurn;
    const volumeKeyInvert =
      typeof body.volumeKeyInvert === "boolean"
        ? body.volumeKeyInvert
        : DEFAULT_USER_READER_SETTINGS.volumeKeyInvert;
    const defaultNoteMode =
      body.defaultNoteMode === "handwritten" ? "handwritten" : "text";
    const maxRecentLocations = clampMaxRecentLocations(body.maxRecentLocations);
    const aiConfig = sanitizeAiConfig(body.aiConfig);

    const saved = await prisma.userSettings.upsert({
      where: { userId },
      update: {
        highlightColors: highlightColors as unknown as Prisma.InputJsonValue,
        showClock,
        clockFormat,
        pageTurnAnimation,
        pageTurnStyle,
        volumeKeyTurn,
        volumeKeyInvert,
        defaultNoteMode,
        maxRecentLocations,
        aiConfig: aiConfig as unknown as Prisma.InputJsonValue,
      },
      create: {
        userId,
        highlightColors: highlightColors as unknown as Prisma.InputJsonValue,
        showClock,
        clockFormat,
        pageTurnAnimation,
        pageTurnStyle,
        volumeKeyTurn,
        volumeKeyInvert,
        defaultNoteMode,
        maxRecentLocations,
        aiConfig: aiConfig as unknown as Prisma.InputJsonValue,
      },
    });

    const settings: UserReaderSettings = {
      highlightColors: sanitizeHighlightColors(saved.highlightColors),
      showClock: saved.showClock,
      clockFormat: saved.clockFormat === "24h" ? "24h" : "12h",
      pageTurnAnimation: saved.pageTurnAnimation,
      pageTurnStyle: saved.pageTurnStyle === "slide" ? "slide" : "flip",
      volumeKeyTurn: saved.volumeKeyTurn,
      volumeKeyInvert: saved.volumeKeyInvert,
      defaultNoteMode: saved.defaultNoteMode === "handwritten" ? "handwritten" : "text",
      maxRecentLocations: clampMaxRecentLocations(saved.maxRecentLocations),
      aiConfig: sanitizeAiConfig(saved.aiConfig),
    };

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("PUT /api/settings error:", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
