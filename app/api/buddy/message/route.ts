import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { dispatchNotifications } from "@/lib/notifications/dispatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A member sends a message to their buddy. The database checks who they are and who their buddy is
// (send_buddy_message); this route then sends the buddy's push notification straight away
// instead of waiting for the once-a-minute dispatcher.
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Please log in again." },
      { status: 401 },
    );

  let body = "";
  try {
    const json = (await req.json()) as { body?: unknown };
    body = typeof json.body === "string" ? json.body : "";
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("send_buddy_message", {
    p_body: body,
  });
  if (error)
    return NextResponse.json({ error: error.message }, { status: 400 });

  after(async () => {
    try {
      await dispatchNotifications(10);
    } catch {
      // The once-a-minute dispatcher will pick the notification up.
    }
  });
  return NextResponse.json({ id: data });
}
