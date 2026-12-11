import { currentUser, unauthorized } from "@/lib/request-auth";
import { bankCounts } from "@/lib/questions";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return unauthorized();
  return Response.json(bankCounts());
}
