import { NextResponse } from "next/server";
import { recoverAccount } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    username?: string;
    code?: string;
    password?: string;
  } | null;
  const result = await recoverAccount(body?.username || "", body?.code || "", body?.password || "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, recoveryCode: result.recoveryCode });
}
