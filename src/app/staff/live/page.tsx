import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentStaff } from "@/lib/auth";
import { StaffShell } from "../shell";
import { LiveOps } from "./live-ops";

export const metadata: Metadata = { title: "Live ops · Colony Line" };

export default function LivePage() {
  return (
    <Suspense fallback={<p className="p-8 text-slate-500">Loading…</p>}>
      <Live />
    </Suspense>
  );
}

async function Live() {
  const user = await currentStaff();
  if (!user) redirect("/login");
  return (
    <StaffShell user={user} active="live">
      <LiveOps />
    </StaffShell>
  );
}
