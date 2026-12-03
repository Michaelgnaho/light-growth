import ResourceManager from "@/components/admin/ResourceManager";
import type { Book, Sermon } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Resources" };

export default async function ResourcesAdminPage() {
  const supabase = await createClient();
  // Admins also see hidden items (RLS: visible or is_admin).
  const [{ data: books }, { data: sermons }] = await Promise.all([
    supabase.from("books").select("id, title, description, category, cover_path, file_path, access, visible, sort_order, download_count").order("sort_order").order("created_at", { ascending: false }),
    supabase.from("sermons").select("id, title, sermon_date, speaker, description, thumbnail_url, url, series, visible, sort_order").order("sort_order").order("sermon_date", { ascending: false, nullsFirst: false }),
  ]);
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>My Resources</h1>
          <p className="muted">Upload books, add sermon links, and choose who can download. Download counts update as people download.</p>
        </div>
      </div>
      <ResourceManager books={(books ?? []) as (Book & { file_path: string })[]} sermons={(sermons ?? []) as Sermon[]} />
    </div>
  );
}
