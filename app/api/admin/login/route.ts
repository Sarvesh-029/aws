import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSessionToken,
  getMissingAdminAuthEnvVars,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { getClientIp, isRateLimited } from "@/lib/security";

const LOGIN_RATE_LIMIT_MAX = 5;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const FAILED_LOGIN_DELAY_MS = 400;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (
    isRateLimited(
      `admin-login:${ip}`,
      LOGIN_RATE_LIMIT_MAX,
      LOGIN_RATE_LIMIT_WINDOW_MS
    )
  ) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait 15 minutes." },
      { status: 429 }
    );
  }

  let body: { password?: unknown };
  try {
    body = (await req.json()) as { password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (typeof body.password !== "string" || !body.password) {
    return NextResponse.json(
      { error: "Password is required." },
      { status: 400 }
    );
  }

  const missingEnvVars = getMissingAdminAuthEnvVars();
  if (missingEnvVars.length > 0) {
    console.error(
      `[POST /api/admin/login] Missing required server environment variable(s): ${missingEnvVars.join(", ")}`
    );
    return NextResponse.json(
      { error: "Admin authentication is not configured on this server." },
      { status: 500 }
    );
  }

  const valid = await verifyAdminPassword(body.password);
  if (!valid) {
    await sleep(FAILED_LOGIN_DELAY_MS);
    return NextResponse.json(
      { error: "Invalid admin password." },
      { status: 401 }
    );
  }

  const token = await createAdminSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: "Failed to create admin session." },
      { status: 500 }
    );
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
  return res;
}
