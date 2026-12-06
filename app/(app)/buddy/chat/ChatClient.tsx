"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { localTimeIn, whatsappUrl } from "@/lib/whatsapp";

export interface ChatMessage {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

interface Props {
  userId: string;
  buddyId: string;
  buddyName: string;
  buddyTimeZone: string | null;
  whatsapp: string | null;
  initial: ChatMessage[];
}

const MAX = 2000;

function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function ChatClient({ userId, buddyId, buddyName, buddyTimeZone, whatsapp, initial }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const first = buddyName.split(" ")[0];
  const wa = whatsappUrl(whatsapp);
  const theirTime = localTimeIn(buddyTimeZone);

  const markRead = useCallback(() => {
    void createClient().rpc("mark_buddy_messages_read");
  }, []);

  const add = useCallback((m: ChatMessage) => {
    setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
  }, []);

  // New messages from my buddy arrive live.
  useEffect(() => {
    markRead();
    const supabase = createClient();
    const channel = supabase
      .channel(`buddy-chat-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "buddy_messages", filter: `recipient_id=eq.${userId}` },
        (payload) => {
          const m = payload.new as ChatMessage;
          if (m.sender_id !== buddyId) return;
          add({ id: m.id, sender_id: m.sender_id, body: m.body, created_at: m.created_at });
          markRead();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, buddyId, add, markRead]);

  // If the live connection drops (phone asleep), catch up when the app comes back.
  useEffect(() => {
    async function catchUp() {
      if (document.visibilityState !== "visible") return;
      const { data } = await createClient()
        .from("buddy_messages")
        .select("id, sender_id, body, created_at")
        .eq("sender_id", buddyId)
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      ((data ?? []) as ChatMessage[]).forEach(add);
      markRead();
    }
    document.addEventListener("visibilitychange", catchUp);
    return () => document.removeEventListener("visibilitychange", catchUp);
  }, [buddyId, userId, add, markRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/buddy/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const json = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !json.id) {
        setError(json.error ?? "The message was not sent. Please try again.");
      } else {
        add({ id: json.id, sender_id: userId, body, created_at: new Date().toISOString() });
        setText("");
      }
    } catch {
      setError("You seem to be offline. Please try again when you are connected.");
    }
    setBusy(false);
  }

  return (
    <div className="stack">
      <div className="row between wrap">
        <div>
          <h1>{first}</h1>
          {theirTime && <p className="muted">Their time now: {theirTime}</p>}
        </div>
        {wa && (
          <a className="btn" href={wa} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
            Chat on WhatsApp
          </a>
        )}
      </div>

      <div
        className="card"
        role="log"
        aria-live="polite"
        aria-label={`Messages with ${first}`}
        style={{ display: "flex", flexDirection: "column", gap: ".5rem", minHeight: "14rem", maxHeight: "55vh", overflowY: "auto" }}
      >
        {messages.length === 0 && <p className="muted">No messages yet. Say hello to {first}.</p>}
        {messages.map((m) => {
          const mine = m.sender_id === userId;
          return (
            <div key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%" }}>
              <div
                style={{
                  background: mine ? "var(--green-deep, #1f4d3f)" : "var(--surface-2, #f1ecdc)",
                  color: mine ? "#fff" : "inherit",
                  padding: ".5rem .75rem",
                  borderRadius: ".9rem",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                }}
              >
                {m.body}
              </div>
              <div className="muted" style={{ fontSize: ".75rem", textAlign: mine ? "right" : "left" }}>
                {timeLabel(m.created_at)}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      <div className="stack">
        <label className="field">
          <span className="sr-only">Your message to {first}</span>
          <textarea
            value={text}
            maxLength={MAX}
            rows={3}
            placeholder={`Write to ${first}…`}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
            }}
          />
        </label>
        <div className="row between">
          <span className="muted">{text.length}/{MAX}</span>
          <button className="btn btn-primary" disabled={busy || text.trim().length === 0} onClick={() => void send()}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
      <p className="help">Only you and {first} can read this chat. Admins cannot.</p>
    </div>
  );
}
