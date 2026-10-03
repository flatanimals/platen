import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { passwordFingerprint, signInSchema } from "@/lib/password";
import { refreshSessionToken } from "@/lib/session-guard";
import { RULES, clientIp, hitLimit, peekLimit } from "@/lib/rate-limit";

async function lookupSessionUser(userId: string) {
  return db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { passwordHash: true, mustChangePassword: true },
  });
}


export const { handlers, signIn, signOut, auth, unstable_update } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = signInSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;

        // Brute-force guard: only FAILED attempts count (10 per email, 30 per
        // IP, per 15 min). A locked-out attempt looks like any wrong password,
        // so the form never reveals whether an email exists.
        const ip = request?.headers ? clientIp(new Headers(request.headers)) : "unknown";
        const [byEmail, byIp] = await Promise.all([
          peekLimit(RULES.signInFailEmail, email),
          peekLimit(RULES.signInFailIp, ip),
        ]);
        if (!byEmail.allowed || !byIp.allowed) {
          return null;
        }
        const fail = async () => {
          await Promise.all([hitLimit(RULES.signInFailEmail, email), hitLimit(RULES.signInFailIp, ip)]);
          return null;
        };

        const user = await db.query.users.findFirst({
          where: eq(users.email, email),
        });

        if (!user) {
          return fail();
        }

        const passwordMatch = await compare(password, user.passwordHash);
        if (!passwordMatch) {
          return fail();
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          accountId: user.accountId,
          isOwner: user.isOwner,
          pwv: passwordFingerprint(user.passwordHash),
          mcp: user.mustChangePassword === true,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.accountId = (user as any).accountId;
        token.isOwner = (user as any).isOwner;
        token.pwv = (user as any).pwv;
        // must_change_password, read by the API gate in src/middleware.ts.
        token.mcp = (user as any).mcp === true;
        return token;
      }
      // Sessions die when the user's password changes (except the one that
      // changed it, which is re-issued via unstable_update + a server proof),
      // and the must_change_password claim is refreshed from the DB.
      return refreshSessionToken(token, lookupSessionUser, { trigger, session });
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        (session.user as any).accountId = token.accountId;
        (session.user as any).isOwner = token.isOwner;
      }
      return session;
    },
  },
  pages: {
    signIn: "/signin",
  },
  session: {
    strategy: "jwt",
  },
});
