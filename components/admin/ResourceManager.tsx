"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/image";
import { coverUrl, type Book, type Sermon } from "@/lib/content-types";
import ImageField from "./ImageField";
import { NoticeBanner, useRun } from "./useRun";

const MAX_PDF = 50 * 1024 * 1024;

type AdminBook = Book & { file_path: string };

async function reorder(table: "books" | "sermons", ids: string[]) {
  const supabase = createClient();
  const results = await Promise.all(ids.map((id, i) => supabase.from(table).update({ sort_order: i + 1 }).eq("id", id)));
  return { error: results.find((r) => r.error)?.error ?? null };
}

function move<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

// ---------------------------------------------------------------------------------------------- books
function BookForm({ initial, nextOrder, onDone }: { initial: AdminBook | null; nextOrder: number; onDone: () => void }) {
  const { run, busy, notice, setNotice } = useRun();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [access, setAccess] = useState<"public" | "members">(initial?.access ?? "members");
  const [visible, setVisible] = useState(initial?.visible ?? true);
  const [pdf, setPdf] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);

  async function submit() {
    const supabase = createClient();
    if (!initial && !pdf) return setNotice({ ok: false, text: "Choose the PDF to upload." });
    if (pdf && (pdf.type !== "application/pdf" || pdf.size > MAX_PDF)) return setNotice({ ok: false, text: "The book must be a PDF of 50 MB or less." });

    const ok = await run(async () => {
      let file_path = initial?.file_path ?? "";
      let cover_path: string | null = removeCover ? null : initial?.cover_path ?? null;
      const stale: { bucket: string; path: string }[] = [];

      if (pdf) {
        const path = `books/${crypto.randomUUID()}.pdf`;
        const up = await supabase.storage.from("resource-files").upload(path, pdf, { contentType: "application/pdf" });
        if (up.error) return { error: up.error };
        if (initial?.file_path) stale.push({ bucket: "resource-files", path: initial.file_path });
        file_path = path;
      }
      if (cover) {
        try {
          const up = await uploadImage("resource-covers", "covers", cover, 900);
          if (initial?.cover_path) stale.push({ bucket: "resource-covers", path: initial.cover_path });
          cover_path = up.path;
        } catch (e) {
          return { error: { message: e instanceof Error ? e.message : "Cover upload failed" } };
        }
      } else if (removeCover && initial?.cover_path) {
        stale.push({ bucket: "resource-covers", path: initial.cover_path });
      }

      const row = { title: title.trim(), description: description.trim(), category: category.trim() || null, access, visible, file_path, cover_path };
      const res = initial ? await supabase.from("books").update(row).eq("id", initial.id) : await supabase.from("books").insert({ ...row, sort_order: nextOrder });
      if (!res.error) for (const s of stale) await supabase.storage.from(s.bucket).remove([s.path]);
      return res;
    }, initial ? "Book updated." : "Book added.");
    if (ok) onDone();
  }

  return (
    <section className="card stack">
      <h3>{initial ? "Edit book" : "Add a book"}</h3>
      <label className="field"><span>Title</span><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Short description</span><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      <div className="grid-form">
        <label className="field"><span>Category (optional)</span><input type="text" value={category} onChange={(e) => setCategory(e.target.value)} /></label>
        <label className="field">
          <span>Who can download</span>
          <select value={access} onChange={(e) => setAccess(e.target.value as "public" | "members")}>
            <option value="members">Members only (must log in)</option>
            <option value="public">Public (anyone)</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>{initial ? "Replace the PDF (optional)" : "PDF file"}</span>
        <input type="file" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
        <p className="help">PDF only, 50 MB at most.{initial ? " Leave empty to keep the current file." : ""}</p>
      </label>
      <label className="field">
        <span>{initial?.cover_path ? "Replace the cover (optional)" : "Cover image (optional)"}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        <p className="help">A portrait picture works best (3:4). Big photos are shrunk for you.</p>
      </label>
      {initial?.cover_path && !cover && (
        <label className="check"><input type="checkbox" checked={removeCover} onChange={(e) => setRemoveCover(e.target.checked)} /><span>Remove the current cover</span></label>
      )}
      <label className="check"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /><span>Show on the website</span></label>
      <div className="row wrap">
        <button className="btn btn-primary" disabled={busy || !title.trim()} onClick={submit}>{busy ? "Uploading…" : initial ? "Save changes" : "Add book"}</button>
        <button className="btn" disabled={busy} onClick={onDone}>Cancel</button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

function Books({ books }: { books: AdminBook[] }) {
  const { run, busy, notice } = useRun();
  const [editing, setEditing] = useState<AdminBook | "new" | null>(null);
  const nextOrder = books.reduce((m, b) => Math.max(m, b.sort_order), 0) + 1;

  return (
    <section className="stack">
      <div className="page-head">
        <h2>Books (PDF downloads)</h2>
        {!editing && <button className="btn btn-primary" onClick={() => setEditing("new")}>Add a book</button>}
      </div>
      {editing && <BookForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} nextOrder={nextOrder} onDone={() => setEditing(null)} />}
      <NoticeBanner notice={notice} />
      {books.length === 0 ? (
        <div className="card muted">No books yet. Add the first one.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Book</th><th>Access</th><th>Downloads</th><th>Order</th><th /></tr></thead>
            <tbody>
              {books.map((b, i) => {
                const cv = coverUrl(b.cover_path);
                return (
                  <tr key={b.id} className={b.visible ? undefined : "dim"}>
                    <td>
                      <div className="row">
                        {cv ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cv} alt="" style={{ width: 40, height: 54, objectFit: "cover", borderRadius: 6 }} />
                        ) : (
                          <div style={{ width: 40, height: 54, borderRadius: 6, background: "var(--surface-2)" }} />
                        )}
                        <div>
                          <strong>{b.title}</strong>
                          <div className="muted">{[b.category, b.visible ? null : "Hidden"].filter(Boolean).join(" · ")}</div>
                        </div>
                      </div>
                    </td>
                    <td>{b.access === "public" ? "Public" : "Members"}</td>
                    <td>{b.download_count}</td>
                    <td>
                      <div className="row">
                        <button className="btn small" aria-label={`Move ${b.title} up`} disabled={busy || i === 0} onClick={() => run(() => reorder("books", move(books, i, i - 1).map((x) => x.id)), "Order saved.")}>↑</button>
                        <button className="btn small" aria-label={`Move ${b.title} down`} disabled={busy || i === books.length - 1} onClick={() => run(() => reorder("books", move(books, i, i + 1).map((x) => x.id)), "Order saved.")}>↓</button>
                      </div>
                    </td>
                    <td>
                      <div className="row wrap">
                        <button className="btn small" onClick={() => setEditing(b)}>Edit</button>
                        <button className="btn small" disabled={busy} onClick={() => run(async () => createClient().from("books").update({ visible: !b.visible }).eq("id", b.id), b.visible ? "Book hidden." : "Book shown.")}>{b.visible ? "Hide" : "Show"}</button>
                        <button
                          className="btn small danger"
                          disabled={busy}
                          onClick={() => {
                            if (!window.confirm(`Delete “${b.title}” for good? The PDF is removed too.`)) return;
                            run(async () => {
                              const supabase = createClient();
                              const res = await supabase.from("books").delete().eq("id", b.id);
                              if (!res.error) {
                                await supabase.storage.from("resource-files").remove([b.file_path]);
                                if (b.cover_path) await supabase.storage.from("resource-covers").remove([b.cover_path]);
                              }
                              return res;
                            }, "Book deleted.");
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------------------------------------------------- sermons
function SermonForm({ initial, nextOrder, onDone }: { initial: Sermon | null; nextOrder: number; onDone: () => void }) {
  const { run, busy, notice, setNotice } = useRun();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [date, setDate] = useState(initial?.sermon_date ?? "");
  const [speaker, setSpeaker] = useState(initial?.speaker ?? "");
  const [series, setSeries] = useState(initial?.series ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [thumb, setThumb] = useState(initial?.thumbnail_url ?? "");
  const [visible, setVisible] = useState(initial?.visible ?? true);

  async function submit() {
    if (!/^https?:\/\//i.test(url.trim())) return setNotice({ ok: false, text: "The link must start with https://" });
    const row = { title: title.trim(), url: url.trim(), sermon_date: date || null, speaker: speaker.trim() || null, series: series.trim() || null, description: description.trim(), thumbnail_url: thumb || null, visible };
    const ok = await run(async () => {
      const supabase = createClient();
      return initial ? supabase.from("sermons").update(row).eq("id", initial.id) : supabase.from("sermons").insert({ ...row, sort_order: nextOrder });
    }, initial ? "Sermon updated." : "Sermon added.");
    if (ok) onDone();
  }

  return (
    <section className="card stack">
      <h3>{initial ? "Edit sermon" : "Add a sermon link"}</h3>
      <label className="field"><span>Title</span><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Link (YouTube, Spotify, Facebook or a church site)</span><input type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></label>
      <div className="grid-form">
        <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Speaker</span><input type="text" value={speaker} onChange={(e) => setSpeaker(e.target.value)} /></label>
        <label className="field"><span>Series (optional)</span><input type="text" value={series} onChange={(e) => setSeries(e.target.value)} /></label>
      </div>
      <label className="field"><span>Short description</span><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      <ImageField label="Thumbnail (optional)" folder="sermons" value={thumb} onChange={setThumb} />
      <label className="check"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /><span>Show on the website</span></label>
      <div className="row wrap">
        <button className="btn btn-primary" disabled={busy || !title.trim() || !url.trim()} onClick={submit}>{initial ? "Save changes" : "Add sermon"}</button>
        <button className="btn" disabled={busy} onClick={onDone}>Cancel</button>
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

type LinkState = { ok: boolean; text: string };

function Sermons({ sermons }: { sermons: Sermon[] }) {
  const { run, busy, notice } = useRun();
  const [editing, setEditing] = useState<Sermon | "new" | null>(null);
  const [checks, setChecks] = useState<Record<string, LinkState>>({});
  const [checking, setChecking] = useState(false);
  const nextOrder = sermons.reduce((m, s) => Math.max(m, s.sort_order), 0) + 1;

  async function checkAll() {
    setChecking(true);
    setChecks({});
    for (const s of sermons) {
      let state: LinkState;
      try {
        const res = await fetch("/api/admin/check-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: s.url }) });
        const j = (await res.json()) as { ok?: boolean; status?: number; error?: string };
        state = j.ok ? { ok: true, text: "Link works" } : { ok: false, text: j.error ?? `May be broken (status ${j.status ?? "?"})` };
      } catch {
        state = { ok: false, text: "Could not check" };
      }
      setChecks((c) => ({ ...c, [s.id]: state }));
    }
    setChecking(false);
  }

  return (
    <section className="stack">
      <div className="page-head">
        <h2>Sermons (links)</h2>
        <div className="row wrap">
          {sermons.length > 0 && <button className="btn" disabled={checking} onClick={checkAll}>{checking ? "Checking…" : "Check all links"}</button>}
          {!editing && <button className="btn btn-primary" onClick={() => setEditing("new")}>Add a sermon</button>}
        </div>
      </div>
      {editing && <SermonForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} nextOrder={nextOrder} onDone={() => setEditing(null)} />}
      <NoticeBanner notice={notice} />
      {sermons.length === 0 ? (
        <div className="card muted">No sermon links yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Sermon</th><th>Link</th><th>Order</th><th /></tr></thead>
            <tbody>
              {sermons.map((s, i) => (
                <tr key={s.id} className={s.visible ? undefined : "dim"}>
                  <td>
                    <strong>{s.title}</strong>
                    <div className="muted">{[s.sermon_date, s.speaker, s.series, s.visible ? null : "Hidden"].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>
                    <a href={s.url} target="_blank" rel="noopener noreferrer">Open link</a>
                    {checks[s.id] && <div className={checks[s.id].ok ? "muted" : "grade-not"} role="status">{checks[s.id].ok ? "✓ " : "⚠ "}{checks[s.id].text}</div>}
                  </td>
                  <td>
                    <div className="row">
                      <button className="btn small" aria-label={`Move ${s.title} up`} disabled={busy || i === 0} onClick={() => run(() => reorder("sermons", move(sermons, i, i - 1).map((x) => x.id)), "Order saved.")}>↑</button>
                      <button className="btn small" aria-label={`Move ${s.title} down`} disabled={busy || i === sermons.length - 1} onClick={() => run(() => reorder("sermons", move(sermons, i, i + 1).map((x) => x.id)), "Order saved.")}>↓</button>
                    </div>
                  </td>
                  <td>
                    <div className="row wrap">
                      <button className="btn small" onClick={() => setEditing(s)}>Edit</button>
                      <button className="btn small" disabled={busy} onClick={() => run(async () => createClient().from("sermons").update({ visible: !s.visible }).eq("id", s.id), s.visible ? "Sermon hidden." : "Sermon shown.")}>{s.visible ? "Hide" : "Show"}</button>
                      <button className="btn small danger" disabled={busy} onClick={() => window.confirm(`Remove “${s.title}”?`) && run(async () => createClient().from("sermons").delete().eq("id", s.id), "Sermon removed.")}>Remove</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function ResourceManager({ books, sermons }: { books: AdminBook[]; sermons: Sermon[] }) {
  return (
    <div className="stack">
      <Books books={books} />
      <Sermons sermons={sermons} />
    </div>
  );
}
