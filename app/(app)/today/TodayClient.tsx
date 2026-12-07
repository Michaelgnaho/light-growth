"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import VoiceRecorder from "@/components/VoiceRecorder";
import WrittenReport from "@/components/WrittenReport";
import { createClient } from "@/lib/supabase/client";
import { linkKind, safeUrl } from "@/lib/task-links";
import {
  bandFor,
  formatHours,
  gradeClass,
  gradeFor,
  statusLabel,
} from "@/lib/scoring";
import type {
  DailyTask,
  MemberDay,
  OverrideInfo,
  ReportStatus,
  TaskReport,
} from "@/lib/types";

interface Props {
  userId: string;
  timeZone: string;
  day: MemberDay;
  tasks: DailyTask[];
  reports: TaskReport[];
  overrides: OverrideInfo[];
  score: number | null;
  weekAvg: number | null;
  history: { day_date: string; score: number | null }[];
  maxSeconds: number;
  maxBytes: number;
  voiceEnabled: boolean;
  writtenReport: string | null;
}

const STATUSES: ReportStatus[] = ["done", "partial", "not_done"];

/** A Bible reading, a YouTube video or any page the admin attached to the task. */
function TaskLink({
  url,
  label,
}: {
  url: string | null;
  label: string | null;
}) {
  const href = safeUrl(url);
  if (!href) return null;
  const kind = linkKind(href);
  const text =
    label?.trim() ||
    (kind === "video"
      ? "Watch the video"
      : kind === "bible"
        ? "Read the passage"
        : "Open the link");
  return (
    <p style={{ marginTop: ".5rem" }}>
      <a
        className="btn small"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={{ textDecoration: "none" }}
      >
        {kind === "video" ? "▶ " : kind === "bible" ? "📖 " : "↗ "}
        {text}
      </a>
    </p>
  );
}
const THREE_HOURS = 3 * 3600 * 1000;

export default function TodayClient({
  timeZone,
  userId,
  day,
  tasks,
  reports,
  overrides,
  score,
  weekAvg,
  history,
  maxSeconds,
  maxBytes,
  voiceEnabled,
  writtenReport,
}: Props) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<Record<string, ReportStatus>>({});
  const [error, setError] = useState<string | null>(null);

  const deadline = new Date(day.deadline_at).getTime();
  const msLeft = deadline - now;
  const expired = msLeft <= 0 || day.closed_at !== null;
  // The newest day this member has is over, and it is not today's date: nothing has been released for them today.
  let localToday = day.day_date;
  try {
    localToday = new Date(now).toLocaleDateString("en-CA", { timeZone });
  } catch {
    // keep the day's own date
  }
  const waitingForNewDay = expired && day.day_date < localToday;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  // The sweep closes the day within minutes of the deadline; refresh once so final statuses appear.
  useEffect(() => {
    if (msLeft <= 0 && !day.closed_at) {
      const t = setTimeout(() => router.refresh(), 20_000);
      return () => clearTimeout(t);
    }
  }, [msLeft, day.closed_at, router]);
  useEffect(() => setPending({}), [reports]);

  const reportOf = useCallback(
    (id: string) => reports.find((r) => r.daily_task_id === id),
    [reports],
  );
  const statusOf = (id: string): ReportStatus | null =>
    pending[id] ?? reportOf(id)?.status ?? (expired ? "not_done" : null);
  const remaining = tasks.filter(
    (t) => !pending[t.id] && !reportOf(t.id),
  ).length;

  async function report(taskId: string, status: ReportStatus) {
    setError(null);
    setPending((p) => ({ ...p, [taskId]: status }));
    const { error } = await createClient().rpc("submit_report", {
      p_daily_task_id: taskId,
      p_status: status,
    });
    if (error) {
      setPending((p) => {
        const { [taskId]: _drop, ...rest } = p;
        return rest;
      });
      return setError(error.message);
    }
    router.refresh();
  }

  const grade = gradeFor(weekAvg);

  return (
    <div className="stack">
      <div className="card row between">
        <div>
          <div className="score">
            {score == null ? "–" : `${Math.round(score)}%`}
          </div>
          <div className="muted">Today · band {bandFor(score)}%</div>
        </div>
        <div style={{ textAlign: "right" }}>
          {grade && <div className={gradeClass[grade]}>{grade}</div>}
          <div className="muted">
            Weekly average {weekAvg == null ? "–" : `${Math.round(weekAvg)}%`}
          </div>
        </div>
      </div>

      <div className="banner" role="status">
        {waitingForNewDay
          ? "Today's tasks have not been released for you yet. They appear here as soon as they are ready, so check again in a few minutes. The last day is closed."
          : expired
            ? "Reporting for today is closed."
            : `Time left to report: ${formatHours(msLeft)}`}
      </div>
      {!expired && remaining > 0 && msLeft <= THREE_HOURS && (
        <div className="banner error" role="alert">
          {remaining} task{remaining > 1 ? "s" : ""} still unreported. Report
          before time runs out, or they will count as Not done.
        </div>
      )}
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}

      {tasks.map((t) => {
        const r = reportOf(t.id);
        const st = statusOf(t.id);
        const ov = r ? overrides.find((o) => o.report_id === r.id) : undefined;
        const locked = expired || r?.source === "mentor_override";
        return (
          <section key={t.id} className="card">
            <div className="row between" style={{ alignItems: "flex-start" }}>
              <h3>{t.title}</h3>
              <span className={`badge ${st ?? ""}`}>
                {st ? statusLabel[st] : "Not reported"}
              </span>
            </div>
            <TaskLink url={t.link_url} label={t.link_label} />
            {ov && (
              <div className="banner" style={{ marginTop: ".5rem" }}>
                Changed by your mentor from{" "}
                {ov.from_status ? statusLabel[ov.from_status] : "Not reported"}{" "}
                to {statusLabel[ov.to_status]}.
                <div className="muted">Reason: {ov.reason}</div>
              </div>
            )}
            {t.is_oral && voiceEnabled ? (
              r ? (
                <p className="muted" style={{ marginTop: ".5rem" }}>
                  {r.source === "voice_note"
                    ? "Voice note submitted. It will be shared in Reflections."
                    : "Reported."}
                </p>
              ) : expired ? null : (
                <VoiceRecorder
                  taskId={t.id}
                  userId={userId}
                  maxSeconds={maxSeconds}
                  maxBytes={maxBytes}
                  disabled={false}
                  onSubmitted={() => router.refresh()}
                />
              )
            ) : t.is_oral ? (
              <p className="muted" style={{ marginTop: ".5rem" }}>
                {r
                  ? "Reported through your written report."
                  : expired
                    ? null
                    : "This oral task is reported by writing your report below. Submitting it counts as Done."}
              </p>
            ) : (
              <div
                className="seg"
                role="group"
                aria-label={`Report: ${t.title}`}
              >
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    className={`btn ${s}`}
                    aria-pressed={st === s}
                    disabled={locked}
                    onClick={() => report(t.id, s)}
                  >
                    {statusLabel[s]}
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}

      <WrittenReport
        dayDate={day.day_date}
        saved={writtenReport}
        locked={expired}
        completesOralTask={!voiceEnabled && tasks.some((t) => t.is_oral)}
      />

      <h2>Previous days</h2>
      <div className="card muted">
        {history.length === 0
          ? "No earlier days yet."
          : `Daily scores: ${history.map((h) => (h.score == null ? "–" : `${Math.round(h.score)}%`)).join(", ")}`}
      </div>
    </div>
  );
}
