/**
 * Self-serve signup gate (invite-only soft launch).
 *
 * `SIGNUP_ENABLED` decides whether `/signup` and `POST /api/auth/signup` work.
 *
 * - `SIGNUP_ENABLED=true` (or 1/yes/on) → signup ON, always.
 * - `SIGNUP_ENABLED=false` (or 0/no/off) → signup OFF, always.
 * - unset or empty → OFF when `NODE_ENV=production` (`next build` / `next start`,
 *   i.e. production and CI e2e), ON otherwise (`next dev`, vitest).
 *
 * An unrecognised value fails closed (OFF) so a typo in production can't
 * reopen signup.
 *
 * Tenants are created by Ops with `npm run tenant:create` while this is off.
 * See docs/eng/tenant-onboarding.md.
 */

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);

export type SignupEnv = {
  SIGNUP_ENABLED?: string;
  NODE_ENV?: string;
};

export function isSignupEnabled(env: SignupEnv = process.env): boolean {
  const raw = env.SIGNUP_ENABLED?.trim().toLowerCase();
  if (raw) {
    if (TRUE_VALUES.has(raw)) return true;
    if (FALSE_VALUES.has(raw)) return false;
    return false; // unrecognised → fail closed
  }
  return env.NODE_ENV !== "production";
}

export const SIGNUP_DISABLED_MESSAGE =
  "Platen is invite-only right now. Self-serve signup is turned off.";

export const SIGNUP_DISABLED_ERROR = {
  error: SIGNUP_DISABLED_MESSAGE,
  code: "signup_disabled",
} as const;
