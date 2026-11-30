import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    const devices = await prisma.device.findMany({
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
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      devices: devices.map((d) => {
        const latest = d.progresses[0] ?? null;
        return {
          id: d.id,
          name: d.name,
          platform: d.platform || "desktop",
          lastSeenAt: d.lastSeenAt,
          latestProgress: latest
            ? {
                bookId: latest.bookId,
                bookTitle: latest.book.title,
                bookAuthor: latest.book.author,
                currentCfi: latest.currentCfi,
                progressPercentage: Number(latest.progressPercentage ?? 0),
                updatedAt: latest.updatedAt,
              }
            : null,
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/devices error:", error);
    return NextResponse.json({ error: "Failed to load devices" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = (await request.json()) as {
      deviceId?: string;
      name?: string;
      platform?: string;
    };

    const deviceId = body.deviceId?.trim();
    const name = body.name?.trim().slice(0, 100);
    const platform = body.platform?.trim().slice(0, 50) || "desktop";

    if (!deviceId || !name) {
      return NextResponse.json(
        { error: "deviceId and name are required" },
        { status: 400 }
      );
    }

    const device = await prisma.device.upsert({
      where: { id: deviceId },
      update: {
        name,
        platform,
        userId,
        lastSeenAt: new Date(),
      },
      create: {
        id: deviceId,
        userId,
        name,
        platform,
        lastSeenAt: new Date(),
      },
    });

    return NextResponse.json({
      device: {
        id: device.id,
        name: device.name,
        platform: device.platform || "desktop",
        lastSeenAt: device.lastSeenAt,
      },
    });
  } catch (error) {
    console.error("POST /api/devices error:", error);
    return NextResponse.json({ error: "Failed to save device" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim();
    if (!deviceId) {
      return NextResponse.json({ error: "deviceId is required" }, { status: 400 });
    }

    const existing = await prisma.device.findFirst({
      where: { id: deviceId, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    await prisma.device.delete({ where: { id: deviceId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/devices error:", error);
    return NextResponse.json({ error: "Failed to delete device" }, { status: 500 });
  }
}
