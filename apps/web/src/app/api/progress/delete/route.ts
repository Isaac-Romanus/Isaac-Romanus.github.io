import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { deleteProgress } from "@/lib/progress-import";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  deleteProgress(user.id);
  return NextResponse.json({ ok: true });
}
