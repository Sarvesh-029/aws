import { NextRequest, NextResponse } from "next/server";
import type { VerificationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isAdminRequestAuthenticated } from "@/lib/admin-auth";
import { attachPresignedUrls } from "@/lib/reports-service";
import { reportCutoff } from "@/lib/report-ttl";

const ALLOWED_STATUSES = new Set<VerificationStatus>([
  "PENDING",
  "VERIFIED",
  "REJECTED",
]);

export async function GET(req: NextRequest) {
  if (!(await isAdminRequestAuthenticated(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawStatus =
    req.nextUrl.searchParams.get("status")?.trim().toUpperCase() || "PENDING";
  if (!ALLOWED_STATUSES.has(rawStatus as VerificationStatus)) {
    return NextResponse.json(
      { error: "Invalid status. Expected PENDING, VERIFIED, or REJECTED." },
      { status: 400 }
    );
  }

  try {
    const rows = await prisma.report.findMany({
      where: {
        verificationStatus: rawStatus as VerificationStatus,
        createdAt: { gte: reportCutoff() },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const mapped = rows.map((row) => ({
      id: row.id,
      type: row.type,
      description: row.description,
      latitude: row.latitude,
      longitude: row.longitude,
      severity: row.severity,
      imageUrl: row.imageUrl ?? null,
      status: row.status,
      waterPresent: row.waterPresent,
      verificationStatus: row.verificationStatus,
      verifiedBy: row.verifiedBy ?? null,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      rejectionReason: row.rejectionReason ?? null,
      demoMode: row.demoMode,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    const reports = await attachPresignedUrls(mapped);
    return NextResponse.json({ reports });
  } catch (err) {
    console.error(
      "[GET /api/admin/reports] Error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to load admin reports." },
      { status: 500 }
    );
  }
}
