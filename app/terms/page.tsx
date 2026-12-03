import PublicFooter from "@/components/public/PublicFooter";
import PublicHeader from "@/components/public/PublicHeader";
import RichText from "@/components/public/RichText";
import { loadContent } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import "../landing.css";

export async function generateMetadata() {
  const { terms } = await loadContent(["terms"]);
  return { title: terms.title };
}

export default async function TermsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { terms, contact } = await loadContent(["terms", "contact"]);

  return (
    <div className="lp">
      <PublicHeader loggedIn={!!user} />
      <div className="lp-pagehead">
        <div className="lp-wrap">
          <h1>{terms.title}</h1>
          {terms.updated && <p className="lp-updated">Last updated {terms.updated}</p>}
        </div>
      </div>
      <main className="lp-content">
        <div className="lp-wrap">
          <RichText text={terms.body} />
        </div>
      </main>
      <PublicFooter contact={contact} loggedIn={!!user} />
    </div>
  );
}
