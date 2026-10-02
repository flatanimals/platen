/**
 * Onboard one real tenant for the invite-only soft launch: the account plus its
 * owner login. No seed data, no demo items. See docs/eng/tenant-onboarding.md.
 *
 *   DATABASE_URL=... npm run tenant:create -- --name "Acme Market" \
 *     --email owner@acme.example --owner-name "Pat Owner" --skin retailer [--reset-password]
 *
 * Idempotent on name + email: a rerun converges on the same account and user
 * (no duplicates) and leaves the password alone unless --reset-password is given.
 * When it creates the user, or resets the password, it prints a random one-time
 * password to stdout exactly once. The password is never written anywhere else.
 * The owner is flagged must_change_password, so their first sign-in lands on
 * a "choose your own password" screen until they change it.
 * Any refusal or error prints `TENANT FAIL: <reason>` and exits 1.
 *
 * Modelled on scripts/create-smoke-tenant.ts; validation and decisions live in
 * src/lib/tenant-onboarding.ts (unit tested).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { createPgClient } from "../src/db/connection";
import { eq, sql } from "drizzle-orm";
import { hash } from "bcryptjs";
import * as schema from "../src/db/schema";
import {
  TenantError,
  USAGE,
  generateOneTimePassword,
  parseArgs,
  planTenant,
  validateInput,
  type ExistingState,
} from "../src/lib/tenant-onboarding";

function fail(reason: string): never {
  console.error(`TENANT FAIL: ${reason}`);
  process.exit(1);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const input = validateInput(args);
  const url = process.env.DATABASE_URL;
  if (!url) throw new TenantError("DATABASE_URL is not set");

  const client = createPgClient(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema });
  try {
    const result = await db.transaction(async (tx) => {
      // Serialise onboarding runs: accounts.name has no unique constraint, so two
      // concurrent runs could otherwise both create the same tenant.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('platen:tenant:create'))`);

      const [user] = await tx
        .select({
          id: schema.users.id,
          accountId: schema.users.accountId,
          accountName: schema.accounts.name,
          accountSkin: schema.accounts.skin,
        })
        .from(schema.users)
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.users.accountId))
        .where(sql`lower(${schema.users.email}) = ${input.email}`)
        .limit(1);

      const named = await tx
        .select({ id: schema.accounts.id, skin: schema.accounts.skin })
        .from(schema.accounts)
        .where(sql`lower(trim(${schema.accounts.name})) = lower(${input.name})`);
      const accountsNamed: ExistingState["accountsNamed"] = [];
      for (const a of named) {
        const members = await tx
          .select({ email: schema.users.email })
          .from(schema.users)
          .where(eq(schema.users.accountId, a.id));
        accountsNamed.push({ id: a.id, skin: a.skin, ownerEmails: members.map((m) => m.email) });
      }

      const plan = planTenant(input, { user, accountsNamed });
      const notes: string[] = [];
      let accountId: string;
      let password: string | undefined;

      if (plan.kind === "existing") {
        accountId = plan.accountId;
        notes.push(`tenant "${user!.accountName}" already exists`);
        const existing = await tx.query.users.findFirst({ where: eq(schema.users.id, plan.userId) });
        const set: Partial<typeof schema.users.$inferInsert> = {};
        if (existing!.name !== input.ownerName) set.name = input.ownerName;
        if (!existing!.isOwner) set.isOwner = true;
        if (input.resetPassword) {
          password = generateOneTimePassword();
          set.passwordHash = await hash(password, 12);
          // One-time password: the owner must pick their own on first sign-in.
          set.mustChangePassword = true;
        }
        if (Object.keys(set).length > 0) {
          await tx
            .update(schema.users)
            .set({ ...set, updatedAt: new Date() })
            .where(eq(schema.users.id, plan.userId));
        }
        if (set.name) notes.push("owner display name updated");
        if (set.isOwner) notes.push("user made owner");
        notes.push(
          password
            ? `owner ${input.email} password RESET`
            : `owner ${input.email} unchanged, password unchanged (pass --reset-password to issue a new one)`
        );
      } else {
        if (plan.kind === "create-account-and-user") {
          const [acct] = await tx.insert(schema.accounts).values({ name: input.name, skin: input.skin }).returning();
          accountId = acct.id;
          notes.push(`tenant "${input.name}" created`);
        } else {
          accountId = plan.accountId;
          notes.push(`tenant "${input.name}" already exists (no users)`);
        }
        password = generateOneTimePassword();
        await tx.insert(schema.users).values({
          accountId,
          email: input.email,
          passwordHash: await hash(password, 12),
          name: input.ownerName,
          isOwner: true,
          mustChangePassword: true,
        });
        notes.push(`owner ${input.email} created`);
      }
      return { accountId, notes, password };
    });

    console.log(`TENANT OK: ${result.notes.join("; ")} [account ${result.accountId}, skin ${input.skin}]`);
    if (result.password) {
      // The only place the password ever appears. Hand it over out of band.
      console.log(`ONE-TIME PASSWORD for ${input.email} (shown once, not stored): ${result.password}`);
    }
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  if (e instanceof TenantError) fail(e.message);
  const pgCode = (e as { code?: string }).code;
  fail(`${(e as Error).message}${pgCode ? ` (postgres ${pgCode})` : ""}`);
});
