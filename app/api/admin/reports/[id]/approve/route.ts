import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequestAuthenticated } from "@/lib/admin-auth";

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

  try {
    const existing = await prisma.report.findUnique({ where: { id: cleanId } });
    if (!existing) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const updated =
      existing.verificationStatus === "VERIFIED"
        ? existing
        : await prisma.report.update({
            where: { id: cleanId },
            data: {
              verificationStatus: "VERIFIED",
              verifiedBy: "admin",
              verifiedAt: new Date(),
              rejectionReason: null,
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
      "[PATCH /api/admin/reports/[id]/approve] Error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to approve report." },
      { status: 500 }
    );
  }
}
