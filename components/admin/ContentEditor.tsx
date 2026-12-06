"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  AboutContent,
  ContactContent,
  HomeContent,
  LegalContent,
  LevelInfo,
} from "@/lib/content-types";
import ImageField from "./ImageField";
import { NoticeBanner, useRun } from "./useRun";

type Key = "home" | "about" | "contact" | "privacy" | "terms";

function useSave(key: Key) {
  const { run, busy, notice } = useRun();
  const save = async (content: object) => {
    const { data } = await createClient().auth.getUser();
    return run(
      async () =>
        createClient()
          .from("page_content")
          .upsert({
            key,
            content,
            updated_by: data.user?.id ?? null,
            updated_at: new Date().toISOString(),
          }),
      "Saved. The public page is updated.",
    );
  };
  return { save, busy, notice };
}

function Text({
  label,
  value,
  onChange,
  help,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  help?: string;
  type?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <p className="help">{help}</p>}
    </label>
  );
}
function Area({
  label,
  value,
  onChange,
  help,
  rows = 8,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  help?: string;
  rows?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
      />
      {help && <p className="help">{help}</p>}
    </label>
  );
}

const WRITING_HELP =
  "Leave a blank line between paragraphs. Start a line with “## ” for a heading, or “- ” for a bullet. Put **two stars** around words to make them bold. For a table, write each row as “| one | two | three |” (the first row is the heading) and put a line of “|---|” under it.";

