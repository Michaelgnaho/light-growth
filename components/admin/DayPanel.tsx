"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { statusLabel } from "@/lib/scoring";
import type { ReportStatus } from "@/lib/types";
import { NoticeBanner, useRun } from "./useRun";

export interface DayTask {
  id: string;
  title: string;
  is_oral: boolean;
  status: ReportStatus | null;
  source: string | null;
}

const SOURCE_LABEL: Record<string, string> = {
  member: "reported by member",
  voice_note: "voice note",
  auto_deadline: "closed automatically",
  mentor_override: "changed by staff",
};

function TaskRow({ userId, task }: { userId: string; task: DayTask }) {
  const { run, busy, notice } = useRun();
  const [status, setStatus] = useState<ReportStatus>(task.status ?? "done");
  const [reason, setReason] = useState("");

  return (
    <tr>
      <td>
        <strong>{task.title}</strong>
        <div className="muted">{task.status ? `${statusLabel[task.status]} · ${SOURCE_LABEL[task.source ?? ""] ?? task.source}` : "Not reported"}</div>
      </td>
      <td>
        <div className="row wrap">
          <select value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)} aria-label={`New status for ${task.title}`} style={{ width: "auto" }}>
            {(["done", "partial", "not_done"] as ReportStatus[]).map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
          </select>
          <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" aria-label={`Reason for changing ${task.title}`} style={{ flex: 1, minWidth: 160 }} />
          <button
            className="btn small"
            disabled={busy || reason.trim().length < 3 || status === task.status}
            onClick={async () => {
              const ok = await run(() => createClient().rpc("override_report", { p_user: userId, p_daily_task_id: task.id, p_status: status, p_reason: reason.trim() }), "Report changed. The member has been told why.");
              if (ok) setReason("");
            }}
          >
            Change
          </button>
        </div>
        <NoticeBanner notice={notice} />
      </td>
    </tr>
  );
}

export default function DayPanel({ userId, dayDate, tasks }: { userId: string; dayDate: string; tasks: DayTask[] }) {
  const ext = useRun();
  const [note, setNote] = useState("");
  return (
    <div className="stack">
      {tasks.length === 0 ? (
        <div className="card muted">No tasks were assigned on this day.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Task</th><th>Change the report</th></tr></thead>
            <tbody>{tasks.map((t) => <TaskRow key={`${t.id}-${t.status}`} userId={userId} task={t} />)}</tbody>
          </table>
        </div>
      )}

      <div className="card stack">
        <h3>Give this member 24 more hours for this day</h3>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note for the extension" />
        <div className="row">
          <button
            className="btn"
            disabled={ext.busy}
            onClick={() =>
              ext.run(
                () => createClient().rpc("grant_extension", { p_scope: "member", p_day: dayDate, p_user: userId, p_note: note.trim() || null }),
                (left) => `Extra time given. ${left ?? 0} left for this date.`,
              )
            }
          >
            Give extra time
          </button>
        </div>
        <NoticeBanner notice={ext.notice} />
      </div>
    </div>
  );
}
