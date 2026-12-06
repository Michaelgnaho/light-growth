import { LEGAL_UPDATED, PRIVACY_BODY, TERMS_BODY } from "@/lib/legal-text";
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
  body: "Pst. Kiah leads Light Growth Academy, a spiritual growth community that grew out of a Bible reading community.",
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
  updated: LEGAL_UPDATED,
  body: PRIVACY_BODY,
};

export const TERMS_DEFAULTS: LegalContent = {
  title: "Terms of Use",
  updated: LEGAL_UPDATED,
  body: TERMS_BODY,
};

export function merge<T extends object>(defaults: T, stored: unknown): T {
  const out = { ...defaults } as Record<string, unknown>;
  if (stored && typeof stored === "object") {
    for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
      if (
        k in defaults &&
        typeof v === typeof (defaults as Record<string, unknown>)[k] &&
        v !== ""
      )
        out[k] = v;
    }
  }
  return out as T;
}

export function coverUrl(path: string | null): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base
    ? `${base}/storage/v1/object/public/resource-covers/${path.split("/").map(encodeURIComponent).join("/")}`
    : null;
}

/** Only http(s) links are ever rendered as links. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:"
      ? u.toString()
      : null;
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
    id =
      u.searchParams.get("v") ??
      (u.pathname.startsWith("/embed/") || u.pathname.startsWith("/shorts/")
        ? u.pathname.split("/")[2]
        : null);
  }
  if (id && /^[\w-]{6,20}$/.test(id))
    return `https://www.youtube-nocookie.com/embed/${id}`;
  if (host === "vimeo.com") {
    const vid = u.pathname.split("/").filter(Boolean)[0];
    if (vid && /^\d+$/.test(vid))
      return `https://player.vimeo.com/video/${vid}`;
  }
  return null;
}
