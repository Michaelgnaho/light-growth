import Link from "next/link";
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
  { b: "Join", s: "Create your free account and confirm your email." },
  {
    b: "Get your tasks",
    s: "Every morning your tasks for your level appear, and we email you when they do.",
  },
  {
    b: "Report honestly",
    s: "Tap Done, Partial or Not done as you go. Your buddy is encouraged by your progress.",
  },
  {
    b: "Grow",
    s: "Steady weeks lead to promotion to the next level, decided by your leaders.",
  },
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

  const cta = user ? (
    <Link className="lp-btn lp-btn-gold" href="/today">
      Go to my dashboard
    </Link>
  ) : (
    <>
      <Link className="lp-btn lp-btn-gold" href="/register">
        Join the Academy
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
          <nav className="lp-nav" aria-label="Top">
            <span className="lp-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" width={40} height={40} />
              Light Growth Academy
            </span>
            <span className="lp-nav-links">
              {user ? (
                <Link className="lp-link" href="/today">
                  My dashboard
                </Link>
              ) : (
                <>
                  <Link className="lp-link" href="/login">
                    Log in
                  </Link>
                  <Link
                    className="lp-link hide-sm"
                    href="/register"
                    style={{ border: "1px solid rgba(255,255,255,.5)" }}
                  >
                    Register
                  </Link>
                </>
              )}
            </span>
          </nav>

          <div className="lp-hero-grid">
            <div>
              <span className="lp-eyebrow lp-rise">
                A spiritual growth community
              </span>
              <h1 className="lp-rise d2">
                Growing in the Word. <em>Walking in the light.</em>
              </h1>
              <p className="lp-lead lp-rise d3">
                Light Growth Academy is a simple app that helps you build a
                daily walk with God: small spiritual tasks each day, honest
                reporting, and people who walk with you. Four levels, one step
                at a time.
              </p>
              <div className="lp-cta lp-rise d3">{cta}</div>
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
        <section className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">What it is</span>
            <h2 className="lp-h2">Faith grows through small, daily steps</h2>
            <p className="lp-sub">
              Instead of trying to do everything at once, the Academy gives you
              a few clear tasks each day. You report honestly, your buddy and
              mentor stay close, and you grow together.
            </p>
            <div className="lp-grid c3">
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

        <section className="lp-section alt">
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

        <section className="lp-section">
          <div className="lp-wrap">
            <span className="lp-kicker">Your journey</span>
            <h2 className="lp-h2">Four levels, one step at a time</h2>
            <p className="lp-sub">
              Every member starts at Foundation. Steady, honest growth moves you
              up.
            </p>
            <div className="lp-grid c4">
              {LEVELS.map((l) => (
                <div className="lp-card lp-level" key={l.n}>
                  <div className="n">{l.n}</div>
                  <h3>{l.name}</h3>
                  <p>{l.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section alt">
          <div className="lp-wrap lp-split">
            <div>
              <span className="lp-kicker">You are not alone</span>
              <h2 className="lp-h2">People who walk with you</h2>
              <ul className="lp-list">
                <li>
                  Your <b>buddy</b> is notified when you report, so you
                  encourage each other.
                </li>
                <li>
                  Your <b>mentor</b> knows when you have completed your day, and
                  reaches out with care when you struggle.
                </li>
                <li>
                  You get an <b>email</b> when your tasks are ready, plus gentle
                  reminders.
                </li>
                <li>
                  You choose which emails you receive, and can change it any
                  time.
                </li>
              </ul>
            </div>
            <div className="lp-install">
              <h3>Put it on your phone</h3>
              <p className="muted" style={{ margin: ".4rem 0 0" }}>
                There is nothing to download from a store. Open this site in
                your phone&apos;s browser and choose
                <b> Add to Home Screen</b> (or <b>Install app</b>). It then
                opens full screen, just like any other app.
              </p>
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

      <footer className="lp-foot">
        Light Growth Academy · Growing in the Word. Walking in the light.
      </footer>
    </div>
  );
}