export function HomeForm({ initial }: { initial: HomeContent }) {
  const [v, setV] = useState(initial);
  const { save, busy, notice } = useSave("home");
  return (
    <section className="card stack">
      <h2>Homepage text</h2>
      <Text
        label="Headline"
        value={v.headline}
        onChange={(headline) => setV({ ...v, headline })}
        help="The second sentence is shown highlighted in gold."
      />
      <Area
        label="One line describing the Academy"
        value={v.lead}
        onChange={(lead) => setV({ ...v, lead })}
        rows={3}
      />
      <Text
        label="“What is the Academy” heading"
        value={v.what_title}
        onChange={(what_title) => setV({ ...v, what_title })}
      />
      <Area
        label="“What is the Academy” text"
        value={v.what_text}
        onChange={(what_text) => setV({ ...v, what_text })}
        help={WRITING_HELP}
      />
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => save(v)}
        >
          Save homepage
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export function LevelsForm({ initial }: { initial: LevelInfo[] }) {
  const [rows, setRows] = useState(initial);
  const { run, busy, notice } = useRun();
  return (
    <section className="card stack">
      <h2>The four levels</h2>
      <p className="muted">Shown on the homepage and the registration flow.</p>
      {rows.map((r, i) => (
        <div key={r.level} className="grid-form">
          <Text
            label={`Level ${r.level} name`}
            value={r.name}
            onChange={(name) =>
              setRows(rows.map((x, j) => (j === i ? { ...x, name } : x)))
            }
          />
          <Area
            label="Description"
            rows={3}
            value={r.description}
            onChange={(description) =>
              setRows(rows.map((x, j) => (j === i ? { ...x, description } : x)))
            }
          />
        </div>
      ))}
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy || rows.some((r) => !r.name.trim())}
          onClick={() =>
            run(
              async () =>
                createClient()
                  .from("levels")
                  .upsert(
                    rows.map((r) => ({
                      level: r.level,
                      name: r.name.trim(),
                      description: r.description.trim(),
                    })),
                  ),
              "Levels saved.",
            )
          }
        >
          Save levels
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export function AboutForm({ initial }: { initial: AboutContent }) {
  const [v, setV] = useState(initial);
  const { save, busy, notice } = useSave("about");
  return (
    <section className="card stack">
      <h2>Meet Pst. Kiah</h2>
      <Text
        label="Page heading"
        value={v.heading}
        onChange={(heading) => setV({ ...v, heading })}
      />
      <Text
        label="Short line under the heading"
        value={v.tagline}
        onChange={(tagline) => setV({ ...v, tagline })}
      />
      <ImageField
        label="Profile photo"
        folder="about"
        value={v.photo_url}
        onChange={(photo_url) => setV({ ...v, photo_url })}
        help="A portrait works best. Big photos are shrunk for you."
      />
      <Area
        label="About me (story, calling, ministry journey, vision)"
        rows={14}
        value={v.body}
        onChange={(body) => setV({ ...v, body })}
        help={WRITING_HELP}
      />
      <Area
        label="Quote or scripture (optional)"
        rows={3}
        value={v.quote}
        onChange={(quote) => setV({ ...v, quote })}
      />
      <Text
        label="Who said it, or the reference (optional)"
        value={v.quote_by}
        onChange={(quote_by) => setV({ ...v, quote_by })}
      />
      <Text
        label="Video link (optional)"
        value={v.video_url}
        onChange={(video_url) => setV({ ...v, video_url })}
        help="A YouTube or Vimeo link plays on the page. Any other link shows a Watch button."
      />
      <div className="stack">
        <strong>Gallery (optional)</strong>
        <div className="row wrap">
          {v.gallery.map((g, i) => (
            <div key={g} style={{ position: "relative" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={g}
                alt=""
                style={{
                  width: 84,
                  height: 84,
                  objectFit: "cover",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                }}
              />
              <button
                type="button"
                className="btn small danger"
                aria-label="Remove photo"
                onClick={() =>
                  setV({ ...v, gallery: v.gallery.filter((_, j) => j !== i) })
                }
                style={{
                  position: "absolute",
                  top: 2,
                  right: 2,
                  minHeight: 28,
                  padding: "0 .45rem",
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {v.gallery.length < 12 && (
          <ImageField
            label="Add a photo"
            folder="gallery"
            value=""
            onChange={(url) =>
              url && setV({ ...v, gallery: [...v.gallery, url] })
            }
          />
        )}
      </div>
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => save(v)}
        >
          Save this page
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export function ContactForm({ initial }: { initial: ContactContent }) {
  const [v, setV] = useState(initial);
  const { save, busy, notice } = useSave("contact");
  const set = (k: keyof ContactContent) => (x: string) =>
    setV({ ...v, [k]: x });
  return (
    <section className="card stack">
      <h2>Contact details and social links</h2>
      <p className="muted">
        Shown in the footer of every public page. Leave a box empty to hide it.
      </p>
      <div className="grid-form">
        <Text
          label="Email"
          type="email"
          value={v.email}
          onChange={set("email")}
        />
        <Text label="Phone" value={v.phone} onChange={set("phone")} />
        <Text
          label="WhatsApp number (with country code)"
          value={v.whatsapp}
          onChange={set("whatsapp")}
        />
      </div>
      <Text label="Address" value={v.address} onChange={set("address")} />
      <div className="grid-form">
        <Text
          label="Facebook link"
          value={v.facebook}
          onChange={set("facebook")}
        />
        <Text
          label="Instagram link"
          value={v.instagram}
          onChange={set("instagram")}
        />
        <Text
          label="YouTube link"
          value={v.youtube}
          onChange={set("youtube")}
        />
        <Text label="X (Twitter) link" value={v.x} onChange={set("x")} />
        <Text label="TikTok link" value={v.tiktok} onChange={set("tiktok")} />
      </div>
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => save(v)}
        >
          Save contact details
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

export function LegalForm({
  pageKey,
  initial,
  path,
}: {
  pageKey: "privacy" | "terms";
  initial: LegalContent;
  path: string;
}) {
  const [v, setV] = useState(initial);
  const { save, busy, notice } = useSave(pageKey);
  return (
    <section className="card stack">
      <h2>{pageKey === "privacy" ? "Privacy Policy" : "Terms of Use"}</h2>
      <p className="muted">
        Public address:{" "}
        <a href={path} target="_blank" rel="noopener noreferrer">
          {path}
        </a>
        . The wording must be reviewed by a qualified person before launch.
      </p>
      <Text
        label="Title"
        value={v.title}
        onChange={(title) => setV({ ...v, title })}
      />
      <Text
        label="Last updated (shown on the page)"
        value={v.updated}
        onChange={(updated) => setV({ ...v, updated })}
        help="For example: 2 December 2026. If you change the meaning of the policy, also raise POLICY_VERSION in lib/consts.ts so new consents are recorded against it."
      />
      <Area
        label="Text"
        rows={28}
        value={v.body}
        onChange={(body) => setV({ ...v, body })}
        help={WRITING_HELP}
      />
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => save(v)}
        >
          Save
        </button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}
