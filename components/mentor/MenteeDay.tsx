"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { statusLabel } from "@/lib/scoring";
import type { ReportStatus } from "@/lib/types";

export interface MenteeTask {
  id: string;
  title: string;
  is_oral: boolean;
  status: ReportStatus | null;
  source: string | null;
}

const SOURCE: Record<string, string> = {
  member: "reported by the member",
  voice_note: "voice note",
  auto_deadline: "closed automatically",
  mentor_override: "changed by a mentor",
};

function TaskCard({ userId, task }: { userId: string; task: MenteeTask }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ReportStatus>(task.status ?? "done");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function change() {
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().rpc("override_report", {
      p_user: userId,
      p_daily_task_id: task.id,
      p_status: status,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: "Report changed. The member can see your reason." });
    setReason("");
    setOpen(false);
    router.refresh();
  }

  return (
    <div className="card stack">
      <div className="row between" style={{ alignItems: "flex-start" }}>
        <div>
          <strong>{task.title}</strong>
          <div className="muted">
            {task.is_oral ? "Oral task · " : ""}
            {task.status ? SOURCE[task.source ?? ""] ?? task.source : "Not reported"}
          </div>
        </div>
        <span className={`badge ${task.status ?? ""}`}>{task.status ? statusLabel[task.status] : "Not reported"}</span>
      </div>
      {!open ? (
        <button className="btn small" onClick={() => setOpen(true)}>
          Change this report
        </button>
      ) : (
        <div className="stack">
          <label className="field">
            <span>New status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
              {(["done", "partial", "not_done"] as ReportStatus[]).map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Reason (required, the member will see it)</span>
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="row">
            <button className="btn btn-primary" disabled={busy || reason.trim().length < 3 || status === task.status} onClick={change}>
              {busy ? "Saving…" : "Save change"}
            </button>
            <button className="btn" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {msg && <div className={`banner${msg.ok ? "" : " error"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
    </div>
  );
}

export default function MenteeDay({ userId, tasks }: { userId: string; tasks: MenteeTask[] }) {
  if (tasks.length === 0) return <div className="card muted">No tasks were assigned on this day.</div>;
  return (
    <div className="stack">
      {tasks.map((t) => (
        <TaskCard key={`${t.id}-${t.status}`} userId={userId} task={t} />
      ))}
    </div>
  );
}
