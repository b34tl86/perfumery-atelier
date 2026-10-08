import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPublicAddress } from "./supplierSource";

/**
 * Fetching a URL somebody typed, for sources that cannot be held to a domain
 * allowlist the way supplier pages are — a feed can live anywhere.
 *
 * The request is only made to a public address, redirects are followed by hand
 * so each hop is checked again, and the body is read up to a limit. Without
 * this a feed URL could point the server at its own network.
 */

const MAX_REDIRECTS = 5;

export interface PublicResponse {
  ok: boolean;
  status: number;
  /** Empty unless the response was ok. */
  body: string;
}

async function checkedPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Not a valid URL");
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    throw new Error("Only http and https addresses without credentials can be read");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("That address is not on the public internet");
  }
  return url;
}

async function readBounded(response: Response, maxBytes: number): Promise<string> {
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
    throw new Error("The response is too large to read");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error("The response is too large to read");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return text + decoder.decode();
}

export async function fetchPublic(
  rawUrl: string,
  options: { headers?: Record<string, string>; timeoutMs: number; maxBytes: number },
): Promise<PublicResponse> {
  // One deadline for the whole chain, so redirects cannot stretch it.
  const signal = AbortSignal.timeout(options.timeoutMs);
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await checkedPublicUrl(current);
    const response = await fetch(url, {
      headers: options.headers,
      cache: "no-store",
      redirect: "manual",
      signal,
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { ok: false, status: response.status, body: "" };
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) return { ok: false, status: response.status, body: "" };
    return { ok: true, status: response.status, body: await readBounded(response, options.maxBytes) };
  }
  throw new Error("Too many redirects");
}
