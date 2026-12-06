import Link from "next/link";
import { notFound } from "next/navigation";
import DayPanel, { type DayTask } from "@/components/admin/DayPanel";
import MemberActions from "@/components/admin/MemberActions";
import ReverseButton from "@/components/admin/ReverseButton";
import {
  fmtDate,
  fmtDateTime,
  loadPeople,
  localNow,
  nameMap,
} from "@/lib/admin";
import { LEVEL_NAMES } from "@/lib/admin-types";
import { bandFor, statusLabel } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";
import type { ReportStatus } from "@/lib/types";

export const metadata = { title: "Member" };

interface Day {
  day_date: string;
  level: number;
  deadline_at: string;
  closed_at: string | null;
  score: number | null;
  extension_hours: number;
}
interface Consent {
  consent_type: string;
  granted: boolean;
  policy_version: string;
  created_at: string;
}
interface History {
  id: number;
  from_level: number;
  to_level: number;
  reason: string;
  created_at: string;
}
interface Override {
  id: string;
  day_date: string;
  mentor_id: string;
  from_status: ReportStatus | null;
  to_status: ReportStatus;
  reason: string;
  created_at: string;
  reversed_at: string | null;
}

const CONSENT_LABEL: Record<string, string> = {
  terms_privacy: "Terms and privacy",
  data_sharing: "Sharing practice data with buddy, mentor and admins",
  reminders: "Reminders by email and WhatsApp",
  voice_sharing: "Sharing voice notes",
};

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const people = await loadPeople(supabase);
  const person = people.find((p) => p.id === id);
  if (!person) notFound();
  const names = nameMap(people);

  const [
    { data: consents },
    { data: history },
    { data: days },
    { data: overrides },
  ] = await Promise.all([
    supabase
      .from("consents")
      .select("consent_type, granted, policy_version, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("level_history")
      .select("id, from_level, to_level, reason, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("member_days")
      .select("day_date, level, deadline_at, closed_at, score, extension_hours")
      .eq("user_id", id)
      .order("day_date", { ascending: false })
      .limit(14),
    supabase
      .from("overrides")
      .select(
        "id, day_date, mentor_id, from_status, to_status, reason, created_at, reversed_at",
      )
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const dayList = (days ?? []) as Day[];
  const selected = dayList.find((d) => d.day_date === sp.day) ?? dayList[0];

  let dayTasks: DayTask[] = [];
  let liveScore: number | null = null;
  if (selected) {
    const [{ data: tasks }, { data: reports }, { data: score }] =
      await Promise.all([
        supabase
          .from("daily_tasks")
          .select("id, title, is_oral, sort_order")
          .eq("day_date", selected.day_date)
          .eq("level", selected.level)
          .order("sort_order"),
        supabase
          .from("task_reports")
          .select("daily_task_id, status, source")
          .eq("user_id", id)
          .eq("day_date", selected.day_date),
        supabase.rpc("live_day_score", {
          p_user: id,
          p_day: selected.day_date,
        }),
      ]);
    const byTask = new Map(
      (reports ?? []).map(
        (r: {
          daily_task_id: string;
          status: ReportStatus;
          source: string;
        }) => [r.daily_task_id, r],
      ),
    );
    dayTasks = (
      (tasks ?? []) as { id: string; title: string; is_oral: boolean }[]
    ).map((t) => ({
      id: t.id,
      title: t.title,
      is_oral: t.is_oral,
      status: byTask.get(t.id)?.status ?? null,
      source: byTask.get(t.id)?.source ?? null,
    }));
    liveScore = (score as number | null) ?? null;
  }
  const shownScore = selected ? (selected.score ?? liveScore) : null;

  // Latest answer for each consent type.
  const latestConsent = new Map<string, Consent>();
  ((consents ?? []) as Consent[]).forEach((c) => {
    if (!latestConsent.has(c.consent_type))
      latestConsent.set(c.consent_type, c);
  });

  return (
    <div className="stack">
      <p>
        <Link href="/admin/members">← All members</Link>
      </p>
      <div className="page-head">
        <div>
          <h1>{person.full_name}</h1>
          <p className="muted">
            <span className={`badge ${person.status}`}>{person.status}</span>{" "}
            {person.roles.map((r) => (
              <span key={r} className="badge role">
                {r}
              </span>
            ))}
            {person.status === "active" && person.roles.includes("member") && (
              <>
                {" "}
                Level {person.level} · {LEVEL_NAMES[person.level]}
              </>
            )}
          </p>
        </div>
      </div>

      <MemberActions
        person={person}
        people={people}
        isSelf={user?.id === person.id}
      />

      <div className="grid-2">
        <section className="card stack">
          <h2>Contact</h2>
          <dl className="kv">
            <dt>Email</dt>
            <dd>{person.email}</dd>
            <dt>WhatsApp</dt>
            <dd>{person.phone ?? "–"}</dd>
            <dt>Country</dt>
            <dd>{person.country ?? "–"}</dd>
            <dt>Time zone</dt>
            <dd>
              {person.time_zone}{" "}
              <span className="muted">
                ({localNow(person.time_zone)} there now)
              </span>
            </dd>
            <dt>Joined</dt>
            <dd>{fmtDate(person.created_at)}</dd>
            <dt>Heard about us</dt>
            <dd>{person.referral_source ?? "–"}</dd>
            <dt>Mentor</dt>
            <dd>
              {person.mentor_id ? (names.get(person.mentor_id) ?? "–") : "–"}
            </dd>
            <dt>Buddy</dt>
            <dd>
              {person.buddy_id ? (names.get(person.buddy_id) ?? "–") : "–"}
            </dd>
            <dt>On this level since</dt>
            <dd>{fmtDate(person.level_since)}</dd>
          </dl>
        </section>

        <section className="card stack">
          <h2>Consents</h2>
          {latestConsent.size === 0 ? (
            <p className="muted">No consent records.</p>
          ) : (
            <ul className="warn-list">
              {[...latestConsent.values()].map((c) => (
                <li key={c.consent_type}>
                  {CONSENT_LABEL[c.consent_type] ?? c.consent_type}:{" "}
                  <strong>{c.granted ? "agreed" : "withdrawn"}</strong>{" "}
                  <span className="muted">
                    ({c.policy_version}, {fmtDate(c.created_at)})
                  </span>
                </li>
              ))}
            </ul>
          )}
          <h3>Level history</h3>
          {((history ?? []) as History[]).length === 0 ? (
            <p className="muted">No level changes yet.</p>
          ) : (
            <ul className="warn-list">
              {((history ?? []) as History[]).map((h) => (
                <li key={h.id}>
                  Level {h.from_level} to {h.to_level}{" "}
                  <span className="muted">
                    ({h.reason}, {fmtDate(h.created_at)})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <h2 className="section-title">Days and reports</h2>
      {dayList.length === 0 ? (
        <div className="card muted">
          This member has not had any task days yet.
        </div>
      ) : (
        <>
          <nav className="filters" aria-label="Choose a day">
            {dayList.map((d) => (
              <Link
                key={d.day_date}
                className="pill"
                aria-current={d.day_date === selected?.day_date}
                href={`/admin/members/${id}?day=${d.day_date}`}
              >
                {fmtDate(d.day_date)}
                {d.score != null ? ` · ${Math.round(d.score)}%` : ""}
              </Link>
            ))}
          </nav>
          {selected && (
            <>
              <div className="card row between wrap">
                <div>
                  <strong>{fmtDate(selected.day_date)}</strong>
                  <div className="muted">
                    {selected.closed_at
                      ? "Closed"
                      : `Open until ${fmtDateTime(selected.deadline_at)}`}
                    {selected.extension_hours > 0
                      ? ` · ${selected.extension_hours}h extra time given`
                      : ""}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="score" style={{ fontSize: "2rem" }}>
                    {shownScore == null ? "–" : `${Math.round(shownScore)}%`}
                  </div>
                  <div className="muted">band {bandFor(shownScore)}</div>
                </div>
              </div>
              <DayPanel
                userId={id}
                dayDate={selected.day_date}
                tasks={dayTasks}
              />
            </>
          )}
        </>
      )}

      <h2 className="section-title">Changes made by staff</h2>
      {((overrides ?? []) as Override[]).length === 0 ? (
        <div className="card muted">
          No reports have been changed for this member.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Day</th>
                <th>Change</th>
                <th>Reason</th>
                <th>By</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {((overrides ?? []) as Override[]).map((o) => (
                <tr key={o.id} className={o.reversed_at ? "dim" : undefined}>
                  <td>{fmtDate(o.day_date)}</td>
                  <td>
                    {o.from_status
                      ? statusLabel[o.from_status]
                      : "Not reported"}{" "}
                    to {statusLabel[o.to_status]}
                    {o.reversed_at ? " (undone)" : ""}
                  </td>
                  <td>{o.reason}</td>
                  <td>
                    {names.get(o.mentor_id) ?? "–"}
                    <div className="muted">{fmtDateTime(o.created_at)}</div>
                  </td>
                  <td>
                    {!o.reversed_at && <ReverseButton overrideId={o.id} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
