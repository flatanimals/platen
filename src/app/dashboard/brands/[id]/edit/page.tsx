import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditBrandForm } from "./EditBrandForm";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function EditBrandPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);

  const brand = await db.query.brands.findFirst({
    where: and(eq(brands.id, params.id), eq(brands.accountId, accountId)),
  });

  if (!brand) {
    notFound();
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Brand</h1>
      <EditBrandForm brand={brand} />
    </div>
  );
}
