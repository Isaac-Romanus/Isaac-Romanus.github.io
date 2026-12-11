import fs from "node:fs";
import path from "node:path";
import { currentUser, unauthorized } from "@/lib/request-auth";
import { repoRoot } from "@/lib/paths";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { path: parts } = await context.params;
  const relative = parts.join("/");
  if (relative.includes("..")) return new Response("Not found", { status: 404 });
  const root = path.resolve(repoRoot(), "assets/images");
  const full = path.resolve(root, relative);
  if ((full !== root && !full.startsWith(root + path.sep)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    return new Response("Not found", { status: 404 });
  }
  const type = TYPES[path.extname(full).toLowerCase()] || "application/octet-stream";
  return new Response(fs.readFileSync(full), {
    headers: { "Content-Type": type, "Cache-Control": "private, no-store" },
  });
}
