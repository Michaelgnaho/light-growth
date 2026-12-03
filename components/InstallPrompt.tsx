"use client";
import { useEffect, useState } from "react";
import { useInstall } from "@/lib/install";

/** The banner at the top of the member screens. The same install logic as InstallButton, with "Not now". */
export default function InstallPrompt() {
  const { ready, canPrompt, standalone, platform, install } = useInstall();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setHidden(!!localStorage.getItem("lga-install-dismissed"));
  }, []);

  function dismiss() {
    localStorage.setItem("lga-install-dismissed", "1");
    setHidden(true);
  }

  const ios = platform === "ios";
  if (!ready || hidden || standalone || (!canPrompt && !ios)) return null;
  return (
    <div className="banner install">
      <div>
        <strong>Install the app</strong>
        <div className="muted">
          {canPrompt ? "Add Light Growth Academy to your home screen." : "Tap Share, then “Add to Home Screen”."}
        </div>
      </div>
      <div className="row">
        {canPrompt && (
          <button
            className="btn btn-primary small"
            onClick={async () => {
              const r = await install();
              if (r === "accepted") dismiss();
            }}
          >
            Install
          </button>
        )}
        <button className="btn small" onClick={dismiss} aria-label="Dismiss install message">
          Not now
        </button>
      </div>
    </div>
  );
}
