import Link from "next/link";

/** Spec 4.1: logo, menu (Home, Meet Pst. Kiah, My Resources, Log in) and a prominent Register button. */
export default function PublicHeader({
  loggedIn,
  variant = "bar",
  current,
}: {
  loggedIn: boolean;
  variant?: "hero" | "bar";
  current?: string;
}) {
  const links = [
    { href: "/", label: "Home" },
    { href: "/meet-pst-kiah", label: "Meet Pst. Kiah" },
    { href: "/resources", label: "My Resources" },
    { href: "/reflections", label: "Reflections" },
    ...(loggedIn ? [] : [{ href: "/login", label: "Log in" }]),
  ];
  const items = links.map((l) => (
    <Link
      key={l.href}
      className="lp-link"
      href={l.href}
      aria-current={current === l.href ? "page" : undefined}
    >
      {l.label}
    </Link>
  ));
  const cta = loggedIn ? (
    <Link className="lp-btn lp-btn-gold lp-btn-sm" href="/today">
      Go to my dashboard
    </Link>
  ) : (
    <Link className="lp-btn lp-btn-gold lp-btn-sm" href="/register">
      Register
    </Link>
  );

  const nav = (
    <nav className="lp-nav" aria-label="Main">
      <Link
        className="lp-brand"
        href="/"
        aria-label="Light Growth Academy, home"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={40} height={40} />
        <span>Light Growth Academy</span>
      </Link>
      <div className="lp-nav-links lp-desktop">{items}</div>
      <div className="lp-nav-right">
        {cta}
        <details className="lp-menu">
          <summary aria-label="Menu">
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </summary>
          <div className="lp-menu-panel">{items}</div>
        </details>
      </div>
    </nav>
  );

  return variant === "hero" ? (
    nav
  ) : (
    <div className="lp-bar">
      <div className="lp-wrap">{nav}</div>
    </div>
  );
}
