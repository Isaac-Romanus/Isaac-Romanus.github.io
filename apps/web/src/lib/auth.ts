import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { hashPassword, passwordMeetsPolicy, verifyPassword } from "@/lib/password";
import { hashToken, newId, normalizeRecoveryCode, randomToken, recoveryCode } from "@/lib/ids";
import { allowLoginAttempt } from "@/lib/rate-limit";
import { writeRecoveryCode } from "@/lib/recovery-file";
import { hashPassword as hashForDummy } from "@/lib/password";

export const SESSION_COOKIE = "pn_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const LOGIN_ERROR = "Invalid username or password.";
const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60 * 1000;

export type SessionUser = {
  id: string;
  username: string;
  role: string;
};

type UserRow = {
  id: string;
  username: string;
  password_hash: string;
  role: string;
  failed_login_count: number;
  locked_until: number | null;
};

function dbOr(provided?: Database.Database): Database.Database {
  return provided || getDb();
}

function issueRecovery(db: Database.Database, userId: string): string {
  const code = recoveryCode();
  db.prepare("UPDATE recovery_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL").run(
    Date.now(),
    userId,
  );
  db.prepare(
    "INSERT INTO recovery_codes (user_id, code_hash, used_at, created_at) VALUES (?, ?, NULL, ?)",
  ).run(userId, hashToken(normalizeRecoveryCode(code)), Date.now());
  return code;
}

export async function ensureOwner(db?: Database.Database): Promise<{ created: boolean; recoveryCode?: string }> {
  const database = dbOr(db);
  const owner = database.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").get();
  if (owner) return { created: false };

  const username = process.env.OWNER_USERNAME;
  const password = process.env.OWNER_PASSWORD;
  if (!username || !password) return { created: false };
  if (!passwordMeetsPolicy(password)) {
    throw new Error("OWNER_PASSWORD must be at least 10 characters.");
  }
  const id = newId();
  const passwordHash = await hashPassword(password);
  database
    .prepare(
      `INSERT INTO users (id, username, password_hash, role, created_at, failed_login_count, locked_until)
       VALUES (?, ?, ?, 'owner', ?, 0, NULL)`,
    )
    .run(id, username, passwordHash, Date.now());
  const code = issueRecovery(database, id);
  const file = writeRecoveryCode(code);
  console.log(`Owner account created. Recovery code written once to ${file}`);
  return { created: true, recoveryCode: code };
}

export async function createUser(
  username: string,
  password: string,
  role: "owner" | "member",
  db?: Database.Database,
): Promise<{ id: string; recoveryCode: string }> {
  if (!passwordMeetsPolicy(password)) {
    throw new Error("Password must be at least 10 characters.");
  }
  const database = dbOr(db);
  const id = newId();
  database
    .prepare(
      `INSERT INTO users (id, username, password_hash, role, created_at, failed_login_count, locked_until)
       VALUES (?, ?, ?, ?, ?, 0, NULL)`,
    )
    .run(id, username, await hashPassword(password), role, Date.now());
  return { id, recoveryCode: issueRecovery(database, id) };
}

export function createSession(userId: string, db?: Database.Database): string {
  const database = dbOr(db);
  const token = randomToken();
  const now = Date.now();
  database
    .prepare(
      "INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(newId(), userId, hashToken(token), now + SESSION_TTL_MS, now);
  return token;
}

export function sessionUser(token: string | undefined | null, db?: Database.Database): SessionUser | null {
  if (!token) return null;
  const database = dbOr(db);
  const row = database
    .prepare(
      `SELECT sessions.id AS session_id, sessions.expires_at, users.id, users.username, users.role
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ?`,
    )
    .get(hashToken(token)) as
    | { session_id: string; expires_at: number; id: string; username: string; role: string }
    | undefined;
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    database.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
    return null;
  }
  database
    .prepare("UPDATE sessions SET expires_at = ? WHERE id = ?")
    .run(Date.now() + SESSION_TTL_MS, row.session_id);
  return { id: row.id, username: row.username, role: row.role };
}

