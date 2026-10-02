import { hash } from "bcryptjs";
import { createPgClient } from "../src/db/connection";

/**
 * Test-only: put a seeded user's password back by writing a fresh bcrypt hash
 * (cost 12, the same as src/db/seeds) straight into the e2e database. Used
 * where the UI can't do it, e.g. restoring the 7-character demo password
 * after the 8-character minimum for new passwords.
 *
 * Needs DATABASE_URL (the CI e2e step has it). Refuses anything but the
 * seeded demo logins so it can't be pointed at a real user.
 */
export async function resetSeedUserPassword(email: string, password: string): Promise<void> {
  if (!email.endsWith("@demo.platen.app")) {
    throw new Error(`resetSeedUserPassword only resets seeded demo users, not ${email}`);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to reset a seed user's password");

  const sql = createPgClient(url, { max: 1 });
  try {
    const passwordHash = await hash(password, 12);
    const rows = await sql`
      UPDATE users SET password_hash = ${passwordHash}, must_change_password = false, updated_at = now()
      WHERE email = ${email}
      RETURNING id`;
    if (rows.length !== 1) throw new Error(`seed user ${email} not found`);
  } finally {
    await sql.end();
  }
}

/** Test-only: flag a seeded demo user as holding a one-time password (as tenant:create does). */
export async function setSeedUserMustChangePassword(email: string, value: boolean): Promise<void> {
  if (!email.endsWith("@demo.platen.app")) {
    throw new Error(`setSeedUserMustChangePassword only touches seeded demo users, not ${email}`);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const sql = createPgClient(url, { max: 1 });
  try {
    const rows = await sql`UPDATE users SET must_change_password = ${value} WHERE email = ${email} RETURNING id`;
    if (rows.length !== 1) throw new Error(`seed user ${email} not found`);
  } finally {
    await sql.end();
  }
}
