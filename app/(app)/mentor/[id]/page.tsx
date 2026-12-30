import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MenteeContact, { type Contact } from "@/components/mentor/MenteeContact";
import MenteeDay, { type MenteeTask } from "@/components/mentor/MenteeDay";
import MenteeExtension from "@/components/mentor/MenteeExtension";
import { fmtDate, fmtDateTime, todayIn } from "@/lib/admin";
import { bandFor, statusLabel } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";
import type { ReportStatus } from "@/lib/types";

export const metadata = { title: "Mentee" };

interface Day { day_date: string; level: number; deadline_at: string; closed_at: string | null; score: number | null; extension_hours: number }
interface Written { day_date: string; body: string; updated_at: string }
interface Override { id: string; day_date: string; from_status: ReportStatus | null; to_status: ReportStatus; reason: string; created_at: string; reversed_at: string | null }

export default async function MenteePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/mentor/${id}`);

  // RLS only returns this person if they are the caller's mentee (or the caller is an admin).
  const { data: person } = await supabase
    .from("profiles")
    .select("id, full_name, level, status, roles, phone, email, country, time_zone")
    .eq("id", id)
    .maybeSingle<{ id: string; full_name: string; level: number; status: string; roles: string[] } & Contact>();
  if (!person || person.id === user.id) notFound();

  const [{ data: settings }, { data: days }, { data: written }, { data: overrides }] = await Promise.all([
    supabase.from("settings").select("community_tz").single<{ community_tz: string }>(),
    supabase.from("member_days").select("day_date, level, deadline_at, closed_at, score, extension_hours").eq("user_id", id).order("day_date", { ascending: false }).limit(14),
    supabase.from("written_reports").select("day_date, body, updated_at").eq("user_id", id).order("day_date", { ascending: false }).limit(30),
    supabase.from("overrides").select("id, day_date, from_status, to_status, reason, created_at, reversed_at").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");
  const dayList = (days ?? []) as Day[];
  const reports = (written ?? []) as Written[];
  const selected = dayList.find((d) => d.day_date === sp.day) ?? dayList[0];
  const selectedReport = selected ? reports.find((r) => r.day_date === selected.day_date) : undefined;

  let tasks: MenteeTask[] = [];
  let live: number | null = null;
  if (selected) {
    const [{ data: dt }, { data: rep }, { data: score }] = await Promise.all([
      supabase.from("daily_tasks").select("id, title, is_oral, sort_order").eq("day_date", selected.day_date).eq("level", selected.level).order("sort_order"),
      supabase.from("task_reports").select("daily_task_id, status, source").eq("user_id", id).eq("day_date", selected.day_date),
      supabase.rpc("live_day_score", { p_user: id, p_day: selected.day_date }),
    ]);
    const byTask = new Map((rep ?? []).map((r: { daily_task_id: string; status: ReportStatus; source: string }) => [r.daily_task_id, r]));
    tasks = ((dt ?? []) as { id: string; title: string; is_oral: boolean }[]).map((t) => ({
      id: t.id,
      title: t.title,
      is_oral: t.is_oral,
      status: byTask.get(t.id)?.status ?? null,
      source: byTask.get(t.id)?.source ?? null,
    }));
    live = (score as number | null) ?? null;
  }
  const shown = selected ? selected.score ?? live : null;
  const earlier = reports.filter((r) => r.day_date !== selected?.day_date);

  return (
    <div className="stack">
      <p>
        <Link href="/mentor">← All mentees</Link>
      </p>
      <div>
        <h1>{person.full_name}</h1>
        <p className="muted">Level {person.level}</p>
      </div>

      <section className="card">
        <MenteeContact name={person.full_name} contact={person} />
      </section>

      {dayList.length === 0 ? (
        <div className="card muted">This mentee has not had any task days yet.</div>
      ) : (
        <>
          <nav className="chips" aria-label="Choose a day">
            {dayList.map((d) => (
              <Link key={d.day_date} className="pill" aria-current={d.day_date === selected?.day_date} href={`/mentor/${id}?day=${d.day_date}`}>
                {fmtDate(d.day_date)}
                {reports.some((r) => r.day_date === d.day_date) ? " ✎" : ""}
              </Link>
            ))}
          </nav>
          <p className="muted" style={{ margin: 0 }}>✎ means the mentee wrote a report that day.</p>

          {selected && (
            <>
              <div className="card row between">
                <div>
                  <strong>{fmtDate(selected.day_date)}</strong>
                  <div className="muted">
                    {selected.closed_at ? "Closed" : `Open until ${fmtDateTime(selected.deadline_at)}`}
                    {selected.extension_hours > 0 ? ` · ${selected.extension_hours}h extra` : ""}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="score" style={{ fontSize: "2rem" }}>{shown == null ? "–" : `${Math.round(shown)}%`}</div>
                  <div className="muted">band {bandFor(shown)}</div>
                </div>
              </div>

              <section className="card stack" aria-labelledby="wr-title">
                <div className="row between">
                  <h2 id="wr-title">Written report</h2>
                  {selectedReport && <span className="muted">Updated {fmtDateTime(selectedReport.updated_at)}</span>}
                </div>
                {selectedReport ? <p className="report-text">{selectedReport.body}</p> : <p className="muted">No written report for this day.</p>}
              </section>

              <h2>Task reports</h2>
              <MenteeDay userId={id} tasks={tasks} />
            </>
          )}
        </>
      )}

      <MenteeExtension today={selected?.day_date ?? today} userId={id} name={person.full_name} />

      {earlier.length > 0 && (
        <section className="stack" aria-labelledby="earlier-title">
          <h2 id="earlier-title">Earlier written reports</h2>
          {earlier.map((r) => (
            <details key={r.day_date} className="card report">
              <summary>
                <div className="row between">
                  <strong>{fmtDate(r.day_date)}</strong>
                  <span className="muted">Read</span>
                </div>
                <p className="snippet">{r.body.length > 140 ? `${r.body.slice(0, 140).trim()}…` : r.body}</p>
              </summary>
              <p className="report-text" style={{ marginTop: ".6rem" }}>{r.body}</p>
            </details>
          ))}
        </section>
      )}

      {((overrides ?? []) as Override[]).length > 0 && (
        <section className="stack" aria-labelledby="ov-title">
          <h2 id="ov-title">Changes made to reports</h2>
          {((overrides ?? []) as Override[]).map((o) => (
            <div key={o.id} className="card" style={o.reversed_at ? { opacity: 0.6 } : undefined}>
              <strong>{fmtDate(o.day_date)}</strong>: {o.from_status ? statusLabel[o.from_status] : "Not reported"} to {statusLabel[o.to_status]}
              {o.reversed_at ? " (undone by an admin)" : ""}
              <div className="muted">Reason: {o.reason}</div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
