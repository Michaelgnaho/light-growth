"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Give 24 more hours to one mentee, or to all of this mentor's mentees (max 3 grants per date, counted together). */
export default function MenteeExtension({ today, userId, name }: { today: string; userId?: string; name?: string }) {
  const router = useRouter();
  const [day, setDay] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function grant() {
    const who = userId ? name ?? "this mentee" : "all of your mentees";
    if (!window.confirm(`Give ${who} 24 more hours for ${day}?`)) return;
    setBusy(true);
    setMsg(null);
    const { data, error } = await createClient().rpc("grant_extension", {
      p_scope: userId ? "member" : "mentees",
      p_day: day,
      p_user: userId ?? null,
      p_note: note.trim() || null,
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `Extra time given. ${data ?? 0} grant${data === 1 ? "" : "s"} left for this date.` });
    setNote("");
    router.refresh();
  }

  return (
    <section className="card stack">
      <h2>{userId ? "Give extra time" : "Extra time for all my mentees"}</h2>
      <p className="muted">
        Adds 24 hours to the deadline for {userId ? name ?? "this mentee" : "everyone you mentor"}. If the day already closed, it reopens. Only 3 extensions can be given for each date, by everyone together.
      </p>
      <label className="field">
        <span>For the day</span>
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="date-input" />
      </label>
      <label className="field">
        <span>Note (optional)</span>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button className="btn btn-primary" disabled={busy || !day} onClick={grant}>
        {busy ? "Working…" : "Give 24 more hours"}
      </button>
      {msg && <div className={`banner${msg.ok ? "" : " error"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
    </section>
  );
}
