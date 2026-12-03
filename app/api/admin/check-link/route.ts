import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function isPrivate(ip: string): boolean {
  if (ip.includes(":")) {
    const l = ip.toLowerCase();
    return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:127.") || l.startsWith("::ffff:10.") || l.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Admin-only "is this sermon link still alive?" check (spec 4.5 nice-to-have). Refuses addresses inside our own network. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("roles").eq("id", user.id).single<{ roles: string[] }>();
  if (!me?.roles.includes("admin")) return NextResponse.json({ error: "Admins only" }, { status: 403 });

  const { url } = (await request.json().catch(() => ({}))) as { url?: string };
  let target: URL;
  try {
    target = new URL(String(url));
    if (target.protocol !== "https:" && target.protocol !== "http:") throw new Error();
  } catch {
    return NextResponse.json({ ok: false, error: "Not a valid web link" });
  }
  try {
    const host = target.hostname.replace(/^\[|\]$/g, "");
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (addrs.length === 0 || addrs.some((a) => isPrivate(a.address))) return NextResponse.json({ ok: false, error: "That address cannot be checked" });
  } catch {
    return NextResponse.json({ ok: false, error: "The website name was not found" });
  }

  const attempt = async (method: "HEAD" | "GET") => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 7000);
    try {
      return await fetch(target, { method, redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "LightGrowthLinkCheck/1.0" } });
    } finally {
      clearTimeout(t);
    }
  };
  try {
    let res = await attempt("HEAD");
    if (res.status === 405 || res.status === 403 || res.status === 400) res = await attempt("GET");
    // Redirects count as alive. Some big sites refuse bots (403/429); treat those as inconclusive but alive.
    const ok = res.status < 400 || res.status === 403 || res.status === 429;
    return NextResponse.json({ ok, status: res.status });
  } catch {
    return NextResponse.json({ ok: false, error: "The website did not answer" });
  }
}
