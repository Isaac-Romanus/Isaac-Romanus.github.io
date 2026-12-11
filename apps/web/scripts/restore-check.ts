import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { databasePath } from "../src/lib/paths";

function main(): void {
  const dir = path.join(path.dirname(databasePath()), "backups");
  if (!fs.existsSync(dir)) {
    throw new Error("No backup directory exists yet. Run npm run backup first.");
  }
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".sqlite"))
    .map((name) => ({ name, time: fs.statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  if (!files.length) throw new Error("No backup files were found.");
  const target = path.join(dir, files[0].name);
  const copy = new Database(target, { readonly: true, fileMustExist: true });
  try {
    const row = copy.prepare("SELECT COUNT(*) AS n FROM sqlite_master").get() as { n: number };
    if (!row.n) throw new Error("The newest backup has no schema.");
    console.log(`Restore check passed for ${target}`);
  } finally {
    copy.close();
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Restore check failed.");
  process.exit(1);
}
