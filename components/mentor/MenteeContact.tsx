import { whatsappUrl } from "@/lib/whatsapp";

export interface Contact {
  phone: string | null;
  email: string;
  country: string | null;
  time_zone: string | null;
}

function localTime(tz: string | null) {
  if (!tz) return null;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date());
  } catch {
    return null;
  }
}

/** A mentee's contact details, for their mentor. RLS already limits who can read these. */
export default function MenteeContact({
  name,
  contact,
}: {
  name: string;
  contact: Contact;
}) {
  const wa = whatsappUrl(contact.phone);
  const time = localTime(contact.time_zone);
  const where = [contact.country, time && `${time} there now`]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="contact">
      <div className="muted">
        {contact.phone ?? "No phone number"}
        <br />
        {contact.email}
        {where && (
          <>
            <br />
            {where}
          </>
        )}
      </div>
      <div className="contact-actions">
        {wa && (
          <a
            className="pill"
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp ${name}`}
          >
            WhatsApp
          </a>
        )}
        {contact.phone && (
          <a
            className="pill"
            href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
            aria-label={`Call ${name}`}
          >
            Call
          </a>
        )}
        <a
          className="pill"
          href={`mailto:${contact.email}`}
          aria-label={`Email ${name}`}
        >
          Email
        </a>
      </div>
    </div>
  );
}
