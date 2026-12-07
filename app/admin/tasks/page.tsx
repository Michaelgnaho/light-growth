import Link from "next/link";
import TaskManager from "@/components/admin/TaskManager";
import { addDays, taskDueOn, todayIn } from "@/lib/admin";
import { LEVEL_NAMES, type TaskRow } from "@/lib/admin-types";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Tasks" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; archived?: string }>;
}) {
  const sp = await searchParams;
  const level = [1, 2, 3, 4].includes(Number(sp.level)) ? Number(sp.level) : 1;
  const showArchived = sp.archived === "1";

  const supabase = await createClient();
  const [{ data: settings }, { data: all }, { count: memberCount }] = await Promise.all([
    supabase
      .from("settings")
      .select("community_tz")
      .single<{ community_tz: string }>(),
    supabase
      .from("tasks")
      .select("*")
      .eq("level", level)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("level", level)
      .eq("status", "active")
      .contains("roles", ["member"]),
  ]);
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");
  const rows = ((all ?? []) as TaskRow[]).filter(
    (t) => showArchived || !t.archived,
  );
  const nextOrder =
    Math.max(0, ...((all ?? []) as TaskRow[]).map((t) => t.sort_order)) + 1;
  const dueToday = ((all ?? []) as TaskRow[]).filter((t) => taskDueOn(t, today)).length;
  const archivedCount = ((all ?? []) as TaskRow[]).filter(
    (t) => t.archived,
  ).length;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Tasks</h1>
          <p className="muted">
            Each level has its own daily tasks. Members only see the tasks for
            their level.
          </p>
        </div>
      </div>
      <nav className="filters" aria-label="Choose a level">
        {[1, 2, 3, 4].map((l) => (
          <Link
            key={l}
            className="pill"
            aria-current={l === level}
            href={`/admin/tasks?level=${l}`}
          >
            Level {l} · {LEVEL_NAMES[l]}
          </Link>
        ))}
      </nav>
      {(memberCount ?? 0) > 0 && dueToday === 0 && (
        <div className="banner error" role="alert">
          <strong>Level {level} has no tasks for today.</strong> {memberCount} member{memberCount === 1 ? "" : "s"} at this
          level will see no new tasks, and their Today page shows the last day as closed. Add a task that starts today
          (or an &quot;Every day&quot; task) to fix it.
        </div>
      )}
      {archivedCount > 0 && (
        <p className="help">
          <Link
            href={`/admin/tasks?level=${level}${showArchived ? "" : "&archived=1"}`}
          >
            {showArchived
              ? "Hide archived tasks"
              : `Show ${archivedCount} archived task${archivedCount > 1 ? "s" : ""}`}
          </Link>
        </p>
      )}
      <TaskManager
        key={`${level}-${showArchived}`}
        level={level}
        tasks={rows}
        today={today}
        tomorrow={addDays(today, 1)}
        nextOrder={nextOrder}
      />
    </div>
  );
}
