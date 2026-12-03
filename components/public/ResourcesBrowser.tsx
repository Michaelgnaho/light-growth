"use client";
import { useMemo, useState } from "react";
import Link from "next/link";

export interface BookCard {
  id: string;
  title: string;
  description: string;
  category: string | null;
  cover: string | null;
  members: boolean;
}
export interface SermonCard {
  id: string;
  title: string;
  date: string | null;
  speaker: string | null;
  description: string;
  thumbnail: string | null;
  url: string;
  series: string | null;
  audio: boolean;
}

const fmt = (d: string | null) =>
  d ? new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";

/** Spec 4.5: books as cards with search and categories, sermons as cards that open the external link in a new tab. */
export default function ResourcesBrowser({ books, sermons, loggedIn }: { books: BookCard[]; sermons: SermonCard[]; loggedIn: boolean }) {
  const [tab, setTab] = useState<"books" | "sermons">(books.length || !sermons.length ? "books" : "sermons");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");

  const groups = useMemo(() => {
    const list = tab === "books" ? books.map((b) => b.category) : sermons.map((s) => s.series);
    return [...new Set(list.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
  }, [tab, books, sermons]);

  const needle = q.trim().toLowerCase();
  const shownBooks = books.filter((b) => (!group || b.category === group) && (!needle || `${b.title} ${b.description} ${b.category ?? ""}`.toLowerCase().includes(needle)));
  const shownSermons = sermons.filter((s) => (!group || s.series === group) && (!needle || `${s.title} ${s.description} ${s.speaker ?? ""} ${s.series ?? ""}`.toLowerCase().includes(needle)));

  function pick(next: "books" | "sermons") {
    setTab(next);
    setGroup("");
  }

  return (
    <div>
      <div className="lp-tabs" role="tablist" aria-label="Resource type">
        <button role="tab" className="lp-tab" aria-selected={tab === "books"} onClick={() => pick("books")}>
          Books ({books.length})
        </button>
        <button role="tab" className="lp-tab" aria-selected={tab === "sermons"} onClick={() => pick("sermons")}>
          Sermons ({sermons.length})
        </button>
      </div>

      <div className="lp-filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "books" ? "Search books" : "Search sermons"} aria-label="Search" />
        {groups.length > 0 && (
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={tab === "books" ? "Category" : "Series"}>
            <option value="">{tab === "books" ? "All categories" : "All series"}</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === "books" ? (
        shownBooks.length === 0 ? (
          <div className="lp-empty">{books.length === 0 ? "Books will be added here soon." : "No books match your search."}</div>
        ) : (
          <div className="lp-books">
            {shownBooks.map((b) => (
              <article key={b.id} className="lp-book">
                {b.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="lp-cover" src={b.cover} alt={`Cover of ${b.title}`} loading="lazy" />
                ) : (
                  <div className="lp-cover lp-cover-ph" aria-hidden="true">
                    {b.title}
                  </div>
                )}
                <div className="lp-book-body">
                  <div className="lp-chip-row">
                    {b.category && <span className="lp-tag">{b.category}</span>}
                    {b.members && <span className="lp-tag members">Members</span>}
                  </div>
                  <h3>{b.title}</h3>
                  {b.description && <p>{b.description}</p>}
                  {b.members && !loggedIn ? (
                    <Link className="lp-btn lp-btn-outline lp-btn-sm lp-btn-block" href="/login?next=/resources">
                      Log in to download
                    </Link>
                  ) : (
                    <a className="lp-btn lp-btn-dark lp-btn-sm lp-btn-block" href={`/api/resources/${b.id}/download`}>
                      Download PDF
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      ) : shownSermons.length === 0 ? (
        <div className="lp-empty">{sermons.length === 0 ? "Sermon links will be added here soon." : "No sermons match your search."}</div>
      ) : (
        <div className="lp-sermons">
          {shownSermons.map((s) => (
            <article key={s.id} className="lp-sermon">
              {s.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.thumbnail} alt="" loading="lazy" />
              ) : (
                <div className="lp-thumb-ph" aria-hidden="true" />
              )}
              <div>
                <h3>{s.title}</h3>
                <div className="lp-meta">
                  {[fmt(s.date), s.speaker, s.series].filter(Boolean).join(" · ")}
                </div>
                {s.description && <p>{s.description}</p>}
                <a className="lp-btn lp-btn-dark lp-btn-sm" href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.audio ? "Listen" : "Watch"}
                  <span className="sr-only"> {s.title} (opens in a new tab)</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
