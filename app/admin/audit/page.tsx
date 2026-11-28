import { fmtDateTime, loadPeople, nameMap } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Activity log" };

interface Entry { id: number; actor: string | null; action: string; entity: string; entity_id: string | null; details: Record<string, unknown>; created_at: string }

const LABEL: Record<string, string> = {
  approve_member: "Approved a member",
  reject_member: "Rejected a registration",
  set_buddy: "Paired buddies",
  clear_buddy: "Removed a buddy pairing",
  override: "Changed a member's report",
  reverse_override: "Undid a change to a report",
  extension: "Gave extra time",
  decide_review: "Decided on a level review",
  reset_levels: "Reset levels",
};

function summary(e: Entry, names: Map<string, string>): string {
  const d = e.details ?? {};
  const who = (v: unknown) => (typeof v === "string" ? names.get(v) ?? "" : "");
  if (e.action === "approve_member" || e.action === "reject_member" || e.action === "clear_buddy") return who(e.entity_id) || "";
  if (e.action === "set_buddy") return [who(e.entity_id), who(d.buddy)].filter(Boolean).join(" and ");
  if (e.action === "override" || e.action === "reverse_override") return `${who(d.user_id)}${typeof d.reason === "string" ? `: ${d.reason}` : ""}`;
  if (e.action === "extension") return `${typeof d.day === "string" ? d.day : ""} (${String(d.scope ?? "")})${who(d.user) ? `, ${who(d.user)}` : ""}`;
  if (e.action === "decide_review") return `${d.approve ? "promoted" : "declined"} ${String(d.count ?? 0)}`;
  if (e.action === "reset_levels") return `to level ${String(d.to ?? "")}${e.entity_id === "all" ? " for everyone" : ""}`;
  // Direct edits (tasks, settings, levels...) store the old and new row.
  const next = (d.new ?? null) as Record<string, unknown> | null;
  const prev = (d.old ?? null) as Record<string, unknown> | null;
  const row = next ?? prev;
  if (row && typeof row.title === "string") return row.title;
  if (e.entity === "settings" && next && prev) {
    const changed = Object.keys(next).filter((k) => k !== "updated_at" && JSON.stringify(next[k]) !== JSON.stringify(prev[k]));
    return changed.length ? `Changed: ${changed.join(", ").replace(/_/g, " ")}` : "";
  }
  return "";
}

const ENTITY_NOUN: Record<string, string> = {
  tasks: "a task",
  books: "a book",
  sermons: "a sermon",
  page_content: "page content",
  settings: "the settings",
  levels: "a level",
};

function whatHappened(e: Entry): string {
  if (LABEL[e.action]) return LABEL[e.action];
  const noun = ENTITY_NOUN[e.entity] ?? e.entity.replace(/_/g, " ");
  if (e.action === "insert") return `Added ${noun}`;
  if (e.action === "update") return `Edited ${noun}`;
  if (e.action === "delete") return `Deleted ${noun}`;
  return e.action.replace(/_/g, " ");
}

export default async function AuditPage() {
  const supabase = await createClient();
  const [people, { data }] = await Promise.all([
    loadPeople(supabase),
    supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const names = nameMap(people);
  const rows = (data ?? []) as Entry[];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Activity log</h1>
          <p className="muted">The last 100 changes made by admins and mentors, including edits to tasks and settings.</p>
        </div>
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="empty">Nothing has been logged yet.</td></tr>}
            {rows.map((e) => (
              <tr key={e.id}>
                <td>{fmtDateTime(e.created_at)}</td>
                <td>{e.actor ? names.get(e.actor) ?? "–" : "System"}</td>
                <td>{whatHappened(e)}</td>
                <td>{summary(e, names)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
