/**
 * Create (or update) the dedicated smoke-test tenant used by scripts/smoke-prod.ts.
 * Idempotent: safe to run on every deploy or by hand. Production never needs the
 * demo seed (`npm run db:seed` wipes data and must not run there).
 *
 *   DATABASE_URL=... SMOKE_USER_EMAIL=... SMOKE_USER_PASSWORD=... npm run smoke:tenant
 *
 * What it ensures, all inside one tenant named SMOKE_TENANT_NAME:
 * - the account (skin 'distributor');
 * - the smoke user (owner) with SMOKE_USER_PASSWORD (re-hashed on every run, so
 *   rotating the secret is just "update the secret, rerun this");
 * - one brand, package and item (SKU SMOKE-001) so the smoke check has a tag to render.
 * It refuses to touch a user that belongs to any other tenant, and demo seed logins.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { createPgClient } from "../src/db/connection";
import { and, eq } from "drizzle-orm";
import { hash } from "bcryptjs";
import * as schema from "../src/db/schema";
import { SMOKE_TENANT_NAME } from "../src/lib/tenant-onboarding";

export { SMOKE_TENANT_NAME };
const SMOKE_SKU = "SMOKE-001";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`create-smoke-tenant: ${name} is not set`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const url = need("DATABASE_URL");
  const email = need("SMOKE_USER_EMAIL").trim().toLowerCase();
  const password = need("SMOKE_USER_PASSWORD");
  if (/@demo\.platen\.app$/.test(email)) throw new Error(`${email} is a demo seed login; pick a dedicated smoke address`);
  if (password.length < 12) throw new Error("SMOKE_USER_PASSWORD must be at least 12 characters");

  const client = createPgClient(url, { max: 1 });
  const db = drizzle(client, { schema });
  try {
    const summary = await db.transaction(async (tx) => {
      const passwordHash = await hash(password, 12);
      let accountId: string;
      let userAction: string;

      const existing = await tx.query.users.findFirst({ where: eq(schema.users.email, email) });
      if (existing) {
        const acct = await tx.query.accounts.findFirst({ where: eq(schema.accounts.id, existing.accountId) });
        if (acct?.name !== SMOKE_TENANT_NAME) {
          throw new Error(`${email} belongs to tenant "${acct?.name}", not the smoke tenant; refusing to change it`);
        }
        accountId = acct.id;
        await tx
          .update(schema.users)
          .set({ passwordHash, updatedAt: new Date() })
          .where(eq(schema.users.id, existing.id));
        userAction = "password updated";
      } else {
        const acct =
          (await tx.query.accounts.findFirst({ where: eq(schema.accounts.name, SMOKE_TENANT_NAME) })) ??
          (await tx.insert(schema.accounts).values({ name: SMOKE_TENANT_NAME, skin: "distributor" }).returning())[0];
        accountId = acct.id;
        await tx.insert(schema.users).values({ accountId, email, passwordHash, name: "Smoke check", isOwner: true });
        userAction = "created";
      }

      let item = await tx.query.items.findFirst({
        where: and(eq(schema.items.accountId, accountId), eq(schema.items.sku, SMOKE_SKU)),
      });
      if (!item) {
        const [brand] = await tx
          .insert(schema.brands)
          .values({ accountId, name: "Smoke Brand", manufacturerName: "Platen smoke check" })
          .returning();
        const [pkg] = await tx
          .insert(schema.packages)
          .values({ accountId, brandId: brand.id, name: "Each", size: "1", unit: "ea" })
          .returning();
        [item] = await tx
          .insert(schema.items)
          .values({ accountId, packageId: pkg.id, name: "Smoke Test Item", sku: SMOKE_SKU, price: "1.00" })
          .returning();
      }
      return { accountId, userAction, itemId: item.id };
    });
    console.log(
      `smoke tenant "${SMOKE_TENANT_NAME}" (${summary.accountId}): user ${email} ${summary.userAction}; item ${SMOKE_SKU} ready`
    );
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(`create-smoke-tenant: ${(e as Error).message}`);
  process.exit(1);
});
