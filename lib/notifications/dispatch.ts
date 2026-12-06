import nodemailer from "nodemailer";
import { adminClient } from "@/lib/supabase/admin";
import { pushConfigured, sendPush, type PushTarget } from "./push";
import { renderEmail, renderPush, type Template } from "./render";

interface Queued {
  id: string;
  user_id: string;
  channel: "email" | "push";
  template_key: string;
  payload: Record<string, unknown> | null;
  attempts: number;
}

const MAX_ATTEMPTS = 5;

function transport() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) throw new Error("SMTP_HOST, SMTP_USER and SMTP_PASS must be set");
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
}

/** Claims queued emails and push notifications, sends them, and marks each one sent or schedules a retry. */
export async function dispatchNotifications(limit = 50) {
  const sb = adminClient();
  const { data, error } = await sb.rpc("claim_notifications", { p_limit: limit });
  if (error) throw new Error(`claim_notifications: ${error.message}`);
  const rows = (data ?? []) as Queued[];
  if (rows.length === 0) return { claimed: 0, sent: 0, failed: 0 };

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const hasPush = rows.some((r) => r.channel === "push");
  const [{ data: people }, { data: templates }, subsRes] = await Promise.all([
    sb.from("profiles").select("id, email, full_name").in("id", userIds),
    sb.from("notification_templates").select("key, channel, subject, body").in("channel", ["email", "push"]),
    hasPush
      ? sb.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds)
      : Promise.resolve({ data: [] as (PushTarget & { user_id: string })[] }),
  ]);
  const byUser = new Map((people ?? []).map((p) => [p.id as string, p as { id: string; email: string; full_name: string }]));
  const tpl = (channel: string) =>
    new Map((templates ?? []).filter((t) => t.channel === channel).map((t) => [t.key as string, t as Template]));
  const emailTpl = tpl("email");
  const pushTpl = tpl("push");
  const subsByUser = new Map<string, (PushTarget & { user_id: string })[]>();
  for (const s of (subsRes.data ?? []) as (PushTarget & { user_id: string })[]) {
    subsByUser.set(s.user_id, [...(subsByUser.get(s.user_id) ?? []), s]);
  }

  const mailer = rows.some((r) => r.channel === "email") ? transport() : null;
  const from = process.env.MAIL_FROM || "Light Growth Academy <hello@lightgrowthacademy.com>";
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    const person = byUser.get(row.user_id);
    try {
      if (row.channel === "push") {
        if (!pushConfigured()) throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be set");
        if (!person) throw new Error("Recipient not found");
        const devices = subsByUser.get(row.user_id) ?? [];
        if (devices.length === 0) {
          // Nothing to send to: the person turned notifications off on every device. Not an error worth retrying.
          await sb
            .from("notifications")
            .update({ status: "failed", error: "No devices registered", attempts: MAX_ATTEMPTS })
            .eq("id", row.id);
          failed++;
          continue;
        }
        const t = pushTpl.get(row.template_key) ?? emailTpl.get(row.template_key);
        if (!t) throw new Error(`No push template named ${row.template_key}`);
        const msg = renderPush(t, row.payload ?? {}, person, row.template_key);
        let delivered = 0;
        let lastError: unknown = null;
        for (const d of devices) {
          try {
            const res = await sendPush(d, msg);
            if (res === "ok") delivered++;
            else await sb.from("push_subscriptions").delete().eq("id", d.id);
          } catch (e) {
            lastError = e;
          }
        }
        if (delivered === 0 && lastError) throw lastError;
        await sb
          .from("notifications")
          .update({
            status: delivered > 0 ? "sent" : "failed",
            sent_at: new Date().toISOString(),
            error: delivered > 0 ? null : "All devices had been removed",
          })
          .eq("id", row.id);
        if (delivered > 0) sent++;
        else failed++;
        continue;
      }

      if (!person?.email) throw new Error("Recipient has no email address");
      const t = emailTpl.get(row.template_key);
      if (!t) throw new Error(`No email template named ${row.template_key}`);
      const mail = renderEmail(t, row.payload ?? {}, person);
      const info = await mailer!.sendMail({ from, to: person.email, subject: mail.subject, text: mail.text, html: mail.html });
      await sb
        .from("notifications")
        .update({ status: "sent", sent_at: new Date().toISOString(), provider_message_id: info.messageId ?? null, error: null })
        .eq("id", row.id);
      sent++;
    } catch (e) {
      failed++;
      const message = e instanceof Error ? e.message : String(e);
      const giveUp = row.attempts >= MAX_ATTEMPTS;
      const retryAt = new Date(Date.now() + 2 ** row.attempts * 60_000).toISOString();
      await sb
        .from("notifications")
        .update(giveUp ? { status: "failed", error: message } : { status: "queued", error: message, next_attempt_at: retryAt })
        .eq("id", row.id);
    }
  }
  return { claimed: rows.length, sent, failed };
}
