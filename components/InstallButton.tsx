"use client";
import { useState } from "react";
import { useInstall } from "@/lib/install";

interface Props {
  /** "light" sits on the dark green hero, "solid" is the normal button, "gold" is the call-to-action colour. */
  variant?: "solid" | "light" | "gold";
  className?: string;
  label?: string;
  /** Show a small "installed" note instead of nothing when the app is already installed. */
  showInstalled?: boolean;
  /** Where the help text opens on tiny screens: inline below the button (default). */
  fullWidth?: boolean;
}

/**
 * "Install on this device" button.
 * - Chrome / Edge / Samsung Internet on Android and desktop: opens the browser's own install dialog.
 * - iPhone / iPad (Safari): shows the Share → Add to Home Screen steps, since iOS has no install dialog.
 * - Anything else: shows the matching "Install app / Add to Home screen" steps.
 */
export default function InstallButton({ variant = "solid", className = "", label = "Install on this device", showInstalled = false, fullWidth = false }: Props) {
  const { ready, canPrompt, standalone, platform, iosBrowserOk, install } = useInstall();
  const [help, setHelp] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!ready) return null;
  if (standalone) {
    return showInstalled ? (
      <p className="install-note" role="status">
        ✓ The app is installed on this device.
      </p>
    ) : null;
  }

  async function onClick() {
    setNote(null);
    if (canPrompt) {
      const r = await install();
      if (r === "accepted") setNote("Installing… you will find Light Growth on your home screen.");
      return;
    }
    setHelp((h) => !h);
  }

  const cls = variant === "light" ? "lp-btn lp-btn-ghost" : variant === "gold" ? "lp-btn lp-btn-gold" : "btn btn-primary";
  return (
    <div className={`install-btn${fullWidth ? " full" : ""} ${className}`.trim()}>
      <button type="button" className={`${cls} install-trigger`} onClick={onClick} aria-expanded={canPrompt ? undefined : help}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
        </svg>
        {label}
      </button>
      {note && (
        <p className="install-note" role="status">
          {note}
        </p>
      )}
      {help && !canPrompt && (
        <div className="install-help" role="region" aria-label="How to install">
          {platform === "ios" ? (
            iosBrowserOk ? (
              <ol>
                <li>
                  Tap the <b>Share</b> button <span aria-hidden="true">(the square with an arrow)</span> at the bottom of Safari.
                </li>
                <li>
                  Scroll down and tap <b>Add to Home Screen</b>.
                </li>
                <li>
                  Tap <b>Add</b>. Light Growth now opens full screen like any other app.
                </li>
              </ol>
            ) : (
              <p>
                On iPhone and iPad, installing only works from <b>Safari</b>. Open this page in Safari, then tap <b>Share</b> → <b>Add to Home Screen</b>.
              </p>
            )
          ) : platform === "android" ? (
            <ol>
              <li>
                Tap the browser menu <b>⋮</b> (top right).
              </li>
              <li>
                Tap <b>Install app</b> or <b>Add to Home screen</b>.
              </li>
              <li>Confirm. Light Growth now opens full screen like any other app.</li>
            </ol>
          ) : (
            <p>
              In Chrome or Edge, click the install icon <b>⊕</b> at the right end of the address bar, or open the browser menu and choose <b>Install Light Growth</b>. Safari: <b>File → Add to Dock</b>. If you do not see the option, open this site in Chrome or Edge.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
