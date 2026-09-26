"use client";

import { useEffect } from "react";

/** Registers the service worker so the app installs and opens offline-shell. */
export function PWARegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;
    const register = () =>
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // An unavailable service worker must never break the app.
      });
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
