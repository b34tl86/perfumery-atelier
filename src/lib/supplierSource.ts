import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export interface SupplierPage {
  title: string;
  text: string;
  url: string;
}

const ALLOWED_DOMAINS = [
  "basf.com",
  "bedoukian.com",
  "creatingperfume.com",
  "dsm-firmenich.com",
  "edenbotanicals.com",
  "fraterworks.com",
  "givaudan.com",
  "hermitageoils.com",
  "iff.com",
  "libertynatural.com",
  "mane.com",
  "pellwall.com",
  "perfumersapprentice.com",
  "perfumersworld.com",
  "perfumersupplyhouse.com",
  "robertet.com",
  "symrise.com",
  "takasago.com",
  "thegoodscentscompany.com",
];

const MAX_PAGE_BYTES = 1_000_000;
const MAX_PAGE_TEXT = 24_000;

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && Number(address.split(".")[2]) === 0) ||
      (a === 192 && b === 0 && Number(address.split(".")[2]) === 2) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && Number(address.split(".")[2]) === 100))) ||
      (a === 203 && b === 0 && Number(address.split(".")[2]) === 113)
    );
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized.startsWith("::ffff:")) return isPublicAddress(normalized.slice(7));
    const firstGroup = Number.parseInt(normalized.split(":")[0], 16);
    return firstGroup >= 0x2000 && firstGroup <= 0x3fff && !normalized.startsWith("2001:db8:");
  }
  return false;
}

async function checkedUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a valid supplier or manufacturer product page URL.");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const allowed = ALLOWED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  if (url.protocol !== "https:" || !allowed || url.username || url.password || url.port) {
    throw new Error("For safety, source pages must use HTTPS on a supported perfumery supplier or manufacturer domain.");
  }

  if (isIP(hostname)) throw new Error("IP-address source URLs are not supported.");
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("The source page does not resolve to a public address.");
  }
  return url;
}

async function readBounded(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_PAGE_BYTES) throw new Error("The supplier page is too large to read safely.");
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_PAGE_BYTES) {
        await reader.cancel();
        throw new Error("The supplier page is too large to read safely.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const content = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    content.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(content);
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code: string) => {
    if (code[0] === "#") {
      const number = code[1]?.toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isInteger(number) && number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[code.toLowerCase()] ?? entity;
  });
}

function pageText(html: string): { title: string; text: string } {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const visible = html
    .replace(/<(script|style|svg|noscript|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--([\s\S]*?)-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(visible).replace(/[\t\r ]+/g, " ").replace(/\n\s*/g, "\n").trim();
  return { title: title || "Supplier product page", text: text.slice(0, MAX_PAGE_TEXT) };
}

export async function fetchSupplierPage(sourceUrl: string): Promise<SupplierPage> {
  let current = sourceUrl;
  for (let redirect = 0; redirect <= 3; redirect++) {
    const url = await checkedUrl(current);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "perfumery-atelier/1.0" },
      cache: "no-store",
      redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirect === 3) throw new Error("The supplier page redirected too many times.");
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) throw new Error(`Supplier page returned HTTP ${response.status}.`);
    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      throw new Error("The selected source is not an HTML product page.");
    }
    const extracted = pageText(await readBounded(response));
    if (extracted.text.length < 80) throw new Error("Could not extract enough readable text from that product page.");
    return { ...extracted, url: url.toString() };
  }
  throw new Error("Could not load the supplier page.");
}
