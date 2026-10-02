import { NextRequest, NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { auth, unstable_update } from "@/lib/auth";
import {
  BCRYPT_COST,
  changePasswordSchema,
  passwordChangeProof,
  passwordFingerprint,
  WRONG_CURRENT_PASSWORD,
} from "@/lib/password";
import {
  RATE_LIMITED_ERROR,
  RULES,
  clientIp,
  hitLimit,
  peekLimit,
  tooManyHeaders,
} from "@/lib/rate-limit";

/**
 * POST /api/account/password
 * Body: { currentPassword, newPassword, confirmPassword }
 *
 * Signed-in only. Verifies the current password with the same bcrypt compare
 * sign-in uses, applies the signup password rules, stores a new bcrypt hash,
 * and re-issues THIS session. Every other session for the user carries the
 * old password fingerprint and is rejected on its next request.
 *
 * Rate limited (429 + Retry-After): 20 attempts per IP per 15 min, and 5 wrong
 * current passwords per user per 15 min. A successful change also clears
 * users.must_change_password (one-time password from tenant:create).
 */
export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const ipState = await hitLimit(RULES.passwordIp, clientIp(request.headers));
    const failState = ipState.allowed ? await peekLimit(RULES.passwordFailUser, userId) : ipState;
    if (!ipState.allowed || !failState.allowed) {
      const state = !ipState.allowed ? ipState : failState;
      return NextResponse.json({ error: RATE_LIMITED_ERROR }, { status: 429, headers: tooManyHeaders(state) });
    }
  } catch (error) {
    console.error("Change password: rate limit check failed:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const { currentPassword, newPassword } = parsed.data;

  try {
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { id: true, passwordHash: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ok = await compare(currentPassword, user.passwordHash);
    if (!ok) {
      await hitLimit(RULES.passwordFailUser, user.id);
      return NextResponse.json({ error: WRONG_CURRENT_PASSWORD }, { status: 400 });
    }

    const passwordHash = await hash(newPassword, BCRYPT_COST);
    await db
      .update(users)
      .set({ passwordHash, mustChangePassword: false, updatedAt: new Date() })
      .where(eq(users.id, user.id));

    // Keep the caller signed in: re-issue their JWT with the new fingerprint.
    // If that fails the password change still stands; the client is told to
    // sign in again with the new password.
    const fp = passwordFingerprint(passwordHash);
    try {
      await unstable_update({ passwordChangeProof: passwordChangeProof(user.id, fp) } as any);
    } catch (error) {
      console.error("Change password: session re-issue failed:", error);
      return NextResponse.json({ success: true, reauthenticate: true });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Change password error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
