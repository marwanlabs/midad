import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const bookId = request.nextUrl.searchParams.get("bookId");
    if (!bookId) {
      return NextResponse.json({ error: "bookId is required" }, { status: 400 });
    }

    const progress = await prisma.readingProgress.findUnique({
      where: { bookId },
    });

    return NextResponse.json({
      progress: progress
        ? {
            currentCfi: progress.currentCfi,
            progressPercentage: Number(progress.progressPercentage ?? 0),
            updatedAt: progress.updatedAt,
          }
        : null,
    });
  } catch (error) {
    console.error("GET /api/progress error:", error);
    return NextResponse.json({ error: "Failed to fetch progress" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = await request.json();
    const { bookId, currentCfi, progressPercentage, deviceId, deviceName, platform } =
      body as {
        bookId?: string;
        currentCfi?: string;
        progressPercentage?: number;
        deviceId?: string;
        deviceName?: string;
        platform?: string;
      };

    if (!bookId || !currentCfi) {
      return NextResponse.json(
        { error: "bookId and currentCfi are required" },
        { status: 400 }
      );
    }

    const clampedPct = Math.max(0, Math.min(100, Number(progressPercentage ?? 0)));

    const progress = await prisma.readingProgress.upsert({
      where: { bookId },
      update: {
        currentCfi,
        progressPercentage: clampedPct,
      },
      create: {
        bookId,
        currentCfi,
        progressPercentage: clampedPct,
      },
    });

    const cleanDeviceId = deviceId?.trim().slice(0, 64);
    if (cleanDeviceId) {
      const cleanName = deviceName?.trim().slice(0, 100) || "My Device";
      const cleanPlatform = platform?.trim().slice(0, 50) || "desktop";

      await prisma.device.upsert({
        where: { id: cleanDeviceId },
        update: {
          name: cleanName,
          platform: cleanPlatform,
          userId,
          lastSeenAt: new Date(),
        },
        create: {
          id: cleanDeviceId,
          userId,
          name: cleanName,
          platform: cleanPlatform,
          lastSeenAt: new Date(),
        },
      });

      await prisma.deviceReadingProgress.upsert({
        where: {
          bookId_deviceId: {
            bookId,
            deviceId: cleanDeviceId,
          },
        },
        update: {
          currentCfi,
          progressPercentage: clampedPct,
        },
        create: {
          bookId,
          deviceId: cleanDeviceId,
          currentCfi,
          progressPercentage: clampedPct,
        },
      });
    }

    return NextResponse.json({
      progress: {
        currentCfi: progress.currentCfi,
        progressPercentage: Number(progress.progressPercentage ?? 0),
        updatedAt: progress.updatedAt,
      },
    });
  } catch (error) {
    console.error("POST /api/progress error:", error);
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
}
