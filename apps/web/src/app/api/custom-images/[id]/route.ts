import { currentUser, unauthorized } from "@/lib/request-auth";
import { readCustomImage } from "@/lib/custom-questions";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const image = readCustomImage(user.id, id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.mime,
      "Cache-Control": "private, no-store",
    },
  });
}
