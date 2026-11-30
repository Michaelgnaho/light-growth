"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LEVEL_NAMES, type TaskRow } from "@/lib/admin-types";
import { NoticeBanner, useRun } from "./useRun";

interface Props {
  level: number;
  tasks: TaskRow[];
  today: string;
  tomorrow: string;
  nextOrder: number;
}

const RECURRENCE = {
  once: "Just once",
  daily: "Every day",
  weekly: "Every week",
  biweekly: "Every two weeks",
} as const;
type Recurrence = keyof typeof RECURRENCE;
const HOW_OFTEN_HELP =
  "Every week and every two weeks repeat on the same weekday as the first day.";

function RecurrenceSelect({
  value,
  onChange,
}: {
  value: Recurrence;
  onChange: (r: Recurrence) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Recurrence)}
    >
      {(Object.keys(RECURRENCE) as Recurrence[]).map((r) => (
        <option key={r} value={r}>
          {RECURRENCE[r]}
        </option>
      ))}
    </select>
  );
}

// Tasks that change today's list are refreshed straight away; otherwise the 5-minute check does it.
async function refreshToday() {
  await createClient().rpc("admin_resync_day");
}

function AddTasks({
  level,
  tomorrow,
  nextOrder,
}: Pick<Props, "level" | "tomorrow" | "nextOrder">) {
  const { run, busy, notice } = useRun();
  const [titles, setTitles] = useState("");
  const [oral, setOral] = useState(false);
  const [recurrence, setRecurrence] = useState<Recurrence>("daily");
  const [start, setStart] = useState(tomorrow);
  const [end, setEnd] = useState("");

  const lines = titles
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <section className="card stack">
      <h2>Add tasks to level {level}</h2>
      <label className="field">
        <span>Task titles. Put each task on its own line.</span>
        <textarea
          value={titles}
          onChange={(e) => setTitles(e.target.value)}
          placeholder={"Morning prayer (10 min)\nRead one Psalm"}
        />
      </label>
      <div className="grid-form">
        <label className="field">
          <span>How often</span>
          <RecurrenceSelect value={recurrence} onChange={setRecurrence} />
        </label>
        <label className="field">
          <span>{recurrence === "once" ? "Day" : "First day"}</span>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        {recurrence !== "once" && (
          <label className="field">
            <span>Last day (optional)</span>
            <input
              type="date"
              value={end}
              min={start}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        )}
      </div>
      <p className="help">{HOW_OFTEN_HELP}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={oral}
          onChange={(e) => setOral(e.target.checked)}
        />{" "}
        Oral task (uses a voice note when voice notes are switched on)
      </label>
      <p className="help">
        Starting today adds the task to today&apos;s list, which lowers the
        score of members who have already reported. Starting tomorrow is
        gentler.
      </p>
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy || lines.length === 0 || !start}
          onClick={async () => {
            const rows = lines.map((title, i) => ({
              level,
              title,
              is_oral: oral,
              recurrence,
              start_date: start,
              end_date: recurrence === "once" ? null : end || null,
              sort_order: nextOrder + i,
            }));
            const ok = await run(
              async () => {
                const res = await createClient().from("tasks").insert(rows);
                if (!res.error) await refreshToday();
                return res;
              },
              `${rows.length} task${rows.length > 1 ? "s" : ""} added.`,
            );
            if (ok) setTitles("");
          }}
        >
          Add {lines.length > 1 ? `${lines.length} tasks` : "task"}
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

