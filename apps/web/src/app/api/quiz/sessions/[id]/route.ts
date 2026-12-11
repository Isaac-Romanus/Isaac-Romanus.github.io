import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { endQuizSession, getQuizSession, saveQuizProgress } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const session = getQuizSession(user.id, id);
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  return NextResponse.json(session);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { index?: number; end?: boolean };
  if (body.end) {
    const ended = endQuizSession(user.id, id);
    if (!ended.ok) return NextResponse.json({ error: ended.error }, { status: ended.status });
    return NextResponse.json({ ok: true });
  }
  const result = saveQuizProgress(user.id, id, Number(body.index || 0));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
