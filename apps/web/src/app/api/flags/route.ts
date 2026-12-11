import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { toggleBookmark } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { questionId?: string };
  if (!body.questionId) return NextResponse.json({ error: "questionId is required." }, { status: 400 });
  const flagged = toggleBookmark(user.id, body.questionId);
  return NextResponse.json({ flagged });
}
