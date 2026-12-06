import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ChatClient, { type ChatMessage } from "./ChatClient";

export const metadata = { title: "Chat with my buddy" };

export default async function BuddyChatPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: overview } = await supabase.rpc("buddy_overview");
  const b = overview as {
    buddy_id: string;
    name: string;
    time_zone: string | null;
    whatsapp: string | null;
  } | null;

  if (!b) {
    return (
      <div className="stack">
        <h1>Chat with my buddy</h1>
        <div className="card muted">
          You have not been paired with a buddy yet. An admin will do this for
          you.
        </div>
      </div>
    );
  }

  const { data } = await supabase
    .from("buddy_messages")
    .select("id, sender_id, body, created_at")
    .or(
      `and(sender_id.eq.${user.id},recipient_id.eq.${b.buddy_id}),and(sender_id.eq.${b.buddy_id},recipient_id.eq.${user.id})`,
    )
    .order("created_at", { ascending: false })
    .limit(100);
  const messages = ((data ?? []) as ChatMessage[]).reverse();

  return (
    <div className="stack">
      <p>
        <Link href="/buddy">← My buddy</Link>
      </p>
      <ChatClient
        userId={user.id}
        buddyId={b.buddy_id}
        buddyName={b.name}
        buddyTimeZone={b.time_zone}
        whatsapp={b.whatsapp}
        initial={messages}
      />
    </div>
  );
}
