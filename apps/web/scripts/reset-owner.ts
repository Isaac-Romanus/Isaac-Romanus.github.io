import { getDb, closeDb } from "../src/db/client";
import { resetOwnerAccess } from "../src/lib/auth";
import { writeRecoveryCode } from "../src/lib/recovery-file";

async function main() {
  const password = process.env.OWNER_PASSWORD;
  if (!password) {
    console.error("Set OWNER_PASSWORD to the new password before resetting access.");
    process.exit(1);
  }
  getDb();
  const result = await resetOwnerAccess(password);
  const file = writeRecoveryCode(result.recoveryCode);
  console.log(`Owner access reset. New recovery code written once to ${file}`);
  closeDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Reset failed.");
  process.exit(1);
});
