"use client";

/** Whether Privacy Mode is on, for its switch. An external store like cost-qty-store.ts; PrivacyProvider does the hiding. */
const KEY = "privacy_mode";
const EVENT = "toggle-privacy";

export function getPrivacySnapshot(): boolean {
  try {
    return localStorage.getItem(KEY) === "true";
  } catch {
    return false;
  }
}
export const getPrivacyServerSnapshot = () => false;

export function setPrivacy(active: boolean) {
  try {
    localStorage.setItem(KEY, String(active));
  } catch {
    /* ignore: it simply will not be remembered */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { active } }));
}

export function subscribePrivacy(l: () => void) {
  window.addEventListener(EVENT, l);
  return () => window.removeEventListener(EVENT, l);
}
