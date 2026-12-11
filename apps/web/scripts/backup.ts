import fs from "node:fs";
import path from "node:path";
import { getDb, closeDb } from "../src/db/client";
import { databasePath } from "../src/lib/paths";

async function main() {
  const db = getDb();
  const dir = path.join(path.dirname(databasePath()), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(dir, `notebook-${stamp}.sqlite`);
  await db.backup(target);
  fs.chmodSync(target, 0o600);
  const check = new (await import("better-sqlite3")).default(target, { readonly: true, fileMustExist: true });
  try {
    check.prepare("SELECT COUNT(*) AS n FROM sqlite_master").get();
  } finally {
    check.close();
  }
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".sqlite"))
    .map((name) => ({ name, time: fs.statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  for (const extra of files.slice(7)) {
    fs.unlinkSync(path.join(dir, extra.name));
  }
  console.log(`Backup written to ${target}`);
  closeDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Backup failed.");
  process.exit(1);
});
