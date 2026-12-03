import Link from "next/link";
import ResyncButton from "@/components/admin/ResyncButton";
import { fmtDate, loadPeople, nameMap } from "@/lib/admin";
import { LEVEL_NAMES } from "@/lib/admin-types";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

interface Overview {
  active_members: number;
  pending_members: number;
  reported_today: number;
  avg_week_score: number | null;
  red_alerts_7d: number;
}
interface Alert {
  id: string;
  user_id: string;
  kind: "missed_day" | "red_alert";
  day_date: string;
  streak: number;
}

export default async function AdminOverview() {
  const supabase = await createClient();
  const [{ data: ov }, people, { data: tasks }, { data: alerts }] =
    await Promise.all([
      supabase.rpc("admin_overview"),
      loadPeople(supabase),
      supabase.from("tasks").select("level").eq("archived", false),
      supabase
        .from("alerts")
        .select("id, user_id, kind, day_date, streak")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);
  const o = (ov ?? {}) as Partial<Overview>;
  const names = nameMap(people);

  const active = people.filter((p) => p.status === "active");
  const members = active.filter((p) => p.roles.includes("member"));
  const pending = people.filter((p) => p.status === "pending");
  const tasksByLevel = new Map<number, number>();
  (tasks ?? []).forEach((t: { level: number }) =>
    tasksByLevel.set(t.level, (tasksByLevel.get(t.level) ?? 0) + 1),
  );

  // Things that stop the Academy from working properly, in plain words.
  const todo: { text: string; href: string }[] = [];
  if (pending.length)
    todo.push({
      text: `${pending.length} ${pending.length === 1 ? "person is" : "people are"} waiting for approval`,
      href: "/admin/members?status=pending",
    });
  [1, 2, 3, 4].forEach((lvl) => {
    const n = members.filter((m) => m.level === lvl).length;
    if (n > 0 && !tasksByLevel.get(lvl))
      todo.push({
        text: `Level ${lvl} (${LEVEL_NAMES[lvl]}) has ${n} member${n > 1 ? "s" : ""} but no tasks`,
        href: `/admin/tasks?level=${lvl}`,
      });
  });
  const noMentor = members.filter((m) => !m.mentor_id).length;
  if (noMentor)
    todo.push({
      text: `${noMentor} active member${noMentor > 1 ? "s have" : " has"} no mentor`,
      href: "/admin/members?status=active",
    });
  const noBuddy = members.filter((m) => !m.buddy_id).length;
  if (noBuddy)
    todo.push({
      text: `${noBuddy} active member${noBuddy > 1 ? "s have" : " has"} no buddy`,
      href: "/admin/members?status=active",
    });

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Overview</h1>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="num">{o.active_members ?? 0}</div>
          <div className="muted">Active members</div>
        </div>
        <div className="card stat">
          <div className="num">{o.pending_members ?? 0}</div>
          <div className="muted">Waiting for approval</div>
        </div>
        <div className="card stat">
          <div className="num">{o.reported_today ?? 0}</div>
          <div className="muted">Reported today</div>
        </div>
        <div className="card stat">
          <div className="num">
            {o.avg_week_score == null
              ? "–"
              : `${Math.round(o.avg_week_score)}%`}
          </div>
          <div className="muted">Average this week</div>
        </div>
        <div className="card stat">
          <div className="num">{o.red_alerts_7d ?? 0}</div>
          <div className="muted">Red alerts, last 7 days</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card stack">
          <h2>Needs your attention</h2>
          {todo.length === 0 ? (
            <p className="muted">
              Nothing is waiting. Members are approved, paired and have tasks.
            </p>
          ) : (
            <ul className="warn-list">
              {todo.map((t) => (
                <li key={t.text}>
                  <Link href={t.href}>{t.text}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card stack">
          <h2>Recent alerts</h2>
          {(alerts ?? []).length === 0 ? (
            <p className="muted">No alerts yet.</p>
          ) : (
            <ul className="warn-list">
              {((alerts ?? []) as Alert[]).map((a) => (
                <li key={a.id}>
                  <Link href={`/admin/members/${a.user_id}`}>
                    {names.get(a.user_id) ?? "Unknown member"}
                  </Link>{" "}
                  {a.kind === "red_alert"
                    ? `has missed ${a.streak} days in a row`
                    : "missed a day"}{" "}
                  <span className="muted">({fmtDate(a.day_date)})</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card stack">
        <h2>Quick links</h2>
        <div className="row wrap">
          <Link className="btn" href="/admin/members?status=pending">
            Approve members
          </Link>
          <Link className="btn" href="/admin/tasks">
            Manage tasks
          </Link>
          <Link className="btn" href="/admin/extensions">
            Give extra time
          </Link>
          <Link className="btn" href="/admin/reviews">
            Level reviews
          </Link>
          <Link className="btn" href="/admin/settings">
            Settings
          </Link>
        </div>
        <ResyncButton />
      </section>
    </div>
  );
}
