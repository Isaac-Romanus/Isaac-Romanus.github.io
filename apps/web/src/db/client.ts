import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { databasePath } from "@/lib/paths";
import { applyMigrations } from "@/db/migrate";

let db: Database.Database | null = null;
let openedPath: string | null = null;
let shutdownHooked = false;

function hookShutdown(): void {
  if (shutdownHooked) return;
  shutdownHooked = true;
  const stop = () => {
    try {
      checkpointWal();
    } catch {
      // Shutdown continues even if the checkpoint fails.
    }
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

export function getDb(): Database.Database {
  const file = databasePath();
  if (db && openedPath === file) return db;
  if (db) {
    db.close();
    db = null;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  applyMigrations(db);
  openedPath = file;
  hookShutdown();
  return db;
}

export function closeDb(): void {
  if (!db) return;
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    // Closing still proceeds if the checkpoint cannot run.
  }
  db.close();
  db = null;
  openedPath = null;
}

export function checkpointWal(): void {
  if (!db) return;
  db.pragma("wal_checkpoint(TRUNCATE)");
}
