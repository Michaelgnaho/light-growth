import { createClient } from "@/lib/supabase/server";
import {
  ABOUT_DEFAULTS, CONTACT_DEFAULTS, HOME_DEFAULTS, PRIVACY_DEFAULTS, TERMS_DEFAULTS, merge,
  type Book, type LevelInfo, type Sermon,
} from "@/lib/content-types";

export * from "@/lib/content-types";

type Key = "home" | "about" | "contact" | "privacy" | "terms";

/** Page text from the database, with the defaults filled in for anything the admin has not written yet. */
export async function loadContent<K extends Key>(keys: K[]) {
  const supabase = await createClient();
  const { data } = await supabase.from("page_content").select("key, content").in("key", keys);
  const byKey = new Map((data ?? []).map((r: { key: string; content: unknown }) => [r.key, r.content]));
  return {
    home: merge(HOME_DEFAULTS, byKey.get("home")),
    about: merge(ABOUT_DEFAULTS, byKey.get("about")),
    contact: merge(CONTACT_DEFAULTS, byKey.get("contact")),
    privacy: merge(PRIVACY_DEFAULTS, byKey.get("privacy")),
    terms: merge(TERMS_DEFAULTS, byKey.get("terms")),
  };
}

export async function loadLevels(): Promise<LevelInfo[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("levels").select("level, name, description").order("level");
  return (data ?? []) as LevelInfo[];
}

export async function loadBooks(limit?: number): Promise<Book[]> {
  const supabase = await createClient();
  let q = supabase
    .from("books")
    .select("id, title, description, category, cover_path, access, visible, sort_order, download_count")
    .eq("visible", true)
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (limit) q = q.limit(limit);
  const { data } = await q;
  return (data ?? []) as Book[];
}

export async function loadSermons(): Promise<Sermon[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sermons")
    .select("id, title, sermon_date, speaker, description, thumbnail_url, url, series, visible, sort_order")
    .eq("visible", true)
    .order("sort_order")
    .order("sermon_date", { ascending: false, nullsFirst: false });
  return (data ?? []) as Sermon[];
}
