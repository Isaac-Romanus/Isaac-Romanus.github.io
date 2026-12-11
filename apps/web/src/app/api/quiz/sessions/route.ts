import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { startQuizSession, type StartInput } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = ((await request.json().catch(() => ({}))) || {}) as StartInput;
  try {
    const session = startQuizSession(user.id, body);
    return NextResponse.json(session);
  } catch {
    return NextResponse.json({ error: "The notebook database is unavailable." }, { status: 503 });
  }
}
