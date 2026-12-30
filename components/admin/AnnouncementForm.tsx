"use client";
import { useEffect, useState } from "react";
import { NoticeBanner, useRun } from "@/components/admin/useRun";
import { createClient } from "@/lib/supabase/client";

const AUDIENCES = [
  { key: "members", label: "All members" },
  { key: "mentors", label: "Mentors only" },
  { key: "levels", label: "Members on chosen levels" },
] as const;
type Audience = (typeof AUDIENCES)[number]["key"];
const LEVELS = [1, 2, 3, 4];

export default function AnnouncementForm() {
  const { run, busy, notice, setNotice } = useRun();
  const [audience, setAudience] = useState<Audience>("members");
  const [levels, setLevels] = useState<number[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let live = true;
    setCount(null);
    setConfirming(false);
    createClient()
      .rpc("announcement_count", { p_audience: audience, p_levels: levels })
      .then(({ data }) => {
        if (live && typeof data === "number") setCount(data);
      });
    return () => {
      live = false;
    };
  }, [audience, levels]);

  const needsLevel = audience === "levels" && levels.length === 0;
  const ready = !!subject.trim() && !!body.trim() && !needsLevel && !!count;
  const people = `${count} ${count === 1 ? "person" : "people"}`;

  async function send() {
    const res = await run(
      () => createClient().rpc("send_announcement", { p_subject: subject, p_body: body, p_audience: audience, p_levels: levels }),
      (n) => `Queued for ${n} ${n === 1 ? "person" : "people"}. Emails go out over the next few minutes.`,
    );
    setConfirming(false);
    if (res) {
      setSubject("");
      setBody("");
    }
  }

  return (
    <div className="card stack">
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend><strong>Send to</strong></legend>
        {AUDIENCES.map((a) => (
          <label key={a.key} className="check">
            <input type="radio" name="audience" checked={audience === a.key} onChange={() => { setAudience(a.key); setNotice(null); }} />
            <span>{a.label}</span>
          </label>
        ))}
      </fieldset>

      {audience === "levels" && (
        <div className="row" style={{ flexWrap: "wrap", gap: "1rem" }} role="group" aria-label="Levels">
          {LEVELS.map((l) => (
            <label key={l} className="check">
              <input
                type="checkbox"
                checked={levels.includes(l)}
                onChange={(e) => setLevels((cur) => (e.target.checked ? [...cur, l].sort() : cur.filter((x) => x !== l)))}
              />
              <span>Level {l}</span>
            </label>
          ))}
        </div>
      )}

      <p className="muted" role="status" style={{ margin: 0 }}>
        {needsLevel ? "Choose at least one level." : count === null ? "Counting recipients…" : `${people} will get this email.`}
      </p>

      <label className="field">
        <span>Subject</span>
        <input value={subject} maxLength={150} onChange={(e) => { setSubject(e.target.value); setConfirming(false); }} />
      </label>
      <label className="field">
        <span>Message (each email starts with “Hi” and the person’s first name)</span>
        <textarea className="report-box" value={body} maxLength={10000} onChange={(e) => { setBody(e.target.value); setConfirming(false); }} />
      </label>

      {confirming ? (
        <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
          <button className="btn btn-primary" disabled={busy || !ready} onClick={send}>
            {busy ? "Sending…" : `Yes, send to ${people}`}
          </button>
          <button className="btn" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : (
        <div>
          <button className="btn btn-primary" disabled={!ready} onClick={() => setConfirming(true)}>Send email</button>
        </div>
      )}
      <NoticeBanner notice={notice} />
    </div>
  );
}
