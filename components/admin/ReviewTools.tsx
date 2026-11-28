"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NoticeBanner, useRun } from "./useRun";

export function PrepareReview({ today }: { today: string }) {
  const router = useRouter();
  const { run, busy, notice } = useRun();
  const [date, setDate] = useState(today);
  return (
    <section className="card stack">
      <h2>Prepare a review now</h2>
      <p className="muted">Reviews are prepared automatically on the review day set in Settings. Use this to prepare one early or to run one that was missed. It looks at the three months before the date you choose.</p>
      <div className="row wrap">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Review date" style={{ maxWidth: 220 }} />
        <button
          className="btn btn-primary"
          disabled={busy || !date}
          onClick={async () => {
            const res = await run(() => createClient().rpc("admin_prepare_level_review", { p_date: date }), "Review prepared.");
            if (res && typeof res.data === "string") router.push(`/admin/reviews/${res.data}`);
          }}
        >
          Prepare review
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export function ResetLevels() {
  const { run, busy, notice } = useRun();
  const [text, setText] = useState("");
  const [to, setTo] = useState(1);
  return (
    <section className="card stack">
      <h2>Reset everyone&apos;s level</h2>
      <p className="muted">For a new year or season. This moves every member to the level you choose and records it in their level history. It is the only way levels go down.</p>
      <div className="grid-form">
        <label className="field">
          <span>Move everyone to</span>
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {[1, 2, 3, 4].map((l) => <option key={l} value={l}>Level {l}</option>)}
          </select>
        </label>
        <label className="field"><span>Type RESET to confirm</span><input type="text" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" /></label>
      </div>
      <div className="row">
        <button
          className="btn danger-solid"
          disabled={busy || text !== "RESET"}
          onClick={async () => {
            const res = await run(() => createClient().rpc("reset_levels", { p_user: null, p_to: to }), (n) => `${n ?? 0} member${n === 1 ? "" : "s"} moved to level ${to}.`);
            if (res) setText("");
          }}
        >
          Reset all levels
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export interface ReviewItem {
  id: string;
  user_id: string;
  name: string;
  from_level: number;
  to_level: number;
  growing_months: number;
  month_averages: Record<string, number>;
  decision: "pending" | "approved" | "rejected";
}

export function ReviewItems({ reviewId, items }: { reviewId: string; items: ReviewItem[] }) {
  const { run, busy, notice } = useRun();
  const pending = items.filter((i) => i.decision === "pending");
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  function decide(approve: boolean, ids: string[] | null) {
    const count = ids ? ids.length : pending.length;
    const verb = approve ? "Promote" : "Decline";
    if (!window.confirm(`${verb} ${count} member${count === 1 ? "" : "s"}?`)) return;
    run(
      () => createClient().rpc("decide_review_items", { p_review: reviewId, p_approve: approve, p_items: ids }),
      (n) => `${n ?? 0} member${n === 1 ? "" : "s"} ${approve ? "promoted" : "declined"}.`,
    ).then((res) => res && setPicked([]));
  }

  return (
    <div className="stack">
      {pending.length > 0 && (
        <div className="card stack">
          <div className="row wrap">
            <button className="btn btn-primary" disabled={busy || picked.length === 0} onClick={() => decide(true, picked)}>Promote selected ({picked.length})</button>
            <button className="btn" disabled={busy || picked.length === 0} onClick={() => decide(false, picked)}>Decline selected</button>
            <span className="admin-spacer" />
            <button className="btn" disabled={busy} onClick={() => decide(true, null)}>Promote all {pending.length}</button>
            <button className="btn danger" disabled={busy} onClick={() => decide(false, null)}>Decline all</button>
          </div>
          <NoticeBanner notice={notice} />
        </div>
      )}
      {pending.length === 0 && <NoticeBanner notice={notice} />}
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th /><th>Member</th><th>Moves</th><th>Growing months</th><th>Monthly averages</th><th>Decision</th></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={6} className="empty">No one qualified for a promotion in this review.</td></tr>}
            {items.map((i) => (
              <tr key={i.id}>
                <td>
                  {i.decision === "pending" && <input type="checkbox" checked={picked.includes(i.id)} onChange={() => toggle(i.id)} aria-label={`Select ${i.name}`} />}
                </td>
                <td>{i.name}</td>
                <td>Level {i.from_level} to {i.to_level}</td>
                <td>{i.growing_months} of 3</td>
                <td>{Object.entries(i.month_averages).sort().map(([m, v]) => <div key={m}>{m}: {Math.round(Number(v))}%</div>)}</td>
                <td><span className={`badge ${i.decision === "approved" ? "active" : i.decision === "rejected" ? "rejected" : "pending"}`}>{i.decision === "approved" ? "promoted" : i.decision === "rejected" ? "declined" : "waiting"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
