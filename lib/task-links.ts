/** Only http(s) links are ever shown as links. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** What kind of page a task link points to, so the button can say "Watch" or "Read". */
export function linkKind(href: string): "video" | "bible" | "other" {
  try {
    const host = new URL(href).hostname.replace(/^www\./, "").replace(/^m\./, "");
    if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com)$/.test(host)) return "video";
    if (/(^|\.)(bible\.com|biblegateway\.com|biblehub\.com|blueletterbible\.org|biblia\.com|bible\.is|ebible\.org|openbible\.info)$/.test(host)) return "bible";
  } catch {
    // fall through
  }
  return "other";
}
