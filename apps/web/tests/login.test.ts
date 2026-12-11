import { describe, expect, it } from "vitest";
import { getDb } from "../src/db/client";
import {
  createUser,
  deleteSession,
  ensureOwner,
  login,
  LOGIN_ERROR,
  recoverAccount,
  sessionUser,
} from "../src/lib/auth";
import { withDatabase } from "./helpers";

describe("login", () => {
  it("creates the owner from environment credentials and hashes with Argon2id", async () => {
    await withDatabase(async () => {
      process.env.OWNER_USERNAME = "isaac";
      process.env.OWNER_PASSWORD = "owner-password-1";
      const created = await ensureOwner();
      expect(created.created).toBe(true);
      expect(created.recoveryCode).toBeTruthy();
      const row = getDb().prepare("SELECT password_hash FROM users WHERE username = ?").get("isaac") as { password_hash: string };
      expect(row.password_hash.startsWith("$argon2id$")).toBe(true);
      expect(row.password_hash).not.toContain("owner-password-1");
      const again = await ensureOwner();
      expect(again.created).toBe(false);
      const count = getDb().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
      expect(count.n).toBe(1);
    });
  });

  it("rejects bad credentials with the same message and rejects the old public passphrase", async () => {
    await withDatabase(async () => {
      await createUser("isaac", "owner-password-1", "owner");
      const badUser = await login("nobody", "owner-password-1", "127.0.0.1");
      const badPass = await login("isaac", "wrong-password", "127.0.0.1");
      const oldGate = await login("isaac", "Stockholm", "127.0.0.1");
      expect(badUser.ok).toBe(false);
      expect(badPass.ok).toBe(false);
      expect(oldGate.ok).toBe(false);
      if (!badUser.ok && !badPass.ok && !oldGate.ok) {
        expect(badUser.error).toBe(LOGIN_ERROR);
        expect(badPass.error).toBe(LOGIN_ERROR);
        expect(oldGate.error).toBe(LOGIN_ERROR);
      }
    });
  });

  it("creates a session, reads it back, and deletes it on logout", async () => {
    await withDatabase(async () => {
      await createUser("isaac", "owner-password-1", "owner");
      const result = await login("isaac", "owner-password-1", "127.0.0.1");
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const stored = getDb().prepare("SELECT token_hash FROM sessions").get() as { token_hash: string };
      expect(stored.token_hash).not.toBe(result.token);
      expect(sessionUser(result.token)?.username).toBe("isaac");
      deleteSession(result.token);
      expect(sessionUser(result.token)).toBeNull();
      const remaining = getDb().prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number };
      expect(remaining.n).toBe(0);
    });
  });

  it("locks the account after 8 failed attempts", async () => {
    await withDatabase(async () => {
      await createUser("isaac", "owner-password-1", "owner");
      for (let i = 0; i < 8; i += 1) {
        await login("isaac", "wrong-password", "10.0.0.8");
      }
      const locked = await login("isaac", "owner-password-1", "10.0.0.8");
      expect(locked.ok).toBe(false);
    });
  });

  it("recovers with a one-time code and rejects reuse", async () => {
    await withDatabase(async () => {
      const created = await createUser("isaac", "owner-password-1", "owner");
      const recovered = await recoverAccount("isaac", created.recoveryCode, "replacement-password");
      expect(recovered.ok).toBe(true);
      const reused = await recoverAccount("isaac", created.recoveryCode, "another-password");
      expect(reused.ok).toBe(false);
      const signedIn = await login("isaac", "replacement-password", "127.0.0.1");
      expect(signedIn.ok).toBe(true);
    });
  });
});
