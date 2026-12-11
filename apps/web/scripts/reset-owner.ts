import { getDb, closeDb } from "../src/db/client";
import { resetOwnerAccess } from "../src/lib/auth";

async function main() {
  const password = process.env.OWNER_PASSWORD;
  if (!password) {
    console.error("Set OWNER_PASSWORD to the new password before resetting access.");
    process.exit(1);
  }
  getDb();
  const result = await resetOwnerAccess(password);
  console.log(`Owner access reset. New recovery code (shown once): ${result.recoveryCode}`);
  closeDb();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Reset failed.");
  process.exit(1);
});
