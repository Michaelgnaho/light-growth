"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const MIN = 10;
const MAX = 5000;

interface Props {
  dayDate: string;
  saved: string | null;
  locked: boolean;
  /** True when the day has an oral task and voice notes are off: the report completes that task. */
  completesOralTask: boolean;
}

export default function WrittenReport({
  dayDate,
  saved,
  locked,
  completesOralTask,
}: Props) {
  const router = useRouter();
  const [text, setText] = useState(saved ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Pick up the saved text again after the page data refreshes.
  useEffect(() => setText(saved ?? ""), [saved]);

  const trimmed = text.trim();
  const changed = trimmed !== (saved ?? "").trim();
  const tooShort = trimmed.length < MIN;

  async function submit() {
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().rpc("submit_written_report", {
      p_day: dayDate,
      p_body: trimmed,
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({
      ok: true,
      text: completesOralTask
        ? "Report saved. Your oral task now counts as Done."
        : "Report saved. Your mentor can read it.",
    });
    router.refresh();
  }

  return (
    <section className="card stack" aria-labelledby="written-title">
      <div className="row between" style={{ alignItems: "flex-start" }}>
        <h2 id="written-title">Written report</h2>
        <span className={`badge ${saved ? "done" : ""}`}>
          {saved ? "Submitted" : completesOralTask ? "Required" : "Optional"}
        </span>
      </div>
      <p className="muted">
        {completesOralTask
          ? "Today’s oral task is reported in writing. Tell us how your day with God went: what you prayed, read, learned or did. Submitting it counts the oral task as Done."
          : "Tell us how your day with God went: what you prayed, read, learned or did. Your mentor and the admins can read it. Your buddy cannot."}
      </p>
      <label className="field">
        <span>How did today go?</span>
        <textarea
          className="report-box"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={locked || busy}
          maxLength={MAX}
          rows={6}
          placeholder="Write your report here…"
        />
      </label>
      <div className="row between">
        <span className="muted" aria-live="polite">
          {trimmed.length}/{MAX}
          {!locked && trimmed.length > 0 && tooShort
            ? ` · write at least ${MIN} characters`
            : ""}
        </span>
        <button
          className="btn btn-primary"
          onClick={submit}
          disabled={locked || busy || tooShort || !changed}
        >
          {busy ? "Saving…" : saved ? "Update report" : "Submit report"}
        </button>
      </div>
      {locked && (
        <p className="muted">
          Reporting for this day is closed, so the report can no longer be
          changed.
        </p>
      )}
      {msg && (
        <div
          className={`banner${msg.ok ? "" : " error"}`}
          role={msg.ok ? "status" : "alert"}
        >
          {msg.text}
        </div>
      )}
    </section>
  );
}
