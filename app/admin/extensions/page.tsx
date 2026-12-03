import ExtensionForm from "@/components/admin/ExtensionForm";
import {
  fmtDate,
  fmtDateTime,
  loadPeople,
  nameMap,
  todayIn,
} from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Extra time" };

interface Ext {
  id: number;
  day_date: string;
  scope: string;
  target_user: string | null;
  granted_by: string;
  note: string | null;
  created_at: string;
}
const SCOPE: Record<string, string> = {
  member: "One member",
  mentees: "A mentor's mentees",
  everyone: "Everyone",
};

export default async function ExtensionsPage() {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("settings")
    .select("community_tz, extension_limit")
    .single<{ community_tz: string; extension_limit: number }>();
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");
  const [people, { data: usage }, { data: list }] = await Promise.all([
    loadPeople(supabase),
    supabase.rpc("extension_usage", { p_day: today }),
    supabase
      .from("extensions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const names = nameMap(people);
  const u = (Array.isArray(usage) ? usage[0] : usage) as {
    used: number;
    max_allowed: number;
  } | null;
  const members = people.filter(
    (p) => p.status === "active" && p.roles.includes("member"),
  );
  const left = u ? u.max_allowed - u.used : (settings?.extension_limit ?? 0);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Extra time</h1>
          <p className="muted">
            Today: {u ? `${u.used} of ${u.max_allowed}` : "0"} extra-time grants
            used.
          </p>
        </div>
      </div>
      <ExtensionForm members={members} today={today} left={left} />

      <h2 className="section-title">Recent grants</h2>
      {((list ?? []) as Ext[]).length === 0 ? (
        <div className="card muted">Nobody has been given extra time yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>For the day</th>
                <th>Who</th>
                <th>Given by</th>
                <th>Note</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {((list ?? []) as Ext[]).map((e) => (
                <tr key={e.id}>
                  <td>{fmtDate(e.day_date)}</td>
                  <td>
                    {e.scope === "member" && e.target_user
                      ? (names.get(e.target_user) ?? "Member")
                      : SCOPE[e.scope]}
                  </td>
                  <td>{names.get(e.granted_by) ?? "–"}</td>
                  <td>{e.note ?? "–"}</td>
                  <td>{fmtDateTime(e.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
