import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const currentDeviceId =
      request.nextUrl.searchParams.get("deviceId")?.trim() || null;

    const [books, devices] = await Promise.all([
      prisma.book.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        include: {
          progress: true,
          _count: {
            select: { annotations: true, vocabulary: true },
          },
        },
      }),
      prisma.device.findMany({
        where: { userId },
        orderBy: { lastSeenAt: "desc" },
        include: {
          progresses: {
            orderBy: { updatedAt: "desc" },
            take: 1,
            include: {
              book: {
                select: {
                  id: true,
                  title: true,
                  author: true,
                  coverImagePath: true,
                },
              },
            },
          },
        },
      }),
    ]);

    type DeviceContinueEntry = {
      deviceId: string;
      deviceName: string;
      platform: string;
      bookId: string;
      title: string;
      author: string | null;
      hasCover: boolean;
      currentCfi: string;
      progressPercentage: number;
      updatedAt: string;
    };

    const deviceEntries: DeviceContinueEntry[] = [];
    for (const dev of devices) {
      const latest = dev.progresses[0];
      if (!latest || !latest.book) continue;
      deviceEntries.push({
        deviceId: dev.id,
        deviceName: dev.name,
        platform: dev.platform || "desktop",
        bookId: latest.book.id,
        title: latest.book.title,
        author: latest.book.author,
        hasCover: Boolean(latest.book.coverImagePath),
        currentCfi: latest.currentCfi,
        progressPercentage: Number(latest.progressPercentage ?? 0),
        updatedAt: latest.updatedAt.toISOString(),
      });
    }

    const thisDeviceEntry = currentDeviceId
      ? deviceEntries.find((e) => e.deviceId === currentDeviceId) || null
      : null;

    const thisDeviceTime = thisDeviceEntry
      ? new Date(thisDeviceEntry.updatedAt).getTime()
      : 0;

    // Only show other devices whose latest reading change happened AFTER this device's latest change
    const otherDevices = deviceEntries
      .filter((e) => {
        if (currentDeviceId && e.deviceId === currentDeviceId) return false;
        const otherTime = new Date(e.updatedAt).getTime();
        if (thisDeviceEntry) {
          if (otherTime <= thisDeviceTime) return false;
          // If same book and identical CFI, no need to duplicate
          if (
            e.bookId === thisDeviceEntry.bookId &&
            e.currentCfi === thisDeviceEntry.currentCfi
          ) {
            return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );

    return NextResponse.json({
      books: books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        language: b.language || "en",
        hasCover: Boolean(b.coverImagePath),
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        progress: b.progress
          ? {
              currentCfi: b.progress.currentCfi,
              progressPercentage: Number(b.progress.progressPercentage ?? 0),
              updatedAt: b.progress.updatedAt,
            }
          : null,
        annotationsCount: b._count.annotations,
        vocabularyCount: b._count.vocabulary,
      })),
      continueReading: {
        thisDevice: thisDeviceEntry,
        otherDevices,
      },
    });
  } catch (error) {
    console.error("GET /api/books error:", error);
    return NextResponse.json(
      { error: "Failed to load books. Ensure PostgreSQL is running." },
      { status: 500 }
    );
  }
}
