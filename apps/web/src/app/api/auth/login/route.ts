import { NextResponse } from "next/server";
import { cookieShouldBeSecure, ensureOwner, login, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/origin";
import { getDb } from "@/db/client";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  try {
    getDb();
    await ensureOwner();
  } catch {
    return NextResponse.json({ error: "The notebook database is unavailable." }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { username?: string; password?: string } | null;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const result = await login(body?.username || "", body?.password || "", ip);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const response = NextResponse.json({ ok: true, username: result.user.username });
  response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions(cookieShouldBeSecure(request)));
  return response;
}
