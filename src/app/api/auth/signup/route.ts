import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { BCRYPT_COST, passwordSchema } from "@/lib/password";
import { isSignupEnabled, SIGNUP_DISABLED_ERROR } from "@/lib/signup";
import { RATE_LIMITED_ERROR, RULES, clientIp, hitLimit, tooManyHeaders } from "@/lib/rate-limit";

// Read SIGNUP_ENABLED per request, never at build time.
export const dynamic = "force-dynamic";

const signupSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  name: z.string().min(1),
  accountName: z.string().min(1),
});

export async function POST(request: NextRequest) {
  // Invite-only soft launch: refuse before reading the body or touching the DB.
  if (!isSignupEnabled()) {
    return NextResponse.json(SIGNUP_DISABLED_ERROR, { status: 403 });
  }

  try {
    // 5 signup attempts per IP per hour, counted before reading the body.
    const limited = await hitLimit(RULES.signupIp, clientIp(request.headers));
    if (!limited.allowed) {
      return NextResponse.json({ error: RATE_LIMITED_ERROR }, { status: 429, headers: tooManyHeaders(limited) });
    }

    const body = await request.json();
    const parsed = signupSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { email, password, name, accountName } = parsed.data;

    // Check if user already exists
    const existingUser = await db.query.users.findFirst({
      where: eq(users.email, email),
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 400 }
      );
    }

    // Create account
    const [account] = await db
      .insert(accounts)
      .values({ name: accountName })
      .returning();

    // Hash password and create user as owner
    const passwordHash = await hash(password, BCRYPT_COST);
    const [user] = await db
      .insert(users)
      .values({
        accountId: account.id,
        email,
        passwordHash,
        name,
        isOwner: true,
      })
      .returning();

    return NextResponse.json({
      success: true,
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
