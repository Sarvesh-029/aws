import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const updated = await prisma.chatMessage.update({
      where: { id },
      data: { flags: { increment: 1 } },
      select: { id: true, flags: true, hidden: true },
    });

    if (updated.flags >= 3 && !updated.hidden) {
      await prisma.chatMessage.update({
        where: { id },
        data: { hidden: true },
      });
    }
  } catch {
    // Message may not exist; still return { ok: true }
  }

  return NextResponse.json({ ok: true });
}
