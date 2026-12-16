"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Droplets,
  Loader2,
  LogOut,
  MapPin,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { RISK_COLORS, type RiskLevel } from "@/lib/risk";

type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

interface AdminReport {
  id: string;
  type: string;
  description: string;
  latitude: number;
  longitude: number;
  severity: RiskLevel;
  imageUrl: string | null;
  photoUrl?: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  demoMode: boolean;
  createdAt: string;
}

const TABS: Array<{ id: VerificationStatus; label: string }> = [
  { id: "PENDING", label: "Pending" },
  { id: "VERIFIED", label: "Verified" },
  { id: "REJECTED", label: "Rejected" },
];

export default function AdminReportsClient() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<VerificationStatus>("PENDING");
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<AdminReport | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const fetchReports = useCallback(
    async (status: VerificationStatus) => {
      try {
        const res = await fetch(`/api/admin/reports?status=${status}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          reports?: AdminReport[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Failed to load (${res.status})`);
        }
        setReports(data.reports ?? []);
        setError(null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load reports."
        );
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/admin/reports?status=${activeTab}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          reports?: AdminReport[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Failed to load (${res.status})`);
        }
        if (active) {
          setReports(data.reports ?? []);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load reports."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeTab, router]);

  const handleApprove = async (report: AdminReport) => {
    setBusyId(report.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${report.id}/approve`, {
        method: "PATCH",
      });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Approve failed (${res.status})`);
      }
      setReports((prev) => prev.filter((r) => r.id !== report.id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve report."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      setRejectError("Please enter a reason (at least 3 characters).");
      return;
    }

    setBusyId(rejectTarget.id);
    setRejectError(null);
    try {
      const res = await fetch(
        `/api/admin/reports/${rejectTarget.id}/reject`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: trimmed }),
        }
      );
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Reject failed (${res.status})`);
      }
      setReports((prev) => prev.filter((r) => r.id !== rejectTarget.id));
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      setRejectError(
        err instanceof Error ? err.message : "Failed to reject report."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#071022] text-slate-100">
      <header className="sticky top-0 z-20 bg-[#071022]/95 backdrop-blur border-b border-cyan-500/20 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Droplets className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              FloodLoop Admin Moderation
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              Review community flood reports (24h active window)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/"
            className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
          >
            Public Map
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 space-y-4">
        {/* Filter Tabs & Refresh */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== activeTab) {
                    setLoading(true);
                    setError(null);
                    setActiveTab(tab.id);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-cyan-500 text-slate-950"
                    : "text-slate-300 hover:text-white hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError(null);
              void fetchReports(activeTab);
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-cyan-300 hover:border-cyan-500/40 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-950/40 border border-red-500/30 px-4 py-3 text-xs text-red-300"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            Loading {activeTab.toLowerCase()} reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-8 text-center text-sm text-slate-400">
            No {activeTab.toLowerCase()} reports in the last 24 hours.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reports.map((rep) => {
              const imgSrc = rep.photoUrl || rep.imageUrl;
              const isBusy = busyId === rep.id;
              return (
                <article
                  key={rep.id}
                  className="rounded-2xl bg-slate-900/85 border border-slate-800 overflow-hidden flex flex-col"
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt="Flood report evidence"
                      className="w-full h-44 object-cover border-b border-slate-800 bg-slate-950"
                    />
                  ) : (
                    <div className="w-full h-32 bg-slate-800/60 border-b border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Camera className="w-4 h-4" />
                      No photo attached
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase text-slate-950"
                            style={{
                              backgroundColor:
                                RISK_COLORS[rep.severity] ?? "#f59e0b",
                            }}
                          >
                            {rep.severity}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize">
                            {rep.type.replace("_", " ")}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            rep.verificationStatus === "VERIFIED"
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                              : rep.verificationStatus === "REJECTED"
                                ? "bg-red-500/15 text-red-300 border-red-500/30"
                                : "bg-slate-700/60 text-slate-300 border-slate-600"
                          }`}
                        >
                          {rep.verificationStatus}
                        </span>
                      </div>

                      <p className="text-sm text-slate-100 leading-snug">
                        {rep.description}
                      </p>

                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>
                          {rep.latitude.toFixed(4)}, {rep.longitude.toFixed(4)}
                        </span>
                        <span>·</span>
                        <span>
                          {new Date(rep.createdAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      {rep.verificationStatus === "REJECTED" &&
                        rep.rejectionReason && (
                          <div className="rounded-xl bg-red-950/35 border border-red-500/25 px-3 py-2 text-xs text-red-200">
                            <span className="font-semibold">Reason:</span>{" "}
                            {rep.rejectionReason}
                          </div>
                        )}
                    </div>

                    {rep.verificationStatus === "PENDING" && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(rep)}
                          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectTarget(rep);
                            setRejectReason("");
                            setRejectError(null);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 disabled:opacity-50 text-red-200 font-semibold text-xs transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h2
                id="reject-modal-title"
                className="text-sm font-bold text-white"
              >
                Reject Flood Report
              </h2>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                {rejectTarget.description}
              </p>
            </div>

            <div>
              <label
                htmlFor="reject-reason-input"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Rejection Reason (required, min 3 characters)
              </label>
              <textarea
                id="reject-reason-input"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Duplicate report, spam, or no flooding visible"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 focus:border-red-400 focus:outline-none px-3 py-2 text-xs text-white placeholder:text-slate-500 resize-none"
              />
            </div>

            {rejectError && (
              <p className="text-xs text-red-300 bg-red-950/40 border border-red-500/30 rounded-xl px-3 py-2">
                {rejectError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason("");
                  setRejectError(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 hover:bg-red-400 disabled:opacity-50 text-slate-950 font-bold text-xs"
              >
                {busyId === rejectTarget.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Rejecting...
                  </>
                ) : (
                  "Confirm Reject"
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
