import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { clearRateLimitStore } from "@/lib/security";

// Mock Prisma client
const mockReports: Array<Record<string, unknown>> = [];

vi.mock("@/lib/prisma", () => ({
  prisma: {
    report: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date();
        const created = {
          id: `rep-${mockReports.length + 1}`,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        mockReports.unshift(created);
        return created;
      }),
      findMany: vi.fn(
        async ({
          where,
          take,
          skip,
        }: {
          where?: Record<string, unknown>;
          take?: number;
          skip?: number;
        }) => {
          let filtered = [...mockReports];
          if (where?.type) {
            filtered = filtered.filter((r) => r.type === where.type);
          }
          if (where?.status) {
            filtered = filtered.filter((r) => r.status === where.status);
          }
          const vsFilter = where?.verificationStatus as
            | string
            | { in?: string[] }
            | undefined;
          if (typeof vsFilter === "string") {
            filtered = filtered.filter((r) => r.verificationStatus === vsFilter);
          } else if (vsFilter?.in) {
            filtered = filtered.filter((r) =>
              vsFilter.in!.includes(r.verificationStatus as string)
            );
          }
          const createdAtFilter = where?.createdAt as { gte?: Date } | undefined;
          if (createdAtFilter?.gte instanceof Date) {
            const gteMs = createdAtFilter.gte.getTime();
            filtered = filtered.filter(
              (r) => new Date(r.createdAt as string | Date).getTime() >= gteMs
            );
          }
          const start = skip ?? 0;
          const end = start + (take ?? 50);
          return filtered.slice(start, end);
        }
      ),
      count: vi.fn(async ({ where }: { where?: Record<string, unknown> }) => {
        let filtered = [...mockReports];
        if (where?.type) {
          filtered = filtered.filter((r) => r.type === where.type);
        }
        if (where?.status) {
          filtered = filtered.filter((r) => r.status === where.status);
        }
        const vsFilter = where?.verificationStatus as
          | string
          | { in?: string[] }
          | undefined;
        if (typeof vsFilter === "string") {
          filtered = filtered.filter((r) => r.verificationStatus === vsFilter);
        } else if (vsFilter?.in) {
          filtered = filtered.filter((r) =>
            vsFilter.in!.includes(r.verificationStatus as string)
          );
        }
        const createdAtFilter = where?.createdAt as { gte?: Date } | undefined;
        if (createdAtFilter?.gte instanceof Date) {
          const gteMs = createdAtFilter.gte.getTime();
          filtered = filtered.filter(
            (r) => new Date(r.createdAt as string | Date).getTime() >= gteMs
          );
        }
        return filtered.length;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockReports.find((r) => r.id === where.id) ?? null;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const idx = mockReports.findIndex((r) => r.id === where.id);
          if (idx === -1) throw new Error("Not found");
          mockReports[idx] = {
            ...mockReports[idx],
            ...data,
            updatedAt: new Date(),
          };
          return mockReports[idx];
        }
      ),
    },
  },
}));

import { GET as getReports, POST as createReport } from "@/app/api/reports/route";
import { GET as getReportById } from "@/app/api/reports/[id]/route";
import { GET as adminGetReports } from "@/app/api/admin/reports/route";
import { PATCH as adminApproveReport } from "@/app/api/admin/reports/[id]/approve/route";
import { PATCH as adminRejectReport } from "@/app/api/admin/reports/[id]/reject/route";
import { ADMIN_COOKIE_NAME, createAdminSessionToken } from "@/lib/admin-auth";

