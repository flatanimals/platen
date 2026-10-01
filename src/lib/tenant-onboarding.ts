/**
 * Pure helpers for scripts/create-tenant.ts (`npm run tenant:create`): argument
 * parsing, guard rails, one-time password generation and the "what should this
 * run do" decision. No DB access here, so it is cheap to unit test.
 */
import { randomBytes } from "crypto";
import { z } from "zod";

/** The tenant scripts/create-smoke-tenant.ts owns. Real onboarding must never use it. */
export const SMOKE_TENANT_NAME = "Platen Smoke Test (automated, do not use)";

/** Matches accounts.skin and the accounts_skin_check CHECK (drizzle/0004_accounts_skin.sql). */
export const SKINS = ["retailer", "distributor"] as const;
export type Skin = (typeof SKINS)[number];

export interface TenantInput {
  name: string;
  email: string;
  ownerName: string;
  skin: Skin;
  resetPassword: boolean;
}

export class TenantError extends Error {}

export const USAGE = `usage: npm run tenant:create -- --name "<tenant name>" --email <owner email> \\
         --owner-name "<owner display name>" --skin retailer|distributor [--reset-password]
       (DATABASE_URL must be set in the environment)`;

const VALUE_FLAGS = { "--name": "name", "--email": "email", "--owner-name": "ownerName", "--skin": "skin" } as const;

/** Parse argv (without node/script). Accepts `--flag value` and `--flag=value`. */
export function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf("=");
    const flag = eq > 0 ? arg.slice(0, eq) : arg;
    if (flag === "--reset-password") {
      if (eq > 0) throw new TenantError("--reset-password takes no value");
      out.resetPassword = true;
      continue;
    }
    if (flag === "--help" || flag === "-h") {
      out.help = true;
      continue;
    }
    if (!(flag in VALUE_FLAGS)) throw new TenantError(`unknown argument ${JSON.stringify(arg)}`);
    const key = VALUE_FLAGS[flag as keyof typeof VALUE_FLAGS];
    let value: string | undefined;
    if (eq > 0) value = arg.slice(eq + 1);
    else {
      value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new TenantError(`${flag} needs a value`);
      i++;
    }
    if (key in out) throw new TenantError(`${flag} given more than once`);
    out[key] = value;
  }
  return out;
}

const emailSchema = z.string().email();

/** Validate and normalise parsed args. Throws TenantError with a one-line reason. */
export function validateInput(args: Record<string, string | boolean>): TenantInput {
  const str = (k: string) => (typeof args[k] === "string" ? (args[k] as string).trim() : "");
  const name = str("name").replace(/\s+/g, " ");
  const email = str("email").toLowerCase();
  const ownerName = str("ownerName").replace(/\s+/g, " ");
  const skin = str("skin");

  if (!name) throw new TenantError("--name is required");
  if (!email) throw new TenantError("--email is required");
  if (!ownerName) throw new TenantError("--owner-name is required");
  if (!skin) throw new TenantError("--skin is required (retailer or distributor)");
  if (name.length > 200) throw new TenantError("--name is longer than 200 characters");
  if (ownerName.length > 200) throw new TenantError("--owner-name is longer than 200 characters");
  if (isReservedTenantName(name)) throw new TenantError(`"${SMOKE_TENANT_NAME}" is reserved for the smoke check`);
  if (!emailSchema.safeParse(email).success) throw new TenantError(`${email} is not a valid email address`);
  if (isDemoEmail(email)) throw new TenantError(`${email} is a demo seed login; real tenants need a real address`);
  if (!(SKINS as readonly string[]).includes(skin)) {
    throw new TenantError(`--skin must be retailer or distributor, got ${JSON.stringify(skin)}`);
  }
  return { name, email, ownerName, skin: skin as Skin, resetPassword: args.resetPassword === true };
}

export function isDemoEmail(email: string): boolean {
  return /@(.+\.)?demo\.platen\.app$/i.test(email.trim());
}

export function isReservedTenantName(name: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(name) === norm(SMOKE_TENANT_NAME);
}

/** 24 random bytes as base64url: 32 chars, 192 bits. Never log or persist the result. */
export function generateOneTimePassword(): string {
  return randomBytes(24).toString("base64url");
}

export interface ExistingState {
  /** The user row with this email (any tenant), and its tenant. */
  user?: { id: string; accountId: string; accountName: string; accountSkin: string };
  /** Accounts whose name equals the requested name, with their owners' emails. */
  accountsNamed: { id: string; skin: string; ownerEmails: string[] }[];
}

export type Plan =
  | { kind: "create-account-and-user" }
  | { kind: "create-user"; accountId: string }
  | { kind: "existing"; accountId: string; userId: string };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Decide what the run does, or throw TenantError if a guard rail refuses it. */
export function planTenant(input: TenantInput, state: ExistingState): Plan {
  if (state.user) {
    const u = state.user;
    if (isReservedTenantName(u.accountName) || !sameName(u.accountName, input.name)) {
      throw new TenantError(`${input.email} already belongs to a different tenant ("${u.accountName}"); refusing to change it`);
    }
    if (u.accountSkin !== input.skin) {
      throw new TenantError(
        `tenant "${u.accountName}" already exists with skin ${u.accountSkin}, not ${input.skin}; refusing to change it`
      );
    }
    return { kind: "existing", accountId: u.accountId, userId: u.id };
  }
  if (state.accountsNamed.length > 1) {
    throw new TenantError(`${state.accountsNamed.length} tenants are already named "${input.name}"; resolve by hand`);
  }
  if (state.accountsNamed.length === 1) {
    const acct = state.accountsNamed[0];
    const others = acct.ownerEmails.filter((e) => e.toLowerCase() !== input.email);
    if (others.length > 0) {
      throw new TenantError(
        `tenant "${input.name}" already exists with owner ${others.join(", ")}; rerun with that email or pick another name`
      );
    }
    if (acct.skin !== input.skin) {
      throw new TenantError(`tenant "${input.name}" already exists with skin ${acct.skin}, not ${input.skin}; refusing to change it`);
    }
    return { kind: "create-user", accountId: acct.id };
  }
  return { kind: "create-account-and-user" };
}
