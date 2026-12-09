import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export const proxy = clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;
  const diaryPage = pathname === "/entries" || pathname.startsWith("/entries/") ||
    pathname === "/settings" || pathname === "/trash";
  const signedOut = diaryPage && !(await auth()).userId;
  const response = signedOut
    ? NextResponse.redirect(new URL("/login", request.url))
    : NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}, { signInUrl: "/login", signUpUrl: "/sign-up" });

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
