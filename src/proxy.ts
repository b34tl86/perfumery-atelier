import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/lib/session";

/**
 * Sends signed-out visitors to the sign-in page before anything renders.
 * This is the early turn-away, not the lock: pages and server actions each
 * call requireSession() themselves.
 */
export function proxy(request: NextRequest) {
  if (readSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new NextResponse("Sign in required", { status: 401 });
  }
  const { pathname, search } = request.nextUrl;
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the sign-in, invitation, sign-up and password-reset pages, the offline shell the service worker
  // precaches, and the static files a signed-out browser needs to draw them.
  matcher: [
    "/((?!login$|login/verify$|login/setup$|invite$|register$|reset$|offline$|_next/static|_next/image|favicon\\.ico$|manifest\\.webmanifest$|sw\\.js$|icon\\.svg$|icon-192\\.png$|icon-512\\.png$|icon-maskable-512\\.png$|apple-touch-icon\\.png$|lamp/[a-z-]+\\.(?:jpg|png)$).*)",
  ],
};
