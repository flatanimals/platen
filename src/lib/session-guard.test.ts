import { describe, it, expect, beforeAll, vi } from "vitest";
import { checkTokenPasswordVersion } from "./session-guard";
import { passwordChangeProof, passwordFingerprint } from "./password";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret";
});

const OLD = "$2a$12$old-hash";
const NEW = "$2a$12$new-hash";
const lookup = (hash: string | null) => vi.fn(async () => hash);

describe("checkTokenPasswordVersion", () => {
  it("keeps a token whose fingerprint matches the stored hash", async () => {
    const token = { id: "u1", pwv: passwordFingerprint(OLD) };
    expect(await checkTokenPasswordVersion(token, lookup(OLD))).toBe(token);
  });

  it("ends the session once the password has changed elsewhere", async () => {
    const token = { id: "u1", pwv: passwordFingerprint(OLD) };
    expect(await checkTokenPasswordVersion(token, lookup(NEW))).toBeNull();
  });

  it("ends the session when the user no longer exists", async () => {
    expect(await checkTokenPasswordVersion({ id: "u1", pwv: "x" }, lookup(null))).toBeNull();
  });

  it("adopts the current fingerprint for tokens issued before this shipped", async () => {
    const out = await checkTokenPasswordVersion({ id: "u1" }, lookup(OLD));
    expect(out).toEqual({ id: "u1", pwv: passwordFingerprint(OLD) });
  });

  it("re-issues the changing session when the update carries a valid server proof", async () => {
    const token = { id: "u1", pwv: passwordFingerprint(OLD) };
    const proof = passwordChangeProof("u1", passwordFingerprint(NEW));
    const out = await checkTokenPasswordVersion(token, lookup(NEW), {
      trigger: "update",
      session: { passwordChangeProof: proof },
    });
    expect(out).toEqual({ id: "u1", pwv: passwordFingerprint(NEW) });
  });

  it("does not let a client-side session update revive an old session", async () => {
    const token = { id: "u1", pwv: passwordFingerprint(OLD) };
    expect(await checkTokenPasswordVersion(token, lookup(NEW), { trigger: "update", session: {} })).toBeNull();
    expect(
      await checkTokenPasswordVersion(token, lookup(NEW), {
        trigger: "update",
        session: { passwordChangeProof: passwordChangeProof("someone-else", passwordFingerprint(NEW)) },
      })
    ).toBeNull();
  });

  it("leaves tokens without a user id alone", async () => {
    const l = lookup(OLD);
    const token = { name: "x" };
    expect(await checkTokenPasswordVersion(token, l)).toBe(token);
    expect(l).not.toHaveBeenCalled();
  });
});
