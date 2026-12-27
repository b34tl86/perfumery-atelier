/** What a right password leads to: a code, setting up codes first, or straight in. */
export function nextStep(user: {
  role: string;
  totpEnabledAt: Date | null;
  twoStepRequired: boolean;
}): "verify" | "setup" | "done" {
  if (user.totpEnabledAt) return "verify";
  return user.role === "owner" || user.twoStepRequired ? "setup" : "done";
}

/** Only a path on this site: a sign-in link must not be a way to send someone elsewhere. */
export function safeNext(raw: string): string {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  try {
    const url = new URL(raw, "http://atelier.invalid");
    if (url.origin !== "http://atelier.invalid") return "/";
    if (/^\/(login|register|reset|invite)(\/|$)/.test(url.pathname)) return "/";
    // Tidying "/x/..//host" leaves "//host", which is another site.
    if (url.pathname.startsWith("//")) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}
