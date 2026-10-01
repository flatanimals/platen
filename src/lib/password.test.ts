import { describe, it, expect, beforeAll } from "vitest";
import {
  changePasswordSchema,
  passwordSchema,
  passwordFingerprint,
  passwordChangeProof,
  verifyPasswordChangeProof,
  PASSWORD_MIN_LENGTH,
} from "./password";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret";
});

const valid = { currentPassword: "demo123", newPassword: "n3w-passw0rd", confirmPassword: "n3w-passw0rd" };

describe("passwordSchema (shared with signup)", () => {
  it("accepts the signup minimum", () => {
    expect(passwordSchema.safeParse("x".repeat(PASSWORD_MIN_LENGTH)).success).toBe(true);
  });
  it("rejects anything shorter", () => {
    expect(passwordSchema.safeParse("x".repeat(PASSWORD_MIN_LENGTH - 1)).success).toBe(false);
  });
  it("rejects more than 72 bytes (bcrypt would silently truncate)", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(73)).success).toBe(false);
    // multi-byte: 25 x 3-byte chars = 75 bytes
    expect(passwordSchema.safeParse("€".repeat(25)).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("accepts a valid change", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });
  it("requires the current password", () => {
    const r = changePasswordSchema.safeParse({ ...valid, currentPassword: "" });
    expect(r.success).toBe(false);
    expect(r.error!.flatten().fieldErrors.currentPassword).toBeDefined();
  });
  it("flags a mismatched confirmation on confirmPassword", () => {
    const r = changePasswordSchema.safeParse({ ...valid, confirmPassword: "something-else" });
    expect(r.success).toBe(false);
    expect(r.error!.flatten().fieldErrors.confirmPassword).toEqual(["Passwords do not match"]);
  });
  it("flags a too-short new password on newPassword", () => {
    const r = changePasswordSchema.safeParse({ ...valid, newPassword: "abc", confirmPassword: "abc" });
    expect(r.success).toBe(false);
    expect(r.error!.flatten().fieldErrors.newPassword?.[0]).toMatch(/at least/);
  });
  it("rejects reusing the current password", () => {
    const r = changePasswordSchema.safeParse({ currentPassword: "demo123", newPassword: "demo123", confirmPassword: "demo123" });
    expect(r.success).toBe(false);
    expect(r.error!.flatten().fieldErrors.newPassword?.[0]).toMatch(/different/);
  });
  it("rejects missing fields / wrong types", () => {
    expect(changePasswordSchema.safeParse({}).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...valid, newPassword: 12345678 }).success).toBe(false);
  });
});

describe("password fingerprint + change proof", () => {
  it("fingerprint is stable and changes with the hash", () => {
    expect(passwordFingerprint("$2a$12$abc")).toBe(passwordFingerprint("$2a$12$abc"));
    expect(passwordFingerprint("$2a$12$abc")).not.toBe(passwordFingerprint("$2a$12$abd"));
    expect(passwordFingerprint("$2a$12$abc")).not.toContain("abc");
  });
  it("proof verifies only for the same user + fingerprint", () => {
    const p = passwordChangeProof("u1", "fp1");
    expect(verifyPasswordChangeProof("u1", "fp1", p)).toBe(true);
    expect(verifyPasswordChangeProof("u2", "fp1", p)).toBe(false);
    expect(verifyPasswordChangeProof("u1", "fp2", p)).toBe(false);
    expect(verifyPasswordChangeProof("u1", "fp1", "nope")).toBe(false);
    expect(verifyPasswordChangeProof("u1", "fp1", undefined)).toBe(false);
  });
});
