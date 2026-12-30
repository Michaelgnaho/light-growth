import Link from "next/link";
import { redirect } from "next/navigation";
import MenteeContact, { type Contact } from "@/components/mentor/MenteeContact";
import MenteeExtension from "@/components/mentor/MenteeExtension";
import SeesAllToggle from "@/components/mentor/SeesAllToggle";
import { fmtDate, todayIn } from "@/lib/admin";
import { gradeClass, statusLabel, type Grade } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";
import type { ReportStatus } from "@/lib/types";

export const metadata = { title: "Mentor area" };

interface Row {
  member_id: string;
  member_name: string;
  member_level: number;
  is_mine: boolean;
  today_score: number | null;
  week_avg: number | null;
  week_grade: Grade | null;
  missed_streak: number;
}
interface Written { id: string; user_id: string; day_date: string; body: string; updated_at: string }
interface Alert { id: string; user_id: string; kind: "missed_day" | "red_alert"; day_date: string; streak: number; created_at: string }

interface Day { user_id: string; day_date: string; level: number; score: number | null }
interface Task { id: string; day_date: string; level: number; title: string }
interface TaskReport { user_id: string; daily_task_id: string; status: ReportStatus }

const pct = (n: number | null) => (n == null ? "–" : `${Math.round(n)}%`);

