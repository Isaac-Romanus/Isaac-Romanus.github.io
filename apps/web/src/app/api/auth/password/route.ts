import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { changePassword, SESSION_COOKIE } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value || "";
  const body = (await request.json().catch(() => null)) as {
    currentPassword?: string;
    newPassword?: string;
  } | null;
  const result = await changePassword(user.id, body?.currentPassword || "", body?.newPassword || "", token);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
