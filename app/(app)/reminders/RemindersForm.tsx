"use client";
import { useState } from "react";
import InstallButton from "@/components/InstallButton";
import SignOutButton from "@/components/SignOutButton";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

const TIMES = Array.from(
  { length: 48 },
  (_, i) =>
    `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
);

// Same rule as the database: 9:00 pm, or 7:00 am if the chosen time is between 6:00 pm and 4:59 am.
export function secondReminder(time: string): string {
  const [h] = time.split(":").map(Number);
  return h >= 18 || h < 5 ? "7:00 am" : "9:00 pm";
}

export default function RemindersForm({ profile }: { profile: Profile }) {
  const [time, setTime] = useState(profile.reminder_time.slice(0, 5));
  const [email, setEmail] = useState(profile.notify_email);
  const [tasks, setTasks] = useState(profile.notify_tasks);
  const [buddy, setBuddy] = useState(profile.notify_buddy);
  const [mentor, setMentor] = useState(profile.notify_mentor);
  const [admin, setAdmin] = useState(profile.notify_admin);
  const [msg, setMsg] = useState<string | null>(null);

  const isMember = profile.roles.includes("member");
  const isMentor = profile.roles.includes("mentor");
  const isAdmin = profile.roles.includes("admin");

  async function save() {
    setMsg(null);
    const { error } = await createClient()
      .from("profiles")
      .update({
        reminder_time: time,
        notify_email: email,
        notify_tasks: tasks,
        notify_buddy: buddy,
        notify_mentor: mentor,
        notify_admin: admin,
      })
      .eq("id", profile.id);
    setMsg(error ? error.message : "Saved.");
  }

  return (
    <div className="stack">
      <h1>Reminders and emails</h1>
      <div className="card stack">
        {isMember && (
          <>
            <label className="field">
              <span>Your reminder time ({profile.time_zone})</span>
              <select value={time} onChange={(e) => setTime(e.target.value)}>
                {TIMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Your second reminder: <strong>{secondReminder(time)}</strong>,
              every day.
            </p>
          </>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={email}
            onChange={(e) => setEmail(e.target.checked)}
          />
          <span>
            <strong>Send me emails</strong>
            <br />
            <span className="muted">
              Turn this off to stop all emails from the Academy.
            </span>
          </span>
        </label>
        <div className="stack" style={{ opacity: email ? 1 : 0.5 }}>
          <h3>Tell me when</h3>
          {isMember && (
            <label className="check">
              <input
                type="checkbox"
                disabled={!email}
                checked={tasks}
                onChange={(e) => setTasks(e.target.checked)}
              />
              <span>My tasks for the day are ready</span>
            </label>
          )}
          {isMember && (
            <label className="check">
              <input
                type="checkbox"
                disabled={!email}
                checked={buddy}
                onChange={(e) => setBuddy(e.target.checked)}
              />
              <span>My buddy reports on a task</span>
            </label>
          )}
          {isMentor && (
            <label className="check">
              <input
                type="checkbox"
                disabled={!email}
                checked={mentor}
                onChange={(e) => setMentor(e.target.checked)}
              />
              <span>
                One of my members has reported on all of the day&apos;s tasks
              </span>
            </label>
          )}
          {isAdmin && (
            <label className="check">
              <input
                type="checkbox"
                disabled={!email}
                checked={admin}
                onChange={(e) => setAdmin(e.target.checked)}
              />
              <span>
                Admin news: new sign-ups, level reviews ready, red alerts
              </span>
            </label>
          )}
        </div>
        <button className="btn btn-primary" onClick={save}>
          Save
        </button>
        {msg && (
          <div className="banner" role="status">
            {msg}
          </div>
        )}
      </div>
      <section className="card stack" aria-labelledby="install-title">
        <h2 id="install-title">Install on this device</h2>
        <p className="muted">
          Add Light Growth Academy to your home screen so your tasks and reminders are one tap away.
        </p>
        <InstallButton showInstalled fullWidth />
      </section>
      <SignOutButton />
    </div>
  );
}