export default async function MentorPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/mentor");

  const { data: me } = await supabase
    .from("profiles")
    .select("roles, mentor_sees_all")
    .eq("id", user.id)
    .single<{ roles: string[]; mentor_sees_all: boolean }>();
  const isStaff = !!me && (me.roles.includes("mentor") || me.roles.includes("admin"));
  if (!isStaff) {
    return (
      <div className="stack">
        <h1>Mentor area</h1>
        <div className="card muted">This area is for mentors. If you should have access, ask an admin to give you the mentor role.</div>
      </div>
    );
  }

  const { data: settings } = await supabase.from("settings").select("community_tz").single<{ community_tz: string }>();
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");

  const { data: rows } = await supabase.rpc("mentor_dashboard");
  const all = (rows ?? []) as Row[];
  const mine = all.filter((r) => r.is_mine);
  const others = all.filter((r) => !r.is_mine);
  const mineIds = mine.map((m) => m.member_id);
  const names = new Map(all.map((r) => [r.member_id, r.member_name]));

  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const [{ data: written }, { data: alertRows }] = await Promise.all([
    mineIds.length
      ? supabase.from("written_reports").select("id, user_id, day_date, body, updated_at").in("user_id", mineIds).order("day_date", { ascending: false }).order("updated_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] as Written[] }),
    mineIds.length
      ? supabase.from("alerts").select("id, user_id, kind, day_date, streak, created_at").in("user_id", mineIds).gte("created_at", since).order("created_at", { ascending: false }).limit(15)
      : Promise.resolve({ data: [] as Alert[] }),
  ]);
  const reports = (written ?? []) as Written[];
  const alerts = (alertRows ?? []) as Alert[];
  const latest = new Map<string, Written>();
  reports.forEach((r) => {
    if (!latest.has(r.user_id)) latest.set(r.user_id, r);
  });
  const reportedToday = mine.filter((m) => reports.some((r) => r.user_id === m.member_id && r.day_date === today)).length;

  // Contacts and the last 7 task days for each of my mentees.
  const from = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  const [{ data: contactRows }, { data: dayRows }] = mineIds.length
    ? await Promise.all([
        supabase.from("profiles").select("id, phone, email, country, time_zone").in("id", mineIds),
        supabase.from("member_days").select("user_id, day_date, level, score").in("user_id", mineIds).gte("day_date", from).lte("release_at", new Date().toISOString()).order("day_date", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];
  const contacts = new Map(((contactRows ?? []) as (Contact & { id: string })[]).map((c) => [c.id, c]));
  const days = new Map<string, Day[]>();
  ((dayRows ?? []) as Day[]).forEach((d) => {
    const list = days.get(d.user_id) ?? [];
    if (list.length < 7) days.set(d.user_id, [...list, d]);
  });

  // Task by task for each mentee's latest day.
  const current = [...days.values()].map((list) => list[0]);
  const currentDates = [...new Set(current.map((d) => d.day_date))];
  const [{ data: taskRows }, { data: repRows }] = current.length
    ? await Promise.all([
        supabase.from("daily_tasks").select("id, day_date, level, title").in("day_date", currentDates).order("sort_order"),
        supabase.from("task_reports").select("user_id, daily_task_id, status").in("user_id", mineIds).in("day_date", currentDates),
      ])
    : [{ data: [] }, { data: [] }];
  const tasks = (taskRows ?? []) as Task[];
  const statuses = new Map(((repRows ?? []) as TaskReport[]).map((r) => [`${r.user_id}:${r.daily_task_id}`, r.status]));

  return (
    <div className="stack">
      <div>
        <h1>Mentor area</h1>
        <p className="muted">
          {mine.length} mentee{mine.length === 1 ? "" : "s"} · {reportedToday} written report{reportedToday === 1 ? "" : "s"} today
        </p>
      </div>

      {alerts.length > 0 && (
        <section className="stack" aria-labelledby="alerts-title">
          <h2 id="alerts-title">Alerts</h2>
          {alerts.map((a) => (
            <Link key={a.id} href={`/mentor/${a.user_id}?day=${a.day_date}`} className="card row between" style={{ textDecoration: "none", color: "inherit" }}>
              <span>
                <strong>{names.get(a.user_id) ?? "Mentee"}</strong>
                <span className="muted" style={{ display: "block" }}>
                  {a.kind === "red_alert" ? `No reports for ${a.streak} days in a row` : `Did not report on ${fmtDate(a.day_date)}`}
                </span>
              </span>
              <span className={`badge ${a.kind === "red_alert" ? "red" : "warn"}`}>{a.kind === "red_alert" ? "Red alert" : "Missed day"}</span>
            </Link>
          ))}
        </section>
      )}

      <section className="stack" aria-labelledby="mentees-title">
        <h2 id="mentees-title">My mentees</h2>
        {mine.length === 0 && <div className="card muted">No one has been assigned to you yet. An admin does this from the member’s page.</div>}
        {mine.map((m) => {
          const last = latest.get(m.member_id);
          const contact = contacts.get(m.member_id);
          const recent = days.get(m.member_id) ?? [];
          const day = recent[0];
          const dayTasks = day ? tasks.filter((t) => t.day_date === day.day_date && t.level === day.level) : [];
          return (
            <article key={m.member_id} className="card stack">
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div>
                  <Link href={`/mentor/${m.member_id}`}>
                    <strong>{m.member_name}</strong>
                  </Link>{" "}
                  · Level {m.member_level}
                  <div className="muted">
                    Today {pct(m.today_score)} · Week {pct(m.week_avg)}
                    {m.week_grade && (
                      <>
                        {" "}
                        · <span className={gradeClass[m.week_grade]}>{m.week_grade}</span>
                      </>
                    )}
                  </div>
                </div>
                {m.missed_streak > 0 && <span className={`badge ${m.missed_streak >= 3 ? "red" : "warn"}`}>{m.missed_streak} missed</span>}
              </div>

              {contact && <MenteeContact name={m.member_name} contact={contact} />}

              {recent.length > 0 && (
                <div className="chips" aria-label={`Recent days for ${m.member_name}`}>
                  {recent.map((d, i) => (
                    <Link key={d.day_date} className="pill" href={`/mentor/${m.member_id}?day=${d.day_date}`}>
                      {fmtDate(d.day_date)}: {d.score != null ? pct(d.score) : i === 0 ? pct(m.today_score) : "open"}
                    </Link>
                  ))}
                </div>
              )}

              {dayTasks.length > 0 && (
                <details>
                  <summary>Tasks for {fmtDate(day.day_date)}</summary>
                  <ul className="mentee-tasks">
                    {dayTasks.map((t) => {
                      const status = statuses.get(`${m.member_id}:${t.id}`);
                      return (
                        <li key={t.id}>
                          <span>{t.title}</span>
                          <span className="muted">{status ? statusLabel[status] : "Not reported"}</span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}

              {last ? (
                <p className="snippet">
                  <span className="muted">Written report, {fmtDate(last.day_date)}</span>
                  <br />
                  {last.body.length > 160 ? `${last.body.slice(0, 160).trim()}…` : last.body}
                </p>
              ) : (
                <p className="muted" style={{ margin: 0 }}>No written report yet.</p>
              )}

              <Link href={`/mentor/${m.member_id}`}>See full activity</Link>
            </article>
          );
        })}
      </section>

      <section className="stack" aria-labelledby="reports-title">
        <h2 id="reports-title">Latest written reports</h2>
        {reports.length === 0 ? (
          <div className="card muted">Your mentees’ written reports appear here as they submit them.</div>
        ) : (
          reports.slice(0, 15).map((r) => (
            <article key={r.id} className="card stack">
              <div className="row between">
                <Link href={`/mentor/${r.user_id}?day=${r.day_date}`}>
                  <strong>{names.get(r.user_id) ?? "Mentee"}</strong>
                </Link>
                <span className="muted">{fmtDate(r.day_date)}</span>
              </div>
              <p className="report-text">{r.body}</p>
            </article>
          ))
        )}
      </section>

      <MenteeExtension today={today} />

      <section className="card stack">
        <SeesAllToggle userId={user.id} initial={me.mentor_sees_all} />
      </section>

      {me.mentor_sees_all && others.length > 0 && (
        <section className="stack" aria-labelledby="others-title">
          <h2 id="others-title">Other members (scores only)</h2>
          {others.map((m) => (
            <div key={m.member_id} className="card row between">
              <div>
                <strong>{m.member_name}</strong> · Level {m.member_level}
                <div className="muted">
                  Today {pct(m.today_score)} · Week {pct(m.week_avg)}
                  {m.week_grade && (
                    <>
                      {" "}
                      · <span className={gradeClass[m.week_grade]}>{m.week_grade}</span>
                    </>
                  )}
                </div>
              </div>
              {m.missed_streak > 0 && <span className={`badge ${m.missed_streak >= 3 ? "red" : "warn"}`}>{m.missed_streak} missed</span>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
