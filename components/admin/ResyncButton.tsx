"use client";
import { createClient } from "@/lib/supabase/client";
import { NoticeBanner, useRun } from "./useRun";

export default function ResyncButton() {
  const { run, busy, notice } = useRun();
  return (
    <div className="stack">
      <button
        className="btn"
        disabled={busy}
        onClick={() => run(() => createClient().rpc("admin_resync_day"), "Today's task list is up to date.")}
      >
        {busy ? "Updating…" : "Refresh today's task list"}
      </button>
      <p className="help">Use this after editing tasks if you want the change to show today without waiting for the next 5-minute check.</p>
      <NoticeBanner notice={notice} />
    </div>
  );
}
