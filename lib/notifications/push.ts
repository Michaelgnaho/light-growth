import webpush from "web-push";

let ready = false;

/** Sets up the VAPID keys once. Returns false (and logs nothing secret) if push is not configured. */
export function pushConfigured(): boolean {
  if (ready) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:hello@lightgrowthacademy.com";
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subject, pub, priv);
  ready = true;
  return true;
}

export interface PushTarget {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Sends one message to one device. Returns "gone" when the browser says the device no longer exists. */
export async function sendPush(target: PushTarget, msg: PushMessage): Promise<"ok" | "gone"> {
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(msg),
      { TTL: 60 * 60 * 12, urgency: "normal" },
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    throw e;
  }
}
