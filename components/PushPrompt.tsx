"use client";
import { useEffect, useState } from "react";
import { currentPushState, enablePush, type PushState } from "@/lib/push-client";

const DISMISSED = "lga-push-dismissed";

/** A small card on the main pages that asks once to turn notifications on. */
export default function PushPrompt() {
  const [state, setState] = useState<PushState | "loading">("loading");
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem(DISMISSED) === "1");
    } catch {
      setHidden(false);
    }
    currentPushState().then(setState);
  }, []);

  if (hidden || state !== "off") return null;

  return (
    <section className="card stack" aria-label="Turn on notifications">
      <strong>Never miss your tasks</strong>
      <p className="muted">Turn on notifications to hear when your tasks are ready and when your buddy writes to you.</p>
      <div className="row wrap">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const err = await enablePush();
            setMsg(err);
            setState(await currentPushState());
            setBusy(false);
          }}
        >
          Turn on notifications
        </button>
        <button
          className="btn"
          onClick={() => {
            try {
              localStorage.setItem(DISMISSED, "1");
            } catch {
              // Not saved; it will ask again next time.
            }
            setHidden(true);
          }}
        >
          Not now
        </button>
      </div>
      {msg && (
        <div className="banner error" role="alert">
          {msg}
        </div>
      )}
    </section>
  );
}
