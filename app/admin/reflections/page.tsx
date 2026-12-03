import ReflectionRow from "@/components/admin/ReflectionRow";
import { fmtDate } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Reflections" };

interface Row {
  id: string;
  full_name: string;
  day_date: string;
  body: string;
  hidden: boolean;
}

export default async function AdminReflectionsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_reflections", { p_limit: 100 });
  const rows = (data ?? []) as Row[];
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Reflections</h1>
          <p className="muted">
            Written reports that members chose to share on the public
            Reflections page. Hide anything that should not be there.
          </p>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="card muted">Nothing has been shared yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Member</th>
                <th>Reflection</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.hidden ? "dim" : undefined}>
                  <td>
                    <strong>{r.full_name}</strong>
                    <div className="muted">
                      {fmtDate(r.day_date)}
                      {r.hidden ? " · Hidden" : ""}
                    </div>
                  </td>
                  <td
                    style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                  >
                    {r.body}
                  </td>
                  <td>
                    <ReflectionRow id={r.id} hidden={r.hidden} />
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