export function deleteSession(token: string | undefined | null, db?: Database.Database): void {
  if (!token) return;
  dbOr(db).prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export async function login(
  username: string,
  password: string,
  ip: string,
  db?: Database.Database,
): Promise<{ ok: true; token: string; user: SessionUser } | { ok: false; error: string; status: number }> {
  if (!allowLoginAttempt(ip)) {
    return { ok: false, error: "Too many login attempts. Try again later.", status: 429 };
  }
  const database = dbOr(db);
  const user = database.prepare("SELECT * FROM users WHERE username = ?").get(username) as UserRow | undefined;
  const now = Date.now();
  if (user?.locked_until && user.locked_until > now) {
    return { ok: false, error: LOGIN_ERROR, status: 401 };
  }
  const valid = user ? await verifyPassword(user.password_hash, password) : false;
  if (!user || !valid) {
    if (user) {
      const failed = user.failed_login_count + 1;
      const lockedUntil = failed >= LOCK_AFTER ? now + LOCK_MS : null;
      database
        .prepare("UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?")
        .run(failed >= LOCK_AFTER ? 0 : failed, lockedUntil, user.id);
    } else {
      // Keep timing closer to a real verification without revealing account existence.
      await verifyPassword(await dummyPasswordHash(), password);
    }
    return { ok: false, error: LOGIN_ERROR, status: 401 };
  }
  database.prepare("UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?").run(user.id);
  const token = createSession(user.id, database);
  return { ok: true, token, user: { id: user.id, username: user.username, role: user.role } };
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentToken: string,
  db?: Database.Database,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!passwordMeetsPolicy(newPassword)) {
    return { ok: false, error: "Password must be at least 10 characters." };
  }
  const database = dbOr(db);
  const user = database.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
  if (!user || !(await verifyPassword(user.password_hash, currentPassword))) {
    return { ok: false, error: "Current password is incorrect." };
  }
  database.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(await hashPassword(newPassword), userId);
  database
    .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
    .run(userId, hashToken(currentToken));
  return { ok: true };
}

export async function recoverAccount(
  username: string,
  code: string,
  newPassword: string,
  db?: Database.Database,
): Promise<{ ok: true; recoveryCode: string } | { ok: false; error: string }> {
  if (!passwordMeetsPolicy(newPassword)) {
    return { ok: false, error: "Password must be at least 10 characters." };
  }
  const database = dbOr(db);
  const user = database.prepare("SELECT * FROM users WHERE username = ?").get(username) as UserRow | undefined;
  if (!user) return { ok: false, error: "Recovery failed." };
  const hash = hashToken(normalizeRecoveryCode(code));
  const row = database
    .prepare(
      "SELECT rowid AS rid, used_at FROM recovery_codes WHERE user_id = ? AND code_hash = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(user.id, hash) as { rid: number; used_at: number | null } | undefined;
  if (!row || row.used_at) return { ok: false, error: "Recovery failed." };
  database.prepare("UPDATE recovery_codes SET used_at = ? WHERE rowid = ?").run(Date.now(), row.rid);
  database
    .prepare("UPDATE users SET password_hash = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?")
    .run(await hashPassword(newPassword), user.id);
  database.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
  return { ok: true, recoveryCode: issueRecovery(database, user.id) };
}

export async function resetOwnerAccess(
  newPassword: string,
  db?: Database.Database,
): Promise<{ recoveryCode: string }> {
  if (!passwordMeetsPolicy(newPassword)) {
    throw new Error("Password must be at least 10 characters.");
  }
  const database = dbOr(db);
  const owner = database.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").get() as
    | { id: string }
    | undefined;
  if (!owner) throw new Error("No owner account exists.");
  database
    .prepare("UPDATE users SET password_hash = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?")
    .run(await hashPassword(newPassword), owner.id);
  database.prepare("DELETE FROM sessions WHERE user_id = ?").run(owner.id);
  return { recoveryCode: issueRecovery(database, owner.id) };
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

let dummyHashPromise: Promise<string> | null = null;

function dummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) dummyHashPromise = hashForDummy("unused-password-for-timing");
  return dummyHashPromise;
}

export function cookieShouldBeSecure(request: Request): boolean {
  if (process.env.COOKIE_SECURE === "false" && process.env.NODE_ENV !== "production") return false;
  if (process.env.NODE_ENV !== "production") {
    const proto = request.headers.get("x-forwarded-proto");
    return proto === "https";
  }
  return true;
}