function EditRow({ task, onDone }: { task: TaskRow; onDone: () => void }) {
  const { run, busy, notice } = useRun();
  const [title, setTitle] = useState(task.title);
  const [oral, setOral] = useState(task.is_oral);
  const [recurrence, setRecurrence] = useState<Recurrence>(task.recurrence);
  const [start, setStart] = useState(task.start_date);
  const [end, setEnd] = useState(task.end_date ?? "");
  const [order, setOrder] = useState(String(task.sort_order));

  return (
    <tr>
      <td colSpan={5}>
        <div className="stack">
          <label className="field">
            <span>Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="grid-form">
            <label className="field">
              <span>How often</span>
              <RecurrenceSelect value={recurrence} onChange={setRecurrence} />
            </label>
            <label className="field">
              <span>{recurrence === "once" ? "Day" : "First day"}</span>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            {recurrence !== "once" && (
              <label className="field">
                <span>Last day</span>
                <input
                  type="date"
                  value={end}
                  min={start}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            )}
            <label className="field">
              <span>Position in the list</span>
              <input
                type="number"
                value={order}
                onChange={(e) => setOrder(e.target.value)}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={oral}
              onChange={(e) => setOral(e.target.checked)}
            />{" "}
            Oral task
          </label>
          <div className="row wrap">
            <button
              className="btn btn-primary"
              disabled={busy || title.trim().length === 0 || !start}
              onClick={async () => {
                const ok = await run(async () => {
                  const res = await createClient()
                    .from("tasks")
                    .update({
                      title: title.trim(),
                      is_oral: oral,
                      recurrence,
                      start_date: start,
                      end_date: recurrence === "once" ? null : end || null,
                      sort_order: Number(order) || 0,
                    })
                    .eq("id", task.id);
                  if (!res.error) await refreshToday();
                  return res;
                }, "Task saved.");
                if (ok) onDone();
              }}
            >
              Save task
            </button>
            <button className="btn" onClick={onDone}>
              Cancel
            </button>
          </div>
          <NoticeBanner notice={notice} />
        </div>
      </td>
    </tr>
  );
}

function TaskLine({
  task,
  editing,
  onEdit,
}: {
  task: TaskRow;
  editing: boolean;
  onEdit: (id: string | null) => void;
}) {
  const { run, busy, notice } = useRun();
  if (editing) return <EditRow task={task} onDone={() => onEdit(null)} />;
  return (
    <tr className={task.archived ? "dim" : undefined}>
      <td>{task.sort_order}</td>
      <td>
        <strong>{task.title}</strong>
        {task.is_oral && (
          <>
            {" "}
            <span className="badge">oral</span>
          </>
        )}
        <NoticeBanner notice={notice} />
      </td>
      <td>{RECURRENCE[task.recurrence]}</td>
      <td>
        {task.recurrence === "once"
          ? `On ${task.start_date}`
          : `${task.start_date}${task.end_date ? ` to ${task.end_date}` : " onwards"}`}
      </td>
      <td>
        <div className="row wrap">
          <button className="btn small" onClick={() => onEdit(task.id)}>
            Edit
          </button>
          <button
            className="btn small"
            disabled={busy}
            onClick={() =>
              run(
                async () => {
                  const res = await createClient()
                    .from("tasks")
                    .update({ archived: !task.archived })
                    .eq("id", task.id);
                  if (!res.error) await refreshToday();
                  return res;
                },
                task.archived
                  ? "Task restored."
                  : "Task archived. Past records are kept.",
              )
            }
          >
            {task.archived ? "Restore" : "Archive"}
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function TaskManager({
  level,
  tasks,
  today,
  tomorrow,
  nextOrder,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="stack">
      <AddTasks level={level} tomorrow={tomorrow} nextOrder={nextOrder} />
      <h2 className="section-title">{LEVEL_NAMES[level]} tasks</h2>
      {tasks.length === 0 ? (
        <div className="card muted">
          No tasks for this level yet. Add the first ones above.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>Task</th>
                <th>Repeats</th>
                <th>Runs</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <TaskLine
                  key={t.id}
                  task={t}
                  editing={editing === t.id}
                  onEdit={setEditing}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="help">
        Today in the community&apos;s time zone is {today}. Archived tasks stop
        appearing from now on, and what members already reported stays in their
        history.
      </p>
    </div>
  );
}
