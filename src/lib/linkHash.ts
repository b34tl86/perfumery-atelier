import type { LinkKind } from "./invites";

/**
 * One-time links look like /invite#invite.<token> and /invite#reset.<token>.
 * A browser never sends what follows the #, so the token stays out of server
 * logs. Null for anything that is not a whole link.
 */
export function parseLinkHash(hash: string): { kind: LinkKind; token: string } | null {
  const found = /^#(invite|reset)\.([\w-]{43})$/.exec(hash);
  return found && { kind: found[1] as LinkKind, token: found[2] };
}
