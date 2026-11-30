import nodemailer from "nodemailer";
import { adminClient } from "@/lib/supabase/admin";
import { renderEmail, type Template } from "./render";

interface Queued {
  id: string;
  user_id: string;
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

/** Claims queued email rows, sends them, and marks each one sent or schedules a retry. */
export async function dispatchNotifications(limit = 50) {
  const sb = adminClient();
  const { data, error } = await sb.rpc("claim_notifications", { p_limit: limit });
  if (error) throw new Error(`claim_notifications: ${error.message}`);
  const rows = (data ?? []) as Queued[];
  if (rows.length === 0) return { claimed: 0, sent: 0, failed: 0 };

  const [{ data: people }, { data: templates }] = await Promise.all([
    sb.from("profiles").select("id, email, full_name").in("id", [...new Set(rows.map((r) => r.user_id))]),
    sb.from("notification_templates").select("key, subject, body").eq("channel", "email"),
  ]);
  const byUser = new Map((people ?? []).map((p) => [p.id as string, p as { id: string; email: string; full_name: string }]));
  const byKey = new Map((templates ?? []).map((t) => [t.key as string, t as Template]));

  const mailer = transport();
  const from = process.env.MAIL_FROM || "Light Growth Academy <hello@lightgrowthacademy.com>";
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    const person = byUser.get(row.user_id);
    const tpl = byKey.get(row.template_key);
    try {
      if (!person?.email) throw new Error("Recipient has no email address");
      if (!tpl) throw new Error(`No email template named ${row.template_key}`);
      const mail = renderEmail(tpl, row.payload ?? {}, person);
      const info = await mailer.sendMail({ from, to: person.email, subject: mail.subject, text: mail.text, html: mail.html });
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
