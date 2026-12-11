import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { importProfileBackup, listBackupProfiles } from "@/lib/progress-import";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as {
    raw?: string;
    profileId?: string;
    replace?: boolean;
    listOnly?: boolean;
  };
  const raw = body.raw || "";
  if (body.listOnly) {
    const listed = listBackupProfiles(raw);
    if (!listed.ok) return NextResponse.json({ error: listed.error }, { status: 400 });
    return NextResponse.json(listed);
  }
  const result = importProfileBackup(user.id, raw, body.profileId || "", Boolean(body.replace));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}
