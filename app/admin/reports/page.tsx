import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAdminServerAuthenticated } from "@/lib/admin-auth";
import AdminReportsClient from "@/components/AdminReportsClient";

async function AdminReportsGate() {
  const authed = await isAdminServerAuthenticated();
  if (!authed) {
    redirect("/admin/login");
  }

  return <AdminReportsClient />;
}

export default function AdminReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#071022] text-slate-300 flex items-center justify-center p-4 text-sm">
          Loading admin dashboard...
        </div>
      }
    >
      <AdminReportsGate />
    </Suspense>
  );
}
