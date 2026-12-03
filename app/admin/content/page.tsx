import { AboutForm, ContactForm, HomeForm, LegalForm, LevelsForm } from "@/components/admin/ContentEditor";
import { loadContent, loadLevels } from "@/lib/content";

export const metadata = { title: "Content" };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "home" } = await searchParams;
  const [c, levels] = await Promise.all([loadContent(["home", "about", "contact", "privacy", "terms"]), loadLevels()]);
  const tabs = [
    { id: "home", label: "Homepage" },
    { id: "levels", label: "Levels" },
    { id: "about", label: "Meet Pst. Kiah" },
    { id: "contact", label: "Contact and social" },
    { id: "privacy", label: "Privacy" },
    { id: "terms", label: "Terms" },
  ];
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Website content</h1>
          <p className="muted">Edit the public pages. Changes show straight away, no developer needed.</p>
        </div>
      </div>
      <nav className="filters" aria-label="Pages">
        {tabs.map((t) => (
          <a key={t.id} className="pill" aria-current={tab === t.id} href={`/admin/content?tab=${t.id}`}>
            {t.label}
          </a>
        ))}
      </nav>
      {tab === "home" && <HomeForm initial={c.home} />}
      {tab === "levels" && <LevelsForm initial={levels} />}
      {tab === "about" && <AboutForm initial={c.about} />}
      {tab === "contact" && <ContactForm initial={c.contact} />}
      {tab === "privacy" && <LegalForm pageKey="privacy" initial={c.privacy} path="/privacy" />}
      {tab === "terms" && <LegalForm pageKey="terms" initial={c.terms} path="/terms" />}
    </div>
  );
}
