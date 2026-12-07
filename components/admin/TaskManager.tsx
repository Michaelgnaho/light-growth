"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LEVEL_NAMES, type TaskRow } from "@/lib/admin-types";
import { safeUrl, linkKind } from "@/lib/task-links";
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

const LINK_HELP =
  "A Bible reading, a YouTube video or any web page. Members see it as a button on the task. Start it with https://";

/** "Read Psalm 23 | https://… | Read it" gives that one task its own link (and button text). */
function parseLine(line: string, shared: { url: string; label: string }) {
  const [title, url, label] = line.split("|").map((x) => x.trim());
  const link = (url || shared.url).trim();
  return {
    title,
    link_url: link || null,
    link_label: link ? label || shared.label.trim() || null : null,
    bad: link !== "" && !safeUrl(link),
  };
}

// Tasks that change today's list are refreshed straight away; otherwise the 5-minute check does it.
async function refreshToday() {
  await createClient().rpc("admin_resync_day");
}

function AddTasks({
  level,
  today,
  tomorrow,
  nextOrder,
}: Pick<Props, "level" | "today" | "tomorrow" | "nextOrder">) {
  const { run, busy, notice } = useRun();
  const [titles, setTitles] = useState("");
  const [oral, setOral] = useState(false);
  const [recurrence, setRecurrence] = useState<Recurrence>("daily");
  const [start, setStart] = useState(tomorrow);
  const [end, setEnd] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");

  const lines = titles
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed = lines.map((l) =>
    parseLine(l, { url: linkUrl, label: linkLabel }),
  );
  const badLink =
    parsed.some((p) => p.bad) || (linkUrl.trim() !== "" && !safeUrl(linkUrl));

  return (
    <section className="card stack">
      <h2>Add tasks to level {level}</h2>
      <label className="field">
        <span>Task titles. Put each task on its own line.</span>
        <textarea
          value={titles}
          onChange={(e) => setTitles(e.target.value)}
          placeholder={
            "Morning prayer (10 min)\nRead Psalm 23 | https://www.bible.com/bible/111/PSA.23.NIV"
          }
        />
        <span className="help">
          To give one task its own link, type it after a | on the same line.
        </span>
      </label>
      <div className="grid-form">
        <label className="field">
          <span>Link for these tasks (optional)</span>
          <input
            type="url"
            inputMode="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
          />
          <span className="help">{LINK_HELP}</span>
        </label>
        <label className="field">
          <span>Button text (optional)</span>
          <input
            type="text"
            maxLength={60}
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Read the passage / Watch the video"
          />
        </label>
      </div>
      {badLink && (
        <div className="banner error" role="alert">
          A link must start with https:// or http://
        </div>
      )}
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
      {start > today && (
        <div className="banner" role="status">
          <strong>
            These tasks start on {start}, so Level {level} members will not see
            them today.
          </strong>{" "}
          If nothing else is scheduled for Level {level} today, they will see no
          new tasks until then.{" "}
          <button
            type="button"
            className="btn small"
            onClick={() => setStart(today)}
          >
            Start today instead
          </button>
        </div>
      )}
      {recurrence !== "daily" && recurrence !== "once" && (
        <p className="help">
          &quot;{RECURRENCE[recurrence]}&quot; tasks appear only on that day
          each cycle. On the other days Level {level} has nothing, unless you
          also add &quot;Every day&quot; tasks.
        </p>
      )}
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy || lines.length === 0 || !start || badLink}
          onClick={async () => {
            const rows = parsed.map(({ title, link_url, link_label }, i) => ({
              level,
              title,
              link_url,
              link_label,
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
              `${rows.length} task${rows.length > 1 ? "s" : ""} added.${start > today ? ` They start on ${start}, not today.` : " Members will see them within a few minutes."}`,
            );
            if (ok) {
              setTitles("");
              setLinkUrl("");
              setLinkLabel("");
            }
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
  const [linkUrl, setLinkUrl] = useState(task.link_url ?? "");
  const [linkLabel, setLinkLabel] = useState(task.link_label ?? "");
  const badLink = linkUrl.trim() !== "" && !safeUrl(linkUrl);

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
          <div className="grid-form">
            <label className="field">
              <span>Link (optional)</span>
              <input
                type="url"
                inputMode="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://…"
              />
              <span className="help">{LINK_HELP}</span>
            </label>
            <label className="field">
              <span>Button text (optional)</span>
              <input
                type="text"
                maxLength={60}
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
              />
            </label>
          </div>
          {badLink && (
            <div className="banner error" role="alert">
              A link must start with https:// or http://
            </div>
          )}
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
              disabled={busy || title.trim().length === 0 || !start || badLink}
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
                      link_url: linkUrl.trim() || null,
                      link_label: linkUrl.trim()
                        ? linkLabel.trim() || null
                        : null,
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
        {safeUrl(task.link_url) && (
          <div className="muted">
            {linkKind(task.link_url as string) === "video"
              ? "▶"
              : linkKind(task.link_url as string) === "bible"
                ? "📖"
                : "↗"}{" "}
            <a
              href={safeUrl(task.link_url) as string}
              target="_blank"
              rel="noopener noreferrer"
            >
              {task.link_label || task.link_url}
            </a>
          </div>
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
      <AddTasks
        level={level}
        today={today}
        tomorrow={tomorrow}
        nextOrder={nextOrder}
      />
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
