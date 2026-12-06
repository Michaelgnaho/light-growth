import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Admin only: removes a person for good. The database decides whether it is allowed (admins only, never
 * yourself, never the last admin). Then their voice recordings are deleted from storage and their login
 * is deleted, which removes everything of theirs from the database.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id))
    return NextResponse.json({ error: "Invalid member" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Please log in again." },
      { status: 401 },
    );

  const { data: name, error: checkError } = await supabase.rpc(
    "admin_check_member_removal",
    { p_user: id },
  );
  if (checkError) {
    const forbidden = (checkError as { code?: string }).code === "42501";
    return NextResponse.json(
      { error: checkError.message },
      { status: forbidden ? 403 : 400 },
    );
  }

  const admin = adminClient();

  // 1. Voice recordings live in file storage, so they are not removed by the database cascade.
  const { data: notes, error: notesError } = await admin
    .from("voice_notes")
    .select("storage_path")
    .eq("user_id", id);
  if (notesError)
    return NextResponse.json({ error: notesError.message }, { status: 500 });
  const paths = (notes ?? []).map((n) => n.storage_path as string);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await admin.storage
      .from("voice-notes")
      .remove(paths.slice(i, i + 100));
    if (error) {
      // Nothing has been deleted from the database yet, so it is safe to try again.
      return NextResponse.json(
        { error: `Could not delete their voice recordings: ${error.message}` },
        { status: 500 },
      );
    }
  }

  // 2. Delete the login. The profile and everything that belongs to the person go with it.
  const { error: deleteError } = await admin.auth.admin.deleteUser(id);
  if (deleteError)
    return NextResponse.json({ error: deleteError.message }, { status: 500 });

  // 3. Record it in the activity log (best effort).
  await supabase.rpc("log_member_removal", {
    p_user: id,
    p_name: name as string,
  });

  return NextResponse.json({ ok: true });
}
