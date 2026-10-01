import { describe, it, expect } from "vitest";
import { PASSWORD_MIN_LENGTH, passwordSchema } from "./password-rules";
import {
  SMOKE_TENANT_NAME,
  TenantError,
  generateOneTimePassword,
  isDemoEmail,
  parseArgs,
  planTenant,
  validateInput,
  type TenantInput,
} from "./tenant-onboarding";

const base = ["--name", "Acme Market", "--email", "Owner@Acme.Example", "--owner-name", "Pat Owner", "--skin", "retailer"];
const input = (over: Partial<TenantInput> = {}): TenantInput => ({
  name: "Acme Market",
  email: "owner@acme.example",
  ownerName: "Pat Owner",
  skin: "retailer",
  resetPassword: false,
  ...over,
});

describe("parseArgs + validateInput", () => {
  it("parses flags, normalises email and whitespace", () => {
    const v = validateInput(parseArgs([...base.slice(0, 1), "  Acme   Market ", ...base.slice(2)]));
    expect(v).toEqual(input());
  });

  it("accepts --flag=value and --reset-password", () => {
    const v = validateInput(
      parseArgs(["--name=Acme Market", "--email=owner@acme.example", "--owner-name=Pat Owner", "--skin=distributor", "--reset-password"])
    );
    expect(v).toEqual(input({ skin: "distributor", resetPassword: true }));
  });

  it("rejects unknown, repeated or valueless flags", () => {
    expect(() => parseArgs(["--bogus", "x"])).toThrow(/unknown argument/);
    expect(() => parseArgs(["--name", "a", "--name", "b"])).toThrow(/more than once/);
    expect(() => parseArgs(["--name", "--email", "x"])).toThrow(/needs a value/);
    expect(() => parseArgs(["--reset-password=yes"])).toThrow(/takes no value/);
  });

  it.each([
    [["--email", "a@b.example", "--owner-name", "P", "--skin", "retailer"], /--name is required/],
    [["--name", "N", "--owner-name", "P", "--skin", "retailer"], /--email is required/],
    [["--name", "N", "--email", "a@b.example", "--skin", "retailer"], /--owner-name is required/],
    [["--name", "N", "--email", "a@b.example", "--owner-name", "P"], /--skin is required/],
    [["--name", "N", "--email", "a@b.example", "--owner-name", "P", "--skin", "grocer"], /--skin must be retailer or distributor/],
    [["--name", "N", "--email", "a@b.example", "--owner-name", "P", "--skin", "Retailer"], /--skin must be/],
    [["--name", "N", "--email", "not-an-email", "--owner-name", "P", "--skin", "retailer"], /not a valid email/],
    [["--name", "N", "--email", "beer@demo.platen.app", "--owner-name", "P", "--skin", "retailer"], /demo seed login/],
    [["--name", SMOKE_TENANT_NAME, "--email", "a@b.example", "--owner-name", "P", "--skin", "distributor"], /reserved/],
    [["--name", ` ${SMOKE_TENANT_NAME.toUpperCase()} `, "--email", "a@b.example", "--owner-name", "P", "--skin", "retailer"], /reserved/],
  ])("refuses %j", (argv, re) => {
    expect(() => validateInput(parseArgs(argv as string[]))).toThrow(TenantError);
    expect(() => validateInput(parseArgs(argv as string[]))).toThrow(re as RegExp);
  });

  it("treats demo domain case-insensitively, but not lookalikes", () => {
    expect(isDemoEmail("Grocery@DEMO.platen.app")).toBe(true);
    expect(isDemoEmail("x@eu.demo.platen.app")).toBe(true);
    expect(isDemoEmail("x@notdemo.platen.app")).toBe(false);
    expect(isDemoEmail("x@platen.app")).toBe(false);
  });
});

describe("generateOneTimePassword", () => {
  it("is long, url-safe and different every time", () => {
    const a = generateOneTimePassword();
    const b = generateOneTimePassword();
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(a).not.toBe(b);
  });
  it("meets the password rules for new passwords (min 8)", () => {
    const a = generateOneTimePassword();
    expect(a.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(passwordSchema.safeParse(a).success).toBe(true);
  });
});

describe("planTenant", () => {
  const user = { id: "u1", accountId: "a1", accountName: "Acme Market", accountSkin: "retailer" };

  it("creates account and user when nothing exists", () => {
    expect(planTenant(input(), { accountsNamed: [] })).toEqual({ kind: "create-account-and-user" });
  });

  it("converges on the existing user in the same tenant (case-insensitive name)", () => {
    expect(planTenant(input({ name: "ACME market" }), { user, accountsNamed: [] })).toEqual({
      kind: "existing",
      accountId: "a1",
      userId: "u1",
    });
  });

  it("refuses an email that belongs to a different tenant", () => {
    expect(() => planTenant(input(), { user: { ...user, accountName: "Other Co" }, accountsNamed: [] })).toThrow(
      /belongs to a different tenant \("Other Co"\)/
    );
    expect(() =>
      planTenant(input(), { user: { ...user, accountName: SMOKE_TENANT_NAME }, accountsNamed: [] })
    ).toThrow(/different tenant/);
  });

  it("refuses to change an existing tenant's skin", () => {
    expect(() => planTenant(input(), { user: { ...user, accountSkin: "distributor" }, accountsNamed: [] })).toThrow(
      /skin distributor, not retailer/
    );
    expect(() =>
      planTenant(input(), { accountsNamed: [{ id: "a1", skin: "distributor", ownerEmails: [] }] })
    ).toThrow(/skin distributor, not retailer/);
  });

  it("refuses an existing tenant name with a different owner", () => {
    expect(() =>
      planTenant(input(), { accountsNamed: [{ id: "a1", skin: "retailer", ownerEmails: ["someone@else.example"] }] })
    ).toThrow(/already exists with owner someone@else.example/);
  });

  it("refuses ambiguous duplicate tenant names", () => {
    const a = { id: "a1", skin: "retailer", ownerEmails: [] };
    expect(() => planTenant(input(), { accountsNamed: [a, { ...a, id: "a2" }] })).toThrow(/2 tenants/);
  });

  it("adds the owner to an existing empty tenant of the same name", () => {
    expect(planTenant(input(), { accountsNamed: [{ id: "a1", skin: "retailer", ownerEmails: [] }] })).toEqual({
      kind: "create-user",
      accountId: "a1",
    });
  });
});
