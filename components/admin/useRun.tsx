"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Result {
  error: { message: string } | null;
  data?: unknown;
}
export type Notice = { ok: boolean; text: string } | null;

/** Runs one Supabase call, shows its error or a success message, then refreshes the page data. */
export function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function run(fn: () => PromiseLike<Result>, done: string | ((data: unknown) => string) = "Saved.") {
    setBusy(true);
    setNotice(null);
    let res: Result;
    try {
      res = await fn();
    } catch (e) {
      res = { error: { message: e instanceof Error ? e.message : "Something went wrong." } };
    }
    setBusy(false);
    if (res.error) {
      setNotice({ ok: false, text: res.error.message });
      return null;
    }
    setNotice({ ok: true, text: typeof done === "function" ? done(res.data) : done });
    router.refresh();
    return res;
  }
  return { run, busy, notice, setNotice };
}

export function NoticeBanner({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <div className={`banner${notice.ok ? "" : " error"}`} role={notice.ok ? "status" : "alert"}>
      {notice.text}
    </div>
  );
}