describe("Feature 1: /api/reports", () => {
  beforeEach(() => {
    mockReports.length = 0;
    clearRateLimitStore();
  });

  it("creates a report (201), sanitizes HTML/script, and lists it publicly without auth", async () => {
    const req = new NextRequest("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify({
        type: "waterlogging",
        description: "<script>alert(1)</script>Waterlogging near Dadar TT",
        latitude: 19.0178,
        longitude: 72.8478,
        severity: "high",
      }),
    });

    const postRes = await createReport(req);
    expect(postRes.status).toBe(201);
    const postJson = await postRes.json();
    expect(postJson.report.description).toBe("alert(1)Waterlogging near Dadar TT");
    expect(postJson.report.description).not.toContain("<script>");
    expect(postJson.report.status).toBe("active");
    expect(postJson.report.verificationStatus).toBe("PENDING");
    expect(postJson.report.verifiedBy).toBeUndefined();
    expect(postJson.report.rejectionReason).toBeUndefined();

    // Public GET without auth
    const getReq = new NextRequest("http://localhost:3000/api/reports?type=waterlogging&limit=10");
    const getRes = await getReports(getReq);
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.reports).toHaveLength(1);
    expect(getJson.total).toBe(1);
  });

  it("validates coordinates and returns 400 on out-of-range lat/lng", async () => {
    const req = new NextRequest("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.5" },
      body: JSON.stringify({
        type: "waterlogging",
        description: "Test",
        latitude: 120,
        longitude: 72.8,
      }),
    });
    const res = await createReport(req);
    expect(res.status).toBe(400);
  });

  it("returns 404 when report id is missing", async () => {
    const req = new NextRequest("http://localhost:3000/api/reports/nonexistent");
    const res = await getReportById(req, {
      params: Promise.resolve({ id: "nonexistent" }),
    });
    expect(res.status).toBe(404);
  });

  it("excludes reports older than 24h from GET /api/reports and total", async () => {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const makeReport = (id: string, hoursAgo: number) => {
      const ts = new Date(now - hoursAgo * hour);
      return {
        id,
        type: "waterlogging",
        description: `Report ${hoursAgo}h ago`,
        latitude: 19.076,
        longitude: 72.8777,
        severity: "medium",
        imageUrl: null,
        status: "active",
        waterPresent: true,
        verificationStatus: "VERIFIED",
        demoMode: false,
        createdAt: ts,
        updatedAt: ts,
      };
    };

    mockReports.push(
      makeReport("rep-2h", 2),
      makeReport("rep-23h", 23),
      makeReport("rep-25h", 25)
    );

    const req = new NextRequest("http://localhost:3000/api/reports");
    const res = await getReports(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    const ids = json.reports.map((r: { id: string }) => r.id);
    expect(ids).toEqual(["rep-2h", "rep-23h"]);
    expect(json.total).toBe(2);
  });

  it("returns 404 from GET /api/reports/[id] for a 30h-old report", async () => {
    const ts = new Date(Date.now() - 30 * 60 * 60 * 1000);
    mockReports.push({
      id: "rep-30h",
      type: "waterlogging",
      description: "Old report",
      latitude: 19.076,
      longitude: 72.8777,
      severity: "low",
      imageUrl: null,
      status: "active",
      waterPresent: true,
      verificationStatus: "VERIFIED",
      demoMode: false,
      createdAt: ts,
      updatedAt: ts,
    });

    const req = new NextRequest("http://localhost:3000/api/reports/rep-30h");
    const res = await getReportById(req, {
      params: Promise.resolve({ id: "rep-30h" }),
    });
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toBe("Report not found.");
  });

  it("enforces admin auth and supports approve/reject workflow with public hiding of rejected", async () => {
    process.env.ADMIN_SESSION_SECRET = "test-secret-key-for-vitest";

    // Create a new report (must be PENDING)
    const createReq = new NextRequest("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.9" },
      body: JSON.stringify({
        type: "waterlogging",
        description: "Pending report for moderation",
        latitude: 19.05,
        longitude: 72.85,
        severity: "high",
      }),
    });
    const createRes = await createReport(createReq);
    expect(createRes.status).toBe(201);
    const { report: created } = await createRes.json();
    expect(created.verificationStatus).toBe("PENDING");

    // Unauthenticated admin call -> 401
    const unauthReq = new NextRequest("http://localhost:3000/api/admin/reports?status=PENDING");
    const unauthRes = await adminGetReports(unauthReq);
    expect(unauthRes.status).toBe(401);

    // Authenticated admin list -> sees PENDING report
    const token = await createAdminSessionToken();
    expect(token).toBeTruthy();
    const authHeaders = { cookie: `${ADMIN_COOKIE_NAME}=${token}` };

    const listReq = new NextRequest("http://localhost:3000/api/admin/reports?status=PENDING", {
      headers: authHeaders,
    });
    const listRes = await adminGetReports(listReq);
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.reports).toHaveLength(1);

    // Approve -> becomes VERIFIED
    const approveReq = new NextRequest(
      `http://localhost:3000/api/admin/reports/${created.id}/approve`,
      { method: "PATCH", headers: authHeaders }
    );
    const approveRes = await adminApproveReport(approveReq, {
      params: Promise.resolve({ id: created.id }),
    });
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json();
    expect(approveJson.report.verificationStatus).toBe("VERIFIED");
    expect(approveJson.report.verifiedBy).toBe("admin");

    // Reject with short reason -> 400
    const badRejectReq = new NextRequest(
      `http://localhost:3000/api/admin/reports/${created.id}/reject`,
      {
        method: "PATCH",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ reason: "no" }),
      }
    );
    const badRejectRes = await adminRejectReport(badRejectReq, {
      params: Promise.resolve({ id: created.id }),
    });
    expect(badRejectRes.status).toBe(400);

    // Reject with valid reason -> REJECTED and hidden from public API
    const rejectReq = new NextRequest(
      `http://localhost:3000/api/admin/reports/${created.id}/reject`,
      {
        method: "PATCH",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ reason: "Spam submission" }),
      }
    );
    const rejectRes = await adminRejectReport(rejectReq, {
      params: Promise.resolve({ id: created.id }),
    });
    expect(rejectRes.status).toBe(200);
    const rejectJson = await rejectRes.json();
    expect(rejectJson.report.verificationStatus).toBe("REJECTED");

    const pubListRes = await getReports(new NextRequest("http://localhost:3000/api/reports"));
    const pubListJson = await pubListRes.json();
    expect(pubListJson.reports).toHaveLength(0);

    const pubByIdRes = await getReportById(
      new NextRequest(`http://localhost:3000/api/reports/${created.id}`),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(pubByIdRes.status).toBe(404);
  });
});
