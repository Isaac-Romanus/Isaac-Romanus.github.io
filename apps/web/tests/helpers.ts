import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../src/db/client";
import { createUser } from "../src/lib/auth";
import { importQuestions } from "../src/lib/import-questions";

export async function withDatabase<T>(fn: () => Promise<T> | T): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pn-web-"));
  process.env.DATABASE_PATH = path.join(dir, "notebook.sqlite");
  process.env.UPLOAD_DIR = path.join(dir, "uploads");
  process.env.CONTENT_ROOT = path.resolve(__dirname, "../../..");
  closeDb();
  getDb();
  try {
    return await fn();
  } finally {
    closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function seededUser() {
  importQuestions();
  return createUser("isaac", "correct-horse-battery", "owner");
}
