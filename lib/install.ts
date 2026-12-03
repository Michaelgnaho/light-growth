"use client";
import { useCallback, useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser fires `beforeinstallprompt` once, early. We keep it at module level so a button that
// mounts later (or after a client-side navigation) can still use it.
let saved: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
let started = false;

/** Called once from the root layout so the event is never missed. */
export function startInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    saved = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    saved = null;
    installed = true;
    notify();
  });
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export type Platform = "ios" | "android" | "desktop";

export function useInstall() {
  const [ready, setReady] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [iosBrowserOk, setIosBrowserOk] = useState(true);

  useEffect(() => {
    startInstallCapture();
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(ios ? "ios" : /android/i.test(ua) ? "android" : "desktop");
    // On iPhone only Safari can add to the home screen (Chrome, Firefox and in-app browsers cannot).
    setIosBrowserOk(!ios || (/safari/i.test(ua) && !/crios|fxios|edgios|instagram|fban|fbav|line\//i.test(ua)));
    const sync = () => {
      setCanPrompt(saved !== null);
      setStandalone(installed || isStandalone());
    };
    sync();
    setReady(true);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!saved) return "unavailable";
    const evt = saved;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    saved = null;
    if (outcome === "accepted") installed = true;
    notify();
    return outcome;
  }, []);

  return { ready, canPrompt, standalone, platform, iosBrowserOk, install };
}
