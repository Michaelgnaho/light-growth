"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Spec section 6: a mentor can also see other members' scores, and can turn that off at any time. */
export default function SeesAllToggle({ userId, initial }: { userId: string; initial: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function change(next: boolean) {
    setBusy(true);
    setErr(null);
    const { error } = await createClient().from("profiles").update({ mentor_sees_all: next }).eq("id", userId);
    setBusy(false);
    if (error) return setErr(error.message);
    setOn(next);
    router.refresh();
  }

  return (
    <div className="stack">
      <label className="check">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => change(e.target.checked)} />
        <span>
          <strong>Also show other members’ scores</strong>
          <br />
          <span className="muted">Scores and grades only. You can still only read the reports and change the tasks of your own mentees. Turn this off any time.</span>
        </span>
      </label>
      {err && <div className="banner error" role="alert">{err}</div>}
    </div>
  );
}
