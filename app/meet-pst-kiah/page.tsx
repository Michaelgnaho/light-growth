import Link from "next/link";
import PublicFooter from "@/components/public/PublicFooter";
import PublicHeader from "@/components/public/PublicHeader";
import RichText from "@/components/public/RichText";
import { embedUrl, loadContent, safeUrl } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import "../landing.css";

export const metadata = { title: "Meet Pst. Kiah" };

export default async function MeetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { about, contact } = await loadContent(["about", "contact"]);
  const video = embedUrl(about.video_url);
  const videoLink = !video ? safeUrl(about.video_url) : null;
  const gallery = about.gallery.map((u) => safeUrl(u)).filter((u): u is string => !!u);
  const photo = safeUrl(about.photo_url);

  return (
    <div className="lp">
      <PublicHeader loggedIn={!!user} current="/meet-pst-kiah" />
      <div className="lp-pagehead">
        <div className="lp-wrap">
          <h1>{about.heading}</h1>
          {about.tagline && <p>{about.tagline}</p>}
        </div>
      </div>

      <main className="lp-content">
        <div className="lp-wrap">
          <div className="lp-about">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="lp-portrait" src={photo} alt={about.heading} />
            ) : (
              <div className="lp-portrait lp-portrait-ph" role="img" aria-label="Photo of Pst. Kiah to be added">
                Photo coming soon
              </div>
            )}
            <div>
              <RichText text={about.body} />
              {about.quote && (
                <blockquote className="lp-quote">
                  {about.quote}
                  {about.quote_by && <cite>{about.quote_by}</cite>}
                </blockquote>
              )}
              {video && (
                <div className="lp-video">
                  <iframe src={video} title="Video from Pst. Kiah" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
                </div>
              )}
              {videoLink && (
                <p>
                  <a className="lp-btn lp-btn-outline" href={videoLink} target="_blank" rel="noopener noreferrer">
                    Watch the video
                  </a>
                </p>
              )}
            </div>
          </div>

          {gallery.length > 0 && (
            <section aria-label="Photo gallery">
              <div className="lp-gallery">
                {gallery.map((g) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={g} src={g} alt="" loading="lazy" />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <section className="lp-final">
        <div className="lp-wrap">
          <h2>Join the Academy</h2>
          <p>Walk with Pst. Kiah and the community, one day at a time.</p>
          <div className="lp-cta">
            {user ? (
              <Link className="lp-btn lp-btn-gold" href="/today">
                Go to my dashboard
              </Link>
            ) : (
              <Link className="lp-btn lp-btn-gold" href="/register">
                Join the Academy
              </Link>
            )}
          </div>
        </div>
      </section>
      <PublicFooter contact={contact} loggedIn={!!user} />
    </div>
  );
}
