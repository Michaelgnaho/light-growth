import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Spec 4.5: download counts are tracked and access is public or members-only per item.
 * The database function record_download decides who may download and counts it; this route then
 * hands out a short-lived link to the private PDF, which opens or downloads on phones.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = (to: string) => NextResponse.redirect(new URL(to, request.url));
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("record_download", { p_book: id });
  if (error) {
    if (error.code === "42501") return back(`/login?next=${encodeURIComponent("/resources")}`);
    if (error.code === "P0002") return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ error: "Could not start the download" }, { status: 500 });
  }
  if (typeof path !== "string" || !path) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let admin;
  try {
    admin = adminClient();
  } catch {
    return NextResponse.json({ error: "Downloads are not set up yet (missing SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  const { data: book } = await supabase.from("books").select("title").eq("id", id).maybeSingle<{ title: string }>();
  const fileName = `${(book?.title ?? "book").replace(/[^\w\- ]+/g, "").trim().slice(0, 80) || "book"}.pdf`;

  const { data: signed, error: signError } = await admin.storage.from("resource-files").createSignedUrl(path, 120, { download: fileName });
  if (signError || !signed?.signedUrl) return NextResponse.json({ error: "The file could not be found" }, { status: 404 });
  return NextResponse.redirect(signed.signedUrl);
}
