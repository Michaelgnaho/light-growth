import { createClient } from "@/lib/supabase/server";
import type { Person } from "@/lib/admin-types";

export type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Every profile. Admins can read all of them (RLS), so this is only called from admin pages. */
export async function loadPeople(supabase: ServerClient): Promise<Person[]> {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .order("full_name");
  return (data ?? []) as Person[];
}

export function nameMap(people: Person[]): Map<string, string> {
  return new Map(people.map((p) => [p.id, p.full_name]));
}

/** Today's date in the community time zone, as YYYY-MM-DD. */
export function todayIn(tz: string): string {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone: tz });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "–";
  const d = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: value.length === 10 ? "UTC" : undefined,
  });
}

export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "–";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
