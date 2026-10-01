import { createHash, createHmac, timingSafeEqual } from "crypto";

export * from "./password-rules";

/**
 * Short, non-reversible fingerprint of a user's password hash. Stored in the
 * session JWT; when the stored hash changes, every JWT carrying the old
 * fingerprint stops being accepted. No schema change needed.
 */
export function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url").slice(0, 22);
}

function secret(): string {
  const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

/**
 * Server-only proof that the change-password handler (not a client calling
 * the public session-update endpoint) is re-issuing a session for this
 * user + new password fingerprint.
 */
export function passwordChangeProof(userId: string, fingerprint: string): string {
  return createHmac("sha256", secret()).update(`pw-change:${userId}:${fingerprint}`).digest("base64url");
}

export function verifyPasswordChangeProof(userId: string, fingerprint: string, proof: unknown): boolean {
  if (typeof proof !== "string") return false;
  const expected = Buffer.from(passwordChangeProof(userId, fingerprint));
  const given = Buffer.from(proof);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
