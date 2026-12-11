import { NextResponse } from "next/server";
import { recoverAccount } from "@/lib/auth";
import { clientKey } from "@/lib/client-key";
import { assertSameOrigin } from "@/lib/origin";
import { allowRecoveryAttempt } from "@/lib/rate-limit";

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
  const username = body?.username || "";
  if (!allowRecoveryAttempt(`${clientKey(request.headers)}:${username.toLowerCase()}`)) {
    return NextResponse.json({ error: "Recovery failed." }, { status: 429 });
  }
  const result = await recoverAccount(username, body?.code || "", body?.password || "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, recoveryCode: result.recoveryCode });
}
