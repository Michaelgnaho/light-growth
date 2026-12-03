import Link from "next/link";
import { safeUrl, type ContactContent } from "@/lib/content";

const SOCIAL: { key: keyof ContactContent; label: string }[] = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "x", label: "X" },
  { key: "tiktok", label: "TikTok" },
];

/** Spec 4.1: logo, quick links, contact details, social links, Privacy Policy and Terms. */
export default function PublicFooter({
  contact,
  loggedIn,
}: {
  contact: ContactContent;
  loggedIn: boolean;
}) {
  const social = SOCIAL.map((s) => ({
    ...s,
    href: safeUrl(contact[s.key]),
  })).filter((s) => s.href);
  const wa = contact.whatsapp.replace(/[^\d]/g, "");
  const hasContact = contact.email || contact.phone || wa || contact.address;
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-grid">
        <div>
          <div className="lp-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={40} height={40} />
            <span>Light Growth Academy</span>
          </div>
          <p className="lp-footer-tag">
            Growing in the Word. Walking in the light.
          </p>
        </div>
        <nav aria-label="Quick links">
          <h2>Quick links</h2>
          <ul>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/meet-pst-kiah">Meet Pst. Kiah</Link>
            </li>
            <li>
              <Link href="/resources">My Resources</Link>
            </li>
            <li>
              <Link href="/reflections">Reflections</Link>
            </li>
            {loggedIn ? (
              <li>
                <Link href="/today">My dashboard</Link>
              </li>
            ) : (
              <>
                <li>
                  <Link href="/register">Register</Link>
                </li>
                <li>
                  <Link href="/login">Log in</Link>
                </li>
              </>
            )}
          </ul>
        </nav>
        <div>
          <h2>Contact</h2>
          {hasContact ? (
            <ul>
              {contact.email && (
                <li>
                  <a href={`mailto:${contact.email}`}>{contact.email}</a>
                </li>
              )}
              {contact.phone && (
                <li>
                  <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
                    {contact.phone}
                  </a>
                </li>
              )}
              {wa && (
                <li>
                  <a
                    href={`https://wa.me/${wa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp
                  </a>
                </li>
              )}
              {contact.address && (
                <li className="lp-footer-addr">{contact.address}</li>
              )}
            </ul>
          ) : (
            <p className="lp-footer-tag">Contact details coming soon.</p>
          )}
          {social.length > 0 && (
            <ul className="lp-social" aria-label="Social media">
              {social.map((s) => (
                <li key={s.key}>
                  <a href={s.href!} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="lp-wrap lp-footer-base">
        <span>© {new Date().getFullYear()} Light Growth Academy</span>
        <span>
          <Link href="/privacy">Privacy Policy</Link> ·{" "}
          <Link href="/terms">Terms</Link>
        </span>
      </div>
    </footer>
  );
}
