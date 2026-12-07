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
        onClick={() =>
          run(
            () => createClient().rpc("admin_resync_day"),
            "Done. Today's tasks are up to date and open for everyone whose morning has started.",
          )
        }
      >
        {busy ? "Updating…" : "Refresh today's task list"}
      </button>
      <p className="help">
        Use this after editing tasks if you want the change to show today
        without waiting for the next 5-minute check. It also opens today for any
        level that had no tasks earlier.
      </p>
      <NoticeBanner notice={notice} />
    </div>
  );
}
