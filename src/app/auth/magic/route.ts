import { connection, NextResponse } from "next/server";
import { SESSION_COOKIE, consumeLoginLink } from "@/lib/auth";

/** Opening a LOGIN link: trade the one-time token for a session cookie. */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const session = token ? await consumeLoginLink(token) : null;
  if (!session) return NextResponse.redirect(new URL("/login?error=expired", url.origin));

  const res = NextResponse.redirect(new URL("/staff", url.origin));
  res.cookies.set(SESSION_COOKIE, session.sessionId, {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
  return res;
}
