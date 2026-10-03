import { auth } from "@/lib/auth";
import { db } from "@/db";
import { packages, brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditPackageForm } from "./EditPackageForm";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function EditPackagePage({
  params,
}: {
  params: { id: string; packageId: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id, params.packageId);

  const brand = await db.query.brands.findFirst({
    where: and(eq(brands.id, params.id), eq(brands.accountId, accountId)),
  });

  if (!brand) {
    notFound();
  }

  const pkg = await db.query.packages.findFirst({
    where: and(
      eq(packages.id, params.packageId),
      eq(packages.brandId, params.id),
      eq(packages.accountId, accountId)
    ),
  });

  if (!pkg) {
    notFound();
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Package</h1>
      <EditPackageForm package={pkg} brandId={params.id} />
    </div>
  );
}
