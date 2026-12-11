import path from "node:path";
import fs from "node:fs";

export function repoRoot(): string {
  if (process.env.CONTENT_ROOT) return process.env.CONTENT_ROOT;
  const candidates = [
    path.resolve(process.cwd(), "../.."),
    path.resolve(process.cwd(), ".."),
    process.cwd(),
    "/app",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "_diseases"))) return candidate;
    if (fs.existsSync(path.join(candidate, "assets/data/questions/gi-liver.json"))) {
      return candidate;
    }
  }
  return path.resolve(process.cwd(), "../..");
}

export function databasePath(): string {
  return process.env.DATABASE_PATH || path.join(repoRoot(), "apps/web/data/notebook.sqlite");
}

export function uploadDir(): string {
  if (process.env.UPLOAD_DIR) return process.env.UPLOAD_DIR;
  return path.join(path.dirname(databasePath()), "uploads");
}
