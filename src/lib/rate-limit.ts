/**
 * Fixed-window rate limits for the auth routes (sign-in, signup, change
 * password). Counters live in Postgres (`auth_rate_limits`) so a limit holds
 * across Fly machines and restarts. Keys are hashed: no email or IP is stored.
 *
 * Usage pattern:
 *   - `peekLimit` before doing the work: refuse with 429 if the bucket is full.
 *   - `hitLimit` to count an attempt (for failure-only buckets, call it only
 *     when the attempt failed, so normal sign-ins never lock anyone out).
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export interface LimitRule {
  /** Short bucket name, part of the hashed key. */
  bucket: string;
  /** Attempts allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
}

/** Defaults. Deliberately loose enough that CI e2e (one IP, a handful of sign-ins) never trips them. */
export const RULES = {
  /** Failed sign-ins for one email. */
  signInFailEmail: { bucket: "signin-fail-email", limit: 10, windowSec: 15 * 60 },
  /** Failed sign-ins from one IP (across emails: password spraying). */
  signInFailIp: { bucket: "signin-fail-ip", limit: 30, windowSec: 15 * 60 },
  /** Wrong current password on change-password, per user. */
  passwordFailUser: { bucket: "password-fail-user", limit: 5, windowSec: 15 * 60 },
  /** Change-password attempts per IP (any outcome). */
  passwordIp: { bucket: "password-ip", limit: 20, windowSec: 15 * 60 },
  /** Signup attempts per IP (any outcome), only reachable when SIGNUP_ENABLED. */
  signupIp: { bucket: "signup-ip", limit: 5, windowSec: 60 * 60 },
} satisfies Record<string, LimitRule>;

export const RATE_LIMITED_ERROR = "Too many attempts. Please wait a few minutes and try again.";

export function limitKey(rule: LimitRule, subject: string): string {
  return createHash("sha256").update(`${rule.bucket}:${subject.trim().toLowerCase()}`).digest("hex");
}

export interface LimitState {
  allowed: boolean;
  count: number;
  /** Seconds until the window resets (for Retry-After). */
  retryAfterSec: number;
}

/** Pure: is a bucket with `count` hits that started at `windowStart` still full at `now`? */
export function evaluate(
  rule: LimitRule,
  row: { count: number; windowStart: Date } | null,
  now: Date
): LimitState {
  if (!row) return { allowed: true, count: 0, retryAfterSec: 0 };
  const ageSec = (now.getTime() - row.windowStart.getTime()) / 1000;
  if (ageSec >= rule.windowSec) return { allowed: true, count: 0, retryAfterSec: 0 };
  const retryAfterSec = Math.max(1, Math.ceil(rule.windowSec - ageSec));
  return { allowed: row.count < rule.limit, count: row.count, retryAfterSec };
}

type Row = { count: number; window_start: Date | string; now: Date | string };

function rows(result: unknown): Row[] {
  // drizzle postgres-js returns an array-like result
  return Array.from(result as ArrayLike<Row>);
}

/** Read a bucket without counting. */
export async function peekLimit(rule: LimitRule, subject: string): Promise<LimitState> {
  const key = limitKey(rule, subject);
  const r = rows(
    await db.execute(sql`select count, window_start, now() as now from auth_rate_limits where key = ${key}`)
  )[0];
  if (!r) return { allowed: true, count: 0, retryAfterSec: 0 };
  return evaluate(rule, { count: Number(r.count), windowStart: new Date(r.window_start) }, new Date(r.now));
}

/** Count one attempt (atomic upsert, resets an expired window) and return the state after it. */
export async function hitLimit(rule: LimitRule, subject: string): Promise<LimitState> {
  const key = limitKey(rule, subject);
  const window = `${rule.windowSec} seconds`;
  const r = rows(
    await db.execute(sql`
      insert into auth_rate_limits (key, window_start, count) values (${key}, now(), 1)
      on conflict (key) do update set
        count = case when auth_rate_limits.window_start <= now() - ${window}::interval
                     then 1 else auth_rate_limits.count + 1 end,
        window_start = case when auth_rate_limits.window_start <= now() - ${window}::interval
                     then now() else auth_rate_limits.window_start end
      returning count, window_start, now() as now`)
  )[0];
  // Opportunistic cleanup of long-dead buckets (~1% of hits).
  if (Math.random() < 0.01) {
    await db.execute(sql`delete from auth_rate_limits where window_start < now() - interval '1 day'`);
  }
  const state = evaluate(rule, { count: Number(r.count), windowStart: new Date(r.window_start) }, new Date(r.now));
  // `evaluate` says whether ANOTHER attempt fits; this hit itself counts if count <= limit.
  return { ...state, allowed: Number(r.count) <= rule.limit };
}

/** Best-effort client IP. Fly sets Fly-Client-IP; otherwise the first X-Forwarded-For hop. */
export function clientIp(headers: Headers): string {
  const fly = headers.get("fly-client-ip")?.trim();
  if (fly) return fly;
  const xff = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return xff;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

export function tooManyHeaders(state: LimitState): Record<string, string> {
  return { "Retry-After": String(state.retryAfterSec || 60) };
}
