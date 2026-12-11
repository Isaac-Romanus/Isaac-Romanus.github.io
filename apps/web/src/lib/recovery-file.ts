import fs from "node:fs";
import path from "node:path";
import { databasePath } from "@/lib/paths";

export function recoveryCodePath(): string {
  return path.join(path.dirname(databasePath()), "owner-recovery-code.txt");
}

/** Store a recovery code once, readable only by the owner of the data directory. */
export function writeRecoveryCode(code: string): string {
  const file = recoveryCodePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${code}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return file;
}
