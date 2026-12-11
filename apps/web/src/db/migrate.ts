import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

function migrationsDir(): string {
  const candidates = [
    path.join(process.cwd(), "src/db/migrations"),
    path.join(process.cwd(), "apps/web/src/db/migrations"),
    path.join(__dirname, "migrations"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

export function applyMigrations(db: Database.Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at INTEGER NOT NULL
  )`);
  const dir = migrationsDir();
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  const applied = new Set(
    db.prepare("SELECT id FROM schema_migrations").all().map((row) => (row as { id: string }).id),
  );
  const insert = db.prepare("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)");
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    const run = db.transaction(() => {
      db.exec(sql);
      insert.run(file, Date.now());
    });
    run();
  }
}
