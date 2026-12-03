import Link from "next/link";
import InstallButton from "@/components/InstallButton";
import PublicFooter from "@/components/public/PublicFooter";
import PublicHeader from "@/components/public/PublicHeader";
import RichText from "@/components/public/RichText";
import { coverUrl, loadBooks, loadContent, loadLevels } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import "./landing.css";

const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

const FEATURES = [
  {
    title: "Daily spiritual tasks",
    text: "Prayer, Scripture and many more, waiting for you every morning. Simple, clear and doable.",
    d: "M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  },
  {
    title: "Honest reporting",
    text: "Mark each task Done, Partial or Not done within 24 hours. No pressure to impress, only to grow.",
    d: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  },
  {
    title: "A buddy and a mentor",
    text: "You are paired with a buddy who cheers you on and a mentor who guides you.",
    d: "M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.9M16 4.1a4 4 0 0 1 0 7.8M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  },
];

const STEPS = [
  { b: "Receive daily tasks", s: "Every morning your tasks for your level appear, and we email you when they do." },
  { b: "Report within 24 hours", s: "Tap Done, Partial or Not done as you go, and write a short report of your day." },
  { b: "Get your weekly grade", s: "Your daily scores add up to a weekly grade, so you always know how you are growing." },
  { b: "Grow through the levels", s: "Steady months lead to promotion to the next level, decided by your leaders." },
];

const LEVELS = [
  {
    n: 1,
    name: "Foundation",
    text: "Learning to show up. Build a consistent daily rhythm of prayer and Scripture.",
  },
  {
    n: 2,
    name: "Discipline",
    text: "Growing strong. Deeper prayer and study, and disciplines such as fasting.",
  },
  {
    n: 3,
    name: "Fruitfulness",
    text: "Living it out through service, kindness, testimony and character.",
  },
  {
    n: 4,
    name: "Leadership",
    text: "Multiplying. Guide and mentor others and help new believers begin.",
  },
];

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const loggedIn = !!user;

  const [content, dbLevels, books] = await Promise.all([loadContent(["home", "about", "contact"]), loadLevels(), loadBooks(3)]);
  const { home, about, contact } = content;
  const levels = dbLevels.length ? dbLevels.map((l) => ({ n: l.level, name: l.name, text: l.description })) : LEVELS;

  // "Growing in the Word. Walking in the light." -> the second sentence is highlighted.
  const cut = home.headline.indexOf(". ");
  const h1 =
    cut > 0 ? (
      <>
        {home.headline.slice(0, cut + 1)} <em>{home.headline.slice(cut + 2)}</em>
      </>
    ) : (
      home.headline
    );
  const excerpt = about.body.split(/\n{2,}/)[0] ?? "";
  const short = excerpt.length > 280 ? `${excerpt.slice(0, 280).trim()}…` : excerpt;

  const cta = loggedIn ? (
    <Link className="lp-btn lp-btn-gold" href="/today">
      Go to my dashboard
    </Link>
  ) : (
    <>
      <Link className="lp-btn lp-btn-gold" href="/register">
        Register
      </Link>
      <Link className="lp-btn lp-btn-ghost" href="/login">
        Log in
      </Link>
    </>
  );

  return (
    <div className="lp">
      <header className="lp-hero">
        <div className="lp-wrap">
          <PublicHeader loggedIn={loggedIn} variant="hero" current="/" />

          <div className="lp-hero-grid">
            <div>
              <span className="lp-eyebrow lp-rise">A spiritual growth community</span>
              <h1 className="lp-rise d2">{h1}</h1>
              <p className="lp-lead lp-rise d3">{home.lead}</p>
              <div className="lp-cta lp-rise d3">
                {cta}
                <InstallButton variant="light" />
              </div>
              <div className="lp-trust lp-rise d3">
                <span>Free to join</span>
                <span>Works on any phone</span>
                <span>Installs like an app</span>
              </div>
            </div>

            <div className="lp-phone" aria-hidden="true">
              <div className="lp-phone-top" />
              <div className="lp-screen">
                <h4>Today</h4>
                <div className="lp-score">
                  <b>67%</b>
                  <small>of today&apos;s tasks</small>
                </div>
                <div className="lp-task">
                  Morning prayer (10 min)
                  <div className="lp-chips">
                    <span className="lp-chip on">Done</span>
                    <span className="lp-chip">Partial</span>
                    <span className="lp-chip">Not done</span>
                  </div>
                </div>
                <div className="lp-task">
                  Read one Psalm
                  <div className="lp-chips">
                    <span className="lp-chip">Done</span>
                    <span className="lp-chip mid">Partial</span>
                    <span className="lp-chip">Not done</span>
                  </div>
                </div>
                <div className="lp-task">
                  Share a word of encouragement
                  <div className="lp-chips">
                    <span className="lp-chip">Done</span>
                    <span className="lp-chip">Partial</span>
                    <span className="lp-chip">Not done</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-section" id="academy">
          <div className="lp-wrap">
            <span className="lp-kicker">What is the Academy</span>
            <h2 className="lp-h2">{home.what_title}</h2>
            <RichText text={home.what_text} className="lp-prose lp-sub-prose" />
            <div className="lp-grid c3" style={{ marginTop: "1.5rem" }}>
              {FEATURES.map((f) => (
                <div className="lp-card" key={f.title}>
                  <div className="lp-icon">
                    <Icon d={f.d} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section alt" id="how-it-works">
          <div className="lp-wrap">
            <span className="lp-kicker">How it works</span>
            <h2 className="lp-h2">Four simple steps</h2>
            <ol className="lp-steps">
              {STEPS.map((s) => (
                <li key={s.b}>
                  <b>{s.b}</b>
                  <span>{s.s}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-section" id="levels">
          <div className="lp-wrap">
            <span className="lp-kicker">Your journey</span>
            <h2 className="lp-h2">The four levels</h2>
            <p className="lp-sub">Every member starts at {levels[0]?.name ?? "Foundation"}. Steady, honest growth moves you up.</p>
            <div className="lp-grid c4">
              {levels.map((l) => (
                <div className="lp-card lp-level" key={l.n}>
                  <div className="n">{l.n}</div>
                  <h3>{l.name}</h3>
                  <p>{l.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section alt" id="meet">
          <div className="lp-wrap lp-teaser">
            {about.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="lp-portrait" src={about.photo_url} alt={`${about.heading}`} loading="lazy" />
            ) : (
              <div className="lp-portrait lp-portrait-ph" role="img" aria-label="Photo of Pst. Kiah to be added">
                Photo coming soon
              </div>
            )}
            <div>
              <span className="lp-kicker">The heart behind the Academy</span>
              <h2 className="lp-h2">{about.heading}</h2>
              <p>{short}</p>
              <Link className="lp-btn lp-btn-dark" href="/meet-pst-kiah">
                Read the full story
              </Link>
            </div>
          </div>
        </section>

        <section className="lp-section" id="resources">
          <div className="lp-wrap">
            <span className="lp-kicker">My Resources</span>
            <h2 className="lp-h2">Books and sermons to help you grow</h2>
            {books.length > 0 ? (
              <div className="lp-featured">
                {books.map((b) => {
                  const cover = coverUrl(b.cover_path);
                  return (
                    <Link key={b.id} href="/resources" className="lp-book" style={{ color: "inherit" }}>
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="lp-cover" src={cover} alt="" loading="lazy" />
                      ) : (
                        <div className="lp-cover lp-cover-ph">{b.title}</div>
                      )}
                      <div className="lp-book-body">
                        <h3>{b.title}</h3>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="lp-sub">Free books and sermon links from Pst. Kiah are being added.</p>
            )}
            <Link className="lp-btn lp-btn-dark" href="/resources">
              See all resources
            </Link>
          </div>
        </section>

        <section className="lp-section alt">
          <div className="lp-wrap lp-split">
            <div>
              <span className="lp-kicker">You are not alone</span>
              <h2 className="lp-h2">People who walk with you</h2>
              <ul className="lp-list">
                <li>
                  Your <b>buddy</b> is notified when you report, so you encourage each other.
                </li>
                <li>
                  Your <b>mentor</b> reads your written report, knows when you have completed your day, and reaches out with care when you struggle.
                </li>
                <li>
                  You get an <b>email</b> when your tasks are ready, plus gentle reminders.
                </li>
                <li>You choose which emails you receive, and can change it any time.</li>
              </ul>
            </div>
            <div className="lp-install">
              <h3>Put it on your phone</h3>
              <p className="muted" style={{ margin: ".4rem 0 0" }}>
                There is nothing to download from a store. Install Light Growth Academy and it opens full screen from your home screen, just like any other app.
              </p>
              <InstallButton showInstalled />
            </div>
          </div>
        </section>
      </main>

      <section className="lp-final">
        <div className="lp-wrap">
          <h2>Ready to take the first step?</h2>
          <p>Join the community and begin your first day today.</p>
          <div className="lp-cta">{cta}</div>
        </div>
      </section>

      <PublicFooter contact={contact} loggedIn={loggedIn} />
    </div>
  );
}
