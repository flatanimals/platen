import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Nav } from "@/components/Nav";
import { TermsProvider } from "@/components/TermsProvider";
import { getSkin } from "@/lib/skin";
import { db } from "@/db";
import { accounts, imports, users } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import type { ReportProblemProps } from "@/components/ReportProblemLink";
import { ChangePasswordForm } from "./account/ChangePasswordForm";

async function loadReportContext(accountId: string, userEmail: string | null): Promise<ReportProblemProps> {
  const [account, last] = await Promise.all([
    db.query.accounts.findFirst({ where: eq(accounts.id, accountId), columns: { name: true } }),
    db.query.imports.findFirst({ where: eq(imports.accountId, accountId), orderBy: [desc(imports.createdAt)] }),
  ]);
  return {
    supportEmail: process.env.SUPPORT_EMAIL ?? null,
    tenantName: account?.name ?? null,
    accountId,
    userEmail,
    lastImport: last
      ? {
          id: last.id,
          fileName: last.fileName,
          format: last.format,
          createdAt: last.createdAt.toISOString(),
          itemsCreated: Number(last.itemsCreated),
          itemsUpdated: Number(last.itemsUpdated),
          pricesChanged: Number(last.pricesChanged),
        }
      : null,
  };
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session) {
    redirect("/signin");
  }

  // One-time password from tenant:create: nothing else in the dashboard until
  // the owner sets their own. Every dashboard route renders this screen.
  const userId = session.user?.id;
  const me = userId
    ? await db.query.users.findFirst({ where: eq(users.id, userId), columns: { mustChangePassword: true } })
    : undefined;
  if (me?.mustChangePassword) {
    return (
      <div className="min-h-screen bg-gray-50">
        <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12" data-testid="must-change-password">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Choose your own password</h1>
          <p className="text-sm text-gray-600 mb-6">
            You signed in with a one-time password. Set a password only you know to continue
            {session.user?.email ? (
              <>
                {" "}as <span className="font-medium text-gray-900">{session.user.email}</span>
              </>
            ) : null}
            . Use the one-time password as your current password.
          </p>
          <ChangePasswordForm />
          <p className="mt-6 text-sm">
            <a href="/api/auth/signout" className="text-gray-600 underline">
              Sign out
            </a>
          </p>
        </main>
      </div>
    );
  }

  const accountId = (session.user as any)?.accountId as string | undefined;
  const [skin, report] = await Promise.all([
    getSkin(accountId),
    accountId ? loadReportContext(accountId, session.user?.email ?? null) : Promise.resolve(undefined),
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      <TermsProvider skin={skin}>
        <Nav userName={session.user?.name} report={report} />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </TermsProvider>
    </div>
  );
}
