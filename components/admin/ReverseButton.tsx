"use client";
import { createClient } from "@/lib/supabase/client";
import { NoticeBanner, useRun } from "./useRun";

export default function ReverseButton({ overrideId }: { overrideId: string }) {
  const { run, busy, notice } = useRun();
  return (
    <div>
      <button
        className="btn small"
        disabled={busy}
        onClick={() => {
          if (window.confirm("Undo this change and put the report back as it was?")) run(() => createClient().rpc("reverse_override", { p_override_id: overrideId }), "Change undone.");
        }}
      >
        Undo
      </button>
      <NoticeBanner notice={notice} />
    </div>
  );
}
