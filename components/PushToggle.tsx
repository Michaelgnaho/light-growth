"use client";
import { useEffect, useState } from "react";
import { currentPushState, disablePush, enablePush, needsHomeScreenInstall, type PushState } from "@/lib/push-client";

/** Turns notifications on or off for THIS device. */
export default function PushToggle() {
  const [state, setState] = useState<PushState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [needsInstall, setNeedsInstall] = useState(false);

  useEffect(() => {
    setNeedsInstall(needsHomeScreenInstall());
    currentPushState().then(setState);
  }, []);

  if (state === "loading") return null;

  if (needsInstall && state === "unsupported") {
    return (
      <p className="muted">
        On an iPhone, add Light Growth Academy to your Home Screen first (Share, then Add to Home Screen). Then open it from there to turn on notifications.
      </p>
    );
  }
  if (state === "unsupported") return <p className="muted">This browser cannot show notifications. Try Chrome, Edge, Firefox or Safari, or install the app.</p>;
  if (state === "unconfigured") return <p className="muted">Notifications are not switched on for this app yet.</p>;

  return (
    <div className="stack">
      {state === "denied" ? (
        <p className="muted">Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.</p>
      ) : state === "on" ? (
        <>
          <p>Notifications are <strong>on</strong> for this device.</p>
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await disablePush();
                setState(await currentPushState());
                setMsg(null);
                setBusy(false);
              }}
            >
              Turn off on this device
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">Get a notification on this device when your tasks are ready, when it is time to report, and when your buddy writes to you.</p>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMsg(await enablePush());
                setState(await currentPushState());
                setBusy(false);
              }}
            >
              Turn on notifications
            </button>
          </div>
        </>
      )}
      {msg && (
        <div className="banner error" role="alert">
          {msg}
        </div>
      )}
    </div>
  );
}
