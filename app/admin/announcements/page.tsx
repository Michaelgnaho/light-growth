import AnnouncementForm from "@/components/admin/AnnouncementForm";
import { fmtDateTime } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Announcements" };

interface Sent {
  id: string;
  subject: string;
  body: string;
  audience: "members" | "mentors" | "levels";
  levels: number[];
  recipients: number;
  sent: number;
  failed: number;
  created_at: string;
}

const to = (a: Sent) =>
  a.audience === "members" ? "All members" : a.audience === "mentors" ? "Mentors" : `Level ${a.levels.join(", ")} members`;

export default async function AnnouncementsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("announcement_history");
  const history = (data ?? []) as Sent[];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Announcements</h1>
          <p className="muted">Send an email to members or mentors. People who have turned emails off will not get it.</p>
        </div>
      </div>

      <AnnouncementForm />

      <section className="stack" aria-labelledby="past-title">
        <h2 id="past-title">Sent announcements</h2>
        {error && <div className="banner error" role="alert">{error.message}</div>}
        {!error && history.length === 0 && <div className="card muted">Announcements you send are listed here.</div>}
        {history.map((a) => {
          const waiting = Math.max(a.recipients - a.sent - a.failed, 0);
          return (
            <details key={a.id} className="card">
              <summary>
                <strong>{a.subject}</strong>
                <div className="muted">
                  {to(a)}, {fmtDateTime(a.created_at)}. {a.sent} of {a.recipients} sent
                  {waiting > 0 ? `, ${waiting} waiting` : ""}
                  {a.failed > 0 ? `, ${a.failed} failed` : ""}
                </div>
              </summary>
              <p className="report-text" style={{ marginTop: ".6rem" }}>{a.body}</p>
            </details>
          );
        })}
      </section>
    </div>
  );
}
