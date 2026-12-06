"use client";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { NoticeBanner, useRun } from "./useRun";

export interface SettingsRow {
  community_tz: string;
  release_time: string;
  partial_value: number;
  extension_limit: number;
  approval_mode: "manual" | "auto";
  growing_threshold: number;
  review_months: number[];
  review_day: number;
  default_second_reminder: string;
  voice_notes_enabled: boolean;
  voice_max_seconds: number;
  whatsapp_group_url: string | null;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const hhmm = (t: string) => t.slice(0, 5);

export default function SettingsForm({ initial }: { initial: SettingsRow }) {
  const { run, busy, notice, setNotice } = useRun();
  const [s, setS] = useState({
    ...initial,
    release_time: hhmm(initial.release_time),
    default_second_reminder: hhmm(initial.default_second_reminder),
    whatsapp_group_url: initial.whatsapp_group_url ?? "",
  });
  const zones = useMemo(() => {
    const all = Intl.supportedValuesOf("timeZone");
    return all.includes(s.community_tz) ? all : [s.community_tz, ...all];
  }, [s.community_tz]);
  const set = <K extends keyof typeof s>(key: K, value: (typeof s)[K]) =>
    setS((cur) => ({ ...cur, [key]: value }));
  const num = (v: string) => (v === "" ? 0 : Number(v));

  function save() {
    if (s.review_months.length === 0)
      return setNotice({
        ok: false,
        text: "Choose at least one month for level reviews.",
      });
    if (s.partial_value < 0 || s.partial_value > 100)
      return setNotice({
        ok: false,
        text: "The value of a Partial must be between 0 and 100.",
      });
    if (s.growing_threshold < 1 || s.growing_threshold > 100)
      return setNotice({
        ok: false,
        text: "The Growing score must be between 1 and 100.",
      });
    if (s.review_day < 1 || s.review_day > 28)
      return setNotice({
        ok: false,
        text: "The review day must be between 1 and 28.",
      });
    const wa = s.whatsapp_group_url.trim();
    if (wa && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(wa))
      return setNotice({
        ok: false,
        text: "The WhatsApp group link should start with https://chat.whatsapp.com/",
      });
    run(
      () =>
        createClient()
          .from("settings")
          .update({
            ...s,
            whatsapp_group_url: wa || null,
            review_months: [...s.review_months].sort((a, b) => a - b),
            updated_at: new Date().toISOString(),
          })
          .eq("id", true),
      "Settings saved.",
    );
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2>The daily rhythm</h2>
        <div className="grid-form">
          <label className="field">
            <span>Community time zone (used for reviews and reports only)</span>
            <select
              value={s.community_tz}
              onChange={(e) => set("community_tz", e.target.value)}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tasks are released at (each person's own morning)</span>
            <input
              type="time"
              value={s.release_time}
              onChange={(e) => set("release_time", e.target.value)}
            />
          </label>
          <label className="field">
            <span>Second reminder (when the first is during the day)</span>
            <input
              type="time"
              value={s.default_second_reminder}
              onChange={(e) => set("default_second_reminder", e.target.value)}
            />
          </label>
        </div>
        <p className="help">
          Every member gets their tasks at this time in their own time zone, so
          someone in Canada gets them in their morning, not in the middle of
          their night. They have 24 hours from then to report. A new release
          time applies to days that have not started yet.
        </p>
      </section>

      <section className="card stack">
        <h2>Scoring and extra time</h2>
        <div className="grid-form">
          <label className="field">
            <span>A Partial counts as (out of 100)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={s.partial_value}
              onChange={(e) => set("partial_value", num(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Extra-time grants allowed per date</span>
            <input
              type="number"
              min={0}
              value={s.extension_limit}
              onChange={(e) => set("extension_limit", num(e.target.value))}
            />
          </label>
        </div>
        <p className="help">
          Done always counts as 100 and Not done as 0. Each extra-time grant
          adds 24 hours.
        </p>
      </section>

      <section className="card stack">
        <h2>Joining the Academy</h2>
        <label className="field">
          <span>How new members are approved</span>
          <select
            value={s.approval_mode}
            onChange={(e) =>
              set("approval_mode", e.target.value as "manual" | "auto")
            }
          >
            <option value="manual">An admin approves each person</option>
            <option value="auto">
              Automatically, once they verify their email
            </option>
          </select>
        </label>
        <p className="help">
          Automatic approval starts people at level 1 with no mentor or buddy.
          You can assign those afterwards.
        </p>
        <label className="field">
          <span>WhatsApp group link (shown to people while they wait)</span>
          <input
            type="text"
            inputMode="url"
            placeholder="https://chat.whatsapp.com/..."
            value={s.whatsapp_group_url}
            onChange={(e) => set("whatsapp_group_url", e.target.value)}
          />
        </label>
        <p className="help">
          In WhatsApp open the group, tap Invite via link, and paste the link
          here. Leave it empty to hide the button.
        </p>
      </section>

      <section className="card stack">
        <h2>Level reviews</h2>
        <div className="grid-form">
          <label className="field">
            <span>A month counts as Growing from</span>
            <input
              type="number"
              min={1}
              max={100}
              value={s.growing_threshold}
              onChange={(e) => set("growing_threshold", num(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Review day of the month (1 to 28)</span>
            <input
              type="number"
              min={1}
              max={28}
              value={s.review_day}
              onChange={(e) => set("review_day", num(e.target.value))}
            />
          </label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="muted">Months when a review is prepared</legend>
          <div className="months">
            {MONTHS.map((m, i) => (
              <label key={m} className="check">
                <input
                  type="checkbox"
                  checked={s.review_months.includes(i + 1)}
                  onChange={(e) =>
                    set(
                      "review_months",
                      e.target.checked
                        ? [...s.review_months, i + 1]
                        : s.review_months.filter((x) => x !== i + 1),
                    )
                  }
                />
                {m}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="help">
          A member becomes a candidate when they were Growing in at least 2 of
          the 3 months before the review. You approve each promotion.
        </p>
      </section>

      <section className="card stack">
        <h2>Voice notes</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={s.voice_notes_enabled}
            onChange={(e) => set("voice_notes_enabled", e.target.checked)}
          />
          <span>
            Turn voice notes on. Oral tasks then need a recording, and the
            Reflections tab appears.
          </span>
        </label>
        <label className="field" style={{ maxWidth: 260 }}>
          <span>Longest recording (seconds)</span>
          <input
            type="number"
            min={10}
            value={s.voice_max_seconds}
            onChange={(e) => set("voice_max_seconds", num(e.target.value))}
          />
        </label>
        <p className="help">
          Test recording on a real iPhone and a real Android phone before
          turning this on.
        </p>
      </section>

      <div className="row">
        <button className="btn btn-primary" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </div>
  );
}
