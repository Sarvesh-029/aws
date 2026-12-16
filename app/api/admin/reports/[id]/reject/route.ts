import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequestAuthenticated } from "@/lib/admin-auth";
import { sanitizeText } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequestAuthenticated(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const cleanId = id?.trim();
  if (!cleanId || cleanId.length > 100) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  let body: { reason?: unknown };
  try {
    body = (await req.json()) as { reason?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (typeof body.reason !== "string") {
    return NextResponse.json(
      { error: "Rejection reason is required." },
      { status: 400 }
    );
  }

  const cleanReason = sanitizeText(body.reason, 500);
  if (cleanReason.length < 3) {
    return NextResponse.json(
      { error: "Rejection reason must be at least 3 characters." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.report.findUnique({ where: { id: cleanId } });
    if (!existing) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const updated =
      existing.verificationStatus === "REJECTED"
        ? existing
        : await prisma.report.update({
            where: { id: cleanId },
            data: {
              verificationStatus: "REJECTED",
              rejectionReason: cleanReason,
              verifiedBy: "admin",
              verifiedAt: new Date(),
            },
          });

    return NextResponse.json({
      report: {
        id: updated.id,
        verificationStatus: updated.verificationStatus,
        verifiedBy: updated.verifiedBy,
        verifiedAt: updated.verifiedAt?.toISOString() ?? null,
        rejectionReason: updated.rejectionReason,
      },
    });
  } catch (err) {
    console.error(
      "[PATCH /api/admin/reports/[id]/reject] Error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to reject report." },
      { status: 500 }
    );
  }
}
