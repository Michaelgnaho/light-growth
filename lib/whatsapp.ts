/** A wa.me link for a phone number saved with its country code (e.g. +2348012345678). Null if it does not look like one. */
export function whatsappUrl(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** The time right now in someone's time zone, e.g. "Tue 14:05". */
export function localTimeIn(tz: string | null | undefined): string | null {
  if (!tz) return null;
  try {
    return new Date().toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: tz });
  } catch {
    return null;
  }
}
