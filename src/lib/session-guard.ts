import { passwordFingerprint, verifyPasswordChangeProof } from "./password";

export type PasswordHashLookup = (userId: string) => Promise<string | null>;

type Token = Record<string, unknown> & { id?: unknown; pwv?: unknown };

/**
 * Runs on every non-sign-in JWT callback. Returns the (possibly updated) token,
 * or null to end the session.
 *
 * - user gone            -> null
 * - token has no pwv yet (issued before this shipped) -> adopt the current one
 * - pwv matches DB       -> token unchanged
 * - trigger "update" with a valid server-only proof for the CURRENT DB
 *   fingerprint          -> adopt it (this is how the session that changed the
 *                           password stays signed in)
 * - otherwise (password changed elsewhere) -> null
 */
export async function checkTokenPasswordVersion<T extends Token>(
  token: T,
  lookup: PasswordHashLookup,
  opts: { trigger?: string; session?: unknown } = {}
): Promise<T | null> {
  if (typeof token.id !== "string") return token;
  const hash = await lookup(token.id);
  if (!hash) return null;
  const current = passwordFingerprint(hash);

  if (token.pwv === undefined) return { ...token, pwv: current };
  if (token.pwv === current) return token;

  if (opts.trigger === "update") {
    const proof = (opts.session as { passwordChangeProof?: unknown } | undefined)?.passwordChangeProof;
    if (verifyPasswordChangeProof(token.id, current, proof)) {
      return { ...token, pwv: current };
    }
  }
  return null;
}

export type SessionUserLookup = (
  userId: string
) => Promise<{ passwordHash: string; mustChangePassword: boolean } | null | undefined>;

/**
 * The jwt callback for an existing session: one DB read for the password
 * fingerprint check above and the `mcp` (must_change_password) claim that the
 * API gate in src/middleware.ts reads. The claim is refreshed every time, so a
 * re-issued token (e.g. after the password change) carries the current value.
 */
export async function refreshSessionToken<T extends Token>(
  token: T,
  lookup: SessionUserLookup,
  opts: { trigger?: string; session?: unknown } = {}
): Promise<(T & { mcp?: boolean }) | null> {
  if (typeof token.id !== "string") return token;
  const row = await lookup(token.id);
  const next = await checkTokenPasswordVersion(token, async () => row?.passwordHash ?? null, opts);
  if (!next) return null;
  return { ...next, mcp: row?.mustChangePassword === true };
}
