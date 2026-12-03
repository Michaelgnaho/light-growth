import PublicFooter from "@/components/public/PublicFooter";
import PublicHeader from "@/components/public/PublicHeader";
import RichText from "@/components/public/RichText";
import { loadContent } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import "../landing.css";

export async function generateMetadata() {
  const { privacy } = await loadContent(["privacy"]);
  return { title: privacy.title };
}

export default async function PrivacyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { privacy, contact } = await loadContent(["privacy", "contact"]);

  return (
    <div className="lp">
      <PublicHeader loggedIn={!!user} />
      <div className="lp-pagehead">
        <div className="lp-wrap">
          <h1>{privacy.title}</h1>
          {privacy.updated && <p className="lp-updated">Last updated {privacy.updated}</p>}
        </div>
      </div>
      <main className="lp-content">
        <div className="lp-wrap">
          <RichText text={privacy.body} />
        </div>
      </main>
      <PublicFooter contact={contact} loggedIn={!!user} />
    </div>
  );
}
