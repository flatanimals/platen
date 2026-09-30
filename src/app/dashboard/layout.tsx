import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Nav } from "@/components/Nav";
import { TermsProvider } from "@/components/TermsProvider";
import { getSkin } from "@/lib/skin";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session) {
    redirect("/signin");
  }

  const skin = await getSkin((session.user as any)?.accountId);

  return (
    <div className="min-h-screen bg-gray-50">
      <TermsProvider skin={skin}>
        <Nav userName={session.user?.name} />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </TermsProvider>
    </div>
  );
}
