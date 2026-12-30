// Turns a queued notification into a ready-to-send email (subject, plain text and HTML).

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://lightgrowthacademy.com"
).replace(/\/$/, "");

/** Where the button in each email takes the reader. Anything not listed opens Today. */
export const LINKS: Record<string, { path: string; label: string }> = {
  tasks_released: { path: "/today", label: "Open today's tasks" },
  reminder: { path: "/today", label: "Report my tasks" },
  buddy_report: { path: "/buddy", label: "See my buddy" },
  buddy_written_report: { path: "/buddy", label: "See my buddy" },
  buddy_message: { path: "/buddy/chat", label: "Open the chat" },
  mentor_all_done: { path: "/today", label: "Open the app" },
  missed_day: { path: "/today", label: "Open the app" },
  red_alert: { path: "/admin", label: "Open the admin area" },
  admin_new_member: {
    path: "/admin/members?status=pending",
    label: "Open Members",
  },
  admin_review_ready: { path: "/admin/reviews", label: "Open level reviews" },
  extension_granted: { path: "/today", label: "Open today's tasks" },
  override_made: { path: "/today", label: "Open the app" },
  level_review_result: { path: "/today", label: "Open the app" },
  approved: { path: "/today", label: "Open the app" },
  welcome: { path: "/today", label: "Open the app" },
  announcement: { path: "/today", label: "Open the app" },
};

export interface Template {
  key: string;
  subject: string | null;
  body: string;
}

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Makes web addresses in already-escaped text clickable. */
const linkify = (s: string) =>
  s.replace(
    /(https?:\/\/[^\s<]+)/g,
    (u) => `<a href="${u}" style="color:#2f7d5b;">${u}</a>`,
  );

function fill(text: string, vars: Record<string, unknown>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
    const v = vars[k];
    return v === undefined || v === null ? "" : String(v);
  });
}

export function renderEmail(
  tpl: Template,
  payload: Record<string, unknown>,
  person: { full_name: string },
) {
  const first = (person.full_name || "").trim().split(/\s+/)[0] || "friend";
  const vars = { name: person.full_name, first_name: first, ...payload };
  const subject = fill(tpl.subject ?? "Light Growth Academy", vars)
    .replace(/\s+/g, " ")
    .trim();
  const text = fill(tpl.body, vars);
  const link = LINKS[tpl.key] ?? { path: "/today", label: "Open the app" };
  const url = `${SITE_URL}${link.path}`;

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#faf6ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6ec;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #ddd6c2;border-radius:14px;overflow:hidden;">
<tr><td style="background:#1f4d3f;color:#ffffff;padding:16px 22px;font-family:Georgia,'Times New Roman',serif;font-size:18px;">Light Growth Academy</td></tr>
<tr><td style="padding:22px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.5;color:#1c2b25;">
<div style="white-space:pre-line;">${linkify(esc(text))}</div>
<p style="margin:22px 0 4px;"><a href="${esc(url)}" style="display:inline-block;background:#1f4d3f;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;">${esc(link.label)}</a></p>
</td></tr>
<tr><td style="padding:14px 22px;border-top:1px solid #ddd6c2;font-family:system-ui,sans-serif;font-size:12px;color:#5d6b63;">You can choose which emails you get under Reminders in the app.</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { subject, text: `${text}\n\n${link.label}: ${url}\n`, html };
}

/** The short title and text of a push notification, filled from the same template mechanism as the emails. */
export function renderPush(
  tpl: { subject: string | null; body: string },
  payload: Record<string, unknown>,
  person: { full_name: string },
  key: string,
) {
  const first = (person.full_name || "").trim().split(/\s+/)[0] || "friend";
  const vars = { name: person.full_name, first_name: first, ...payload };
  const title = fill(tpl.subject ?? "Light Growth Academy", vars)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  // Pushes are short: first paragraph only, no list formatting.
  const body = fill(tpl.body, vars)
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const link = LINKS[key] ?? { path: "/today", label: "" };
  return { title, body, url: link.path, tag: key };
}
