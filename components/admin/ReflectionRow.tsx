"use client";
import { createClient } from "@/lib/supabase/client";
import { NoticeBanner, useRun } from "./useRun";

export default function ReflectionRow({ id, hidden }: { id: string; hidden: boolean }) {
  const { run, busy, notice } = useRun();
  return (
    <div className="stack">
      <button className={`btn small${hidden ? "" : " danger"}`} disabled={busy} onClick={() => run(async () => createClient().rpc("admin_set_reflection_hidden", { p_id: id, p_hidden: !hidden }), hidden ? "Shown again." : "Hidden from the public page.")}>
        {hidden ? "Show again" : "Hide"}
      </button>
      <NoticeBanner notice={notice} />
    </div>
  );
}
