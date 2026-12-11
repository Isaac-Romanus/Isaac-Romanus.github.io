import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { allowQuizSubmit } from "@/lib/rate-limit";
import { submitPractice } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  if (!allowQuizSubmit(user.id)) {
    return NextResponse.json({ error: "Too many answers. Pause briefly and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    sessionId?: string;
    questionId?: string;
    selectedKey?: string;
  };
  try {
    const result = submitPractice(user.id, body.sessionId || "", body.questionId || "", body.selectedKey || "");
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "The notebook database is unavailable." }, { status: 503 });
  }
}
