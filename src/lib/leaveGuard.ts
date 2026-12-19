/**
 * Unsaved work on a page and in-app navigation that goes through
 * router.push (the command palette), which no link click or beforeunload
 * sees. A page with unsaved work registers a guard; navigators ask it first.
 */
let guard: ((href: string) => boolean) | null = null;

export function setLeaveGuard(g: ((href: string) => boolean) | null): void {
  guard = g;
}

/** True when it is fine to go to href. */
export const mayLeave = (href: string): boolean => !guard || guard(href);
