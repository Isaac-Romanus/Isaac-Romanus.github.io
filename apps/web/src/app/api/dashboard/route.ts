import { NextResponse } from "next/server";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { dashboard } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return unauthorized();
  return NextResponse.json(dashboard(user.id));
}
