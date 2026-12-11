import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/origin";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { saveCustomQuestion, storeCustomImage, type CustomInput } from "@/lib/custom-questions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return unauthorized();
  const contentType = request.headers.get("content-type") || "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const questionId = String(form.get("questionId") || "");
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "An image file is required." }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const stored = storeCustomImage(
        user.id,
        questionId,
        file.type,
        bytes,
        String(form.get("alt") || file.name || "Question image"),
        String(form.get("caption") || ""),
      );
      return NextResponse.json(stored);
    }
    const body = (await request.json()) as CustomInput;
    const saved = saveCustomQuestion(user.id, body);
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the question.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
