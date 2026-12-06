import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { localTimeIn, whatsappUrl } from "@/lib/whatsapp";
import { gradeClass, statusLabel, type Grade } from "@/lib/scoring";
import type { ReportStatus } from "@/lib/types";

export const metadata = { title: "My buddy" };

interface BuddyOverview {
  name: string;
  country: string | null;
  time_zone: string | null;
  whatsapp: string | null;
  level: number;
  today_score: number | null;
  week_avg: number | null;
  week_grade: Grade | null;
  missed_streak: number;
  wrote_report_today: boolean;
  recent: { day: string; score: number | null; wrote_report: boolean }[];
  tasks: { title: string; is_oral: boolean; status: ReportStatus | null }[];
}

export default async function BuddyPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("buddy_overview");
  const b = data as BuddyOverview | null;

  if (!b) {
    return (
      <div className="stack">
        <h1>My buddy</h1>
        <div className="card muted">
          You have not been paired with a buddy yet. An admin will do this for
          you.
        </div>
      </div>
    );
  }
  const first = b.name.split(" ")[0];
  const wa = whatsappUrl(b.whatsapp);
  const theirTime = localTimeIn(b.time_zone);
  return (
    <div className="stack">
      <h1>My buddy</h1>
      <div className="card">
        <strong>{b.name}</strong> · Level {b.level}
        {(b.country || theirTime) && (
          <div className="muted">
            {[b.country, theirTime ? `their time now ${theirTime}` : null]
              .filter(Boolean)
              .join(" · ")}
          </div>
        )}
        <div className="muted">
          Weekly {b.week_avg == null ? "–" : `${Math.round(b.week_avg)}%`}
          {b.week_grade && (
            <>
              {" "}
              · <span className={gradeClass[b.week_grade]}>{b.week_grade}</span>
            </>
          )}
        </div>
      </div>
      <div className="row wrap">
        <Link
          className="btn btn-primary"
          href="/buddy/chat"
          style={{ textDecoration: "none" }}
        >
          Message {first}
        </Link>
        {wa && (
          <a
            className="btn"
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            WhatsApp {first}
          </a>
        )}
      </div>
      {!wa && (
        <p className="help">
          {first} has not chosen to show their WhatsApp number. You can still
          message them here.
        </p>
      )}
      {b.missed_streak > 0 && (
        <div className="banner error" role="status">
          {b.name.split(" ")[0]} has not reported for {b.missed_streak} day
          {b.missed_streak > 1 ? "s" : ""}. Send a kind word.
        </div>
      )}
      <div className="card">
        <strong>
          {b.wrote_report_today
            ? "Wrote a report today ✎"
            : "Has not written a report today"}
        </strong>
        <h3 style={{ marginTop: ".75rem" }}>Last 7 days</h3>
        {b.recent.length === 0 ? (
          <p className="muted">No days yet.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {b.recent.map((d) => (
              <li
                key={d.day}
                className="row between"
                style={{ padding: ".3rem 0" }}
              >
                <span>
                  {new Date(`${d.day}T00:00:00Z`).toLocaleDateString(
                    undefined,
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    },
                  )}
                </span>
                <span>
                  {d.wrote_report ? "✎ " : ""}
                  {d.score == null ? "–" : `${Math.round(d.score)}%`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <h2>Today&apos;s tasks</h2>
      {b.tasks.length === 0 && (
        <div className="card muted">No tasks released yet.</div>
      )}
      {b.tasks.map((t) => (
        <div key={t.title} className="card row between">
          <span>{t.title}</span>
          <span className={`badge ${t.status ?? ""}`}>
            {t.status ? statusLabel[t.status] : "Not reported"}
          </span>
        </div>
      ))}
    </div>
  );
}
