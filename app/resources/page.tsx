import PublicFooter from "@/components/public/PublicFooter";
import PublicHeader from "@/components/public/PublicHeader";
import ResourcesBrowser, { type BookCard, type SermonCard } from "@/components/public/ResourcesBrowser";
import { coverUrl, loadBooks, loadContent, loadSermons, safeUrl } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import "../landing.css";

export const metadata = { title: "My Resources" };

const AUDIO_HOSTS = /(spotify\.com|soundcloud\.com|podcasts\.apple\.com|anchor\.fm|audiomack\.com|mixlr\.com)/i;

export default async function ResourcesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [books, sermons, { contact }] = await Promise.all([loadBooks(), loadSermons(), loadContent(["contact"])]);

  const bookCards: BookCard[] = books.map((b) => ({
    id: b.id,
    title: b.title,
    description: b.description,
    category: b.category,
    cover: coverUrl(b.cover_path),
    members: b.access === "members",
  }));
  const sermonCards: SermonCard[] = sermons
    .map((s) => ({ s, url: safeUrl(s.url) }))
    .filter((x): x is { s: (typeof sermons)[number]; url: string } => !!x.url)
    .map(({ s, url }) => ({
      id: s.id,
      title: s.title,
      date: s.sermon_date,
      speaker: s.speaker,
      description: s.description,
      thumbnail: safeUrl(s.thumbnail_url),
      url,
      series: s.series,
      audio: AUDIO_HOSTS.test(url),
    }));

  return (
    <div className="lp">
      <PublicHeader loggedIn={!!user} current="/resources" />
      <div className="lp-pagehead">
        <div className="lp-wrap">
          <h1>My Resources</h1>
          <p>Books to download and sermons to watch or listen to, shared by Pst. Kiah to help you grow.</p>
        </div>
      </div>
      <main className="lp-content">
        <div className="lp-wrap">
          <ResourcesBrowser books={bookCards} sermons={sermonCards} loggedIn={!!user} />
        </div>
      </main>
      <PublicFooter contact={contact} loggedIn={!!user} />
    </div>
  );
}
