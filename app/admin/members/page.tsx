import Link from "next/link";
import { fmtDate, loadPeople, nameMap } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Members" };

const STATUSES = ["all", "pending", "active", "suspended", "rejected"] as const;

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? (sp.status as string) : "all";
  const q = (sp.q ?? "").trim().toLowerCase();

  const supabase = await createClient();
  const people = await loadPeople(supabase);
  const names = nameMap(people);
  const count = (s: string) => (s === "all" ? people.length : people.filter((p) => p.status === s).length);

  const rows = people
    .filter((p) => status === "all" || p.status === status)
    .filter((p) => !q || p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Members</h1>
        <form className="row" action="/admin/members">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search name or email" aria-label="Search members" />
          <button className="btn">Search</button>
        </form>
      </div>

      <nav className="filters" aria-label="Filter by status">
        {STATUSES.map((s) => (
          <Link key={s} className="pill" aria-current={status === s} href={s === "all" ? "/admin/members" : `/admin/members?status=${s}`}>
            {s === "all" ? "Everyone" : s[0].toUpperCase() + s.slice(1)} ({count(s)})
          </Link>
        ))}
      </nav>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Name</th><th>Status</th><th>Roles</th><th>Level</th><th>Mentor</th><th>Buddy</th><th>Joined</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="empty">No one matches. Try another filter or search.</td></tr>
            )}
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/members/${p.id}`}><strong>{p.full_name}</strong></Link>
                  <div className="muted">{p.email}</div>
                </td>
                <td><span className={`badge ${p.status}`}>{p.status}</span></td>
                <td>{p.roles.map((r) => <span key={r} className="badge role">{r}</span>)}</td>
                <td>{p.status === "active" ? p.level : "–"}</td>
                <td>{p.mentor_id ? names.get(p.mentor_id) ?? "–" : "–"}</td>
                <td>{p.buddy_id ? names.get(p.buddy_id) ?? "–" : "–"}</td>
                <td>{fmtDate(p.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
