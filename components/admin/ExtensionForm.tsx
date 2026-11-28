"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Person } from "@/lib/admin-types";
import { NoticeBanner, useRun } from "./useRun";

type Scope = "member" | "mentees" | "everyone";

export default function ExtensionForm({ members, today, left }: { members: Person[]; today: string; left: number }) {
  const { run, busy, notice } = useRun();
  const [scope, setScope] = useState<Scope>("everyone");
  const [day, setDay] = useState(today);
  const [user, setUser] = useState("");
  const [note, setNote] = useState("");

  const blocked = left <= 0 || (scope === "member" && !user);
  const who = scope === "everyone" ? "everyone who has tasks that day" : scope === "mentees" ? "your own mentees" : "one member";

  return (
    <section className="card stack">
      <h2>Give extra time</h2>
      <p className="muted">Adds 24 hours to the deadline for {who}. If the day already closed, it reopens and the automatic Not done marks are removed.</p>
      <div className="grid-form">
        <label className="field">
          <span>Who gets it</span>
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
            <option value="everyone">Everyone</option>
            <option value="member">One member</option>
            <option value="mentees">My mentees</option>
          </select>
        </label>
        <label className="field"><span>For the day</span><input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        {scope === "member" && (
          <label className="field">
            <span>Member</span>
            <select value={user} onChange={(e) => setUser(e.target.value)}>
              <option value="">Choose a member</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="field"><span>Note (optional)</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy || blocked}
          onClick={() => {
            if (scope === "everyone" && !window.confirm("Give everyone 24 more hours for this day?")) return;
            run(
              () => createClient().rpc("grant_extension", { p_scope: scope, p_day: day, p_user: scope === "member" ? user : null, p_note: note.trim() || null }),
              (n) => `Extra time given. ${n ?? 0} grant${n === 1 ? "" : "s"} left for this date.`,
            );
          }}
        >
          Give 24 more hours
        </button>
      </div>
      {left <= 0 && <p className="help">The limit for this date has been reached. You can raise it in Settings.</p>}
      <NoticeBanner notice={notice} />
    </section>
  );
}
