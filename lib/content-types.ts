export interface HomeContent {
  headline: string;
  lead: string;
  what_title: string;
  what_text: string;
}
export interface AboutContent {
  heading: string;
  tagline: string;
  photo_url: string;
  body: string;
  quote: string;
  quote_by: string;
  video_url: string;
  gallery: string[];
}
export interface ContactContent {
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  facebook: string;
  instagram: string;
  youtube: string;
  x: string;
  tiktok: string;
}
export interface LegalContent {
  title: string;
  body: string;
  updated: string;
}
export interface LevelInfo {
  level: number;
  name: string;
  description: string;
}
export interface Book {
  id: string;
  title: string;
  description: string;
  category: string | null;
  cover_path: string | null;
  access: "public" | "members";
  visible: boolean;
  sort_order: number;
  download_count: number;
}
export interface Sermon {
  id: string;
  title: string;
  sermon_date: string | null;
  speaker: string | null;
  description: string;
  thumbnail_url: string | null;
  url: string;
  series: string | null;
  visible: boolean;
  sort_order: number;
}

export const HOME_DEFAULTS: HomeContent = {
  headline: "Growing in the Word. Walking in the light.",
  lead: "Light Growth Academy is a simple app that helps you build a daily walk with God: small spiritual tasks each day, honest reporting, and people who walk with you. Four levels, one step at a time.",
  what_title: "Faith grows through small, daily steps",
  what_text:
    "Light Growth Academy is a spiritual growth community that grew out of a Bible reading community. Instead of trying to do everything at once, you receive a few clear tasks each day and report on them honestly. Your buddy and mentor stay close, and you grow together, one level at a time.",
};

export const ABOUT_DEFAULTS: AboutContent = {
  heading: "Meet Pst. Kiah",
  tagline: "The heart behind Light Growth Academy",
  photo_url: "",
  body: "Pst. Kiah leads Light Growth Academy, a spiritual growth community that grew out of a Bible reading community.\n\nHis story, his calling, his ministry journey and the vision for the Academy will be shared on this page soon.",
  quote: "",
  quote_by: "",
  video_url: "",
  gallery: [],
};

export const CONTACT_DEFAULTS: ContactContent = {
  email: "",
  phone: "",
  whatsapp: "",
  address: "",
  facebook: "",
  instagram: "",
  youtube: "",
  x: "",
  tiktok: "",
};

export const PRIVACY_DEFAULTS: LegalContent = {
  title: "Privacy Policy",
  updated: "",
  body: `## Who we are
Light Growth Academy ("the Academy", "we") is a spiritual growth community. This policy explains what personal information we collect through this website and app, why, and what your choices are.

## What we collect
- Your name, email address, WhatsApp or mobile number, country and time zone, and optionally your church or who invited you.
- The reports you make on your daily tasks, your daily and weekly scores, your level, and the written reports you choose to write.
- Technical information needed to keep the service secure and working.

## Why this is sensitive
Information about your spiritual practice reveals your religious belief, which the law treats as special category personal data. We only collect it with your clear consent, which you give when you register and can withdraw at any time.

## Who can see it
- **You** can see all of your own information.
- **Your buddy** can see your daily and weekly scores and the status of each task. They cannot read your written reports.
- **Your mentor** can see your scores, task reports and written reports, and can change a task report with a written reason that you will see.
- **Admins** of the Academy can see and manage member information.
We do not sell your information and we do not share it with advertisers.

## How we use it
To run the Academy: give you your daily tasks, work out scores and levels, send reminders and alerts by email, keep your buddy and mentor informed, and keep the service safe.

## Where it is stored and for how long
Your information is stored with our hosting and database providers, using encrypted connections and role-based access. We keep your records for as long as you are a member so your history stays complete. If you leave, ask us and we will delete or export your data.

## Your rights
You can ask to see, correct, export or delete your information, and you can withdraw any consent. Contact us using the details at the bottom of this page.

## Cookies
We use only the cookies needed to keep you signed in. We do not use advertising cookies.

## Changes
When this policy changes we will update this page and, where needed, ask for your consent again.`,
};

export const TERMS_DEFAULTS: LegalContent = {
  title: "Terms of Use",
  updated: "",
  body: `## Welcome
By registering for Light Growth Academy you agree to these terms and to our Privacy Policy.

## Your account
- Give true information when you register and keep your password private.
- One person, one account.
- New accounts may need to be approved by an Academy admin before you can use the app.

## Honest reporting
The Academy only works when reports are honest. Report each task as Done, Partial or Not done within the time given. Mentors and admins may correct a report and will give a reason.

## Respect
Treat your buddy, mentor and fellow members with kindness. We may suspend accounts that are abusive or misuse the service.

## Resources
Books and sermons are provided for your personal spiritual growth. Please do not sell them or copy them for commercial use.

## Changes and ending
We may update the app and these terms. You may stop using the Academy at any time and ask us to delete your data. We may suspend or remove accounts that break these terms.

## Contact
Use the contact details at the bottom of this page for any question about these terms.`,
};

export function merge<T extends object>(defaults: T, stored: unknown): T {
  const out = { ...defaults } as Record<string, unknown>;
  if (stored && typeof stored === "object") {
    for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
      if (k in defaults && typeof v === typeof (defaults as Record<string, unknown>)[k] && v !== "") out[k] = v;
    }
  }
  return out as T;
}


export function coverUrl(path: string | null): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/resource-covers/${path.split("/").map(encodeURIComponent).join("/")}` : null;
}

/** Only http(s) links are ever rendered as links. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Turns a YouTube or Vimeo page link into an embeddable address, or null for anything else. */
export function embedUrl(value: string | null | undefined): string | null {
  const href = safeUrl(value);
  if (!href) return null;
  const u = new URL(href);
  const host = u.hostname.replace(/^www\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1);
  else if (host === "youtube.com" || host === "m.youtube.com") {
    id = u.searchParams.get("v") ?? (u.pathname.startsWith("/embed/") || u.pathname.startsWith("/shorts/") ? u.pathname.split("/")[2] : null);
  }
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (host === "vimeo.com") {
    const vid = u.pathname.split("/").filter(Boolean)[0];
    if (vid && /^\d+$/.test(vid)) return `https://player.vimeo.com/video/${vid}`;
  }
  return null;
}

