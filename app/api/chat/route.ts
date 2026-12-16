import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const ALLOWED_ROOMS = new Set(["maharashtra", "mumbai", "pune", "konkan"]);
const LINK_PATTERN = /(?:https?:\/\/|www\.)/i;
const BLOCKED_WORDS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "slut",
  "whore",
  "dick",
  "cunt",
  "madarchod",
  "behenchod",
  "bhosdike",
  "chutiya",
  "gaandu",
  "randi",
];
const BLOCKED_WORD_PATTERN = new RegExp(`\\b(${BLOCKED_WORDS.join("|")})\\b`, "i");

function getIpHash(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const firstIp = forwarded.split(",")[0]?.trim() || "unknown";
  const salt = process.env.CHAT_SALT ?? "";
  return crypto.createHash("sha256").update(`${firstIp}${salt}`).digest("hex");
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const room = (sp.get("room") ?? "").trim().toLowerCase();

  if (!ALLOWED_ROOMS.has(room)) {
    return NextResponse.json(
      { error: "Invalid room. Allowed rooms: maharashtra, mumbai, pune, konkan." },
      { status: 400 }
    );
  }

  const afterParam = sp.get("after");
  let cutoff: Date;
  if (afterParam) {
    const parsed = new Date(afterParam);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: "Invalid 'after' timestamp." },
        { status: 400 }
      );
    }
    cutoff = parsed;
  } else {
    cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  }

  try {
    const messages = await prisma.chatMessage.findMany({
      where: {
        room,
        hidden: false,
        createdAt: { gt: cutoff },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
      select: {
        id: true,
        nickname: true,
        body: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { messages },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/chat] Error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to load community chat messages." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let raw: { room?: unknown; nickname?: unknown; body?: unknown };
  try {
    raw = (await req.json()) as { room?: unknown; nickname?: unknown; body?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const room = typeof raw.room === "string" ? raw.room.trim().toLowerCase() : "";
  const nickname = typeof raw.nickname === "string" ? raw.nickname.trim() : "";
  const body = typeof raw.body === "string" ? raw.body.trim() : "";

  if (!ALLOWED_ROOMS.has(room)) {
    return NextResponse.json(
      { error: "Invalid room. Allowed rooms: maharashtra, mumbai, pune, konkan." },
      { status: 400 }
    );
  }

  if (nickname.length < 2 || nickname.length > 20) {
    return NextResponse.json(
      { error: "Nickname must be between 2 and 20 characters." },
      { status: 400 }
    );
  }

  if (body.length < 1 || body.length > 300) {
    return NextResponse.json(
      { error: "Message must be between 1 and 300 characters." },
      { status: 400 }
    );
  }

  if (LINK_PATTERN.test(body)) {
    return NextResponse.json(
      { error: "Links are not allowed in community chat." },
      { status: 400 }
    );
  }

  if (BLOCKED_WORD_PATTERN.test(body) || BLOCKED_WORD_PATTERN.test(nickname)) {
    return NextResponse.json(
      { error: "Message contains inappropriate language." },
      { status: 400 }
    );
  }

  const ipHash = getIpHash(req);
  const windowStart = new Date(Date.now() - 30 * 1000);

  try {
    const recentCount = await prisma.chatMessage.count({
      where: {
        ipHash,
        createdAt: { gte: windowStart },
      },
    });

    if (recentCount >= 5) {
      return NextResponse.json(
        { error: "Slow down a little" },
        { status: 429 }
      );
    }

    const message = await prisma.chatMessage.create({
      data: {
        room,
        nickname,
        body,
        ipHash,
      },
      select: {
        id: true,
        nickname: true,
        body: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat] Error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to send message right now." },
      { status: 500 }
    );
  }
}
