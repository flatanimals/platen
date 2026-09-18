import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditBrandForm } from "./EditBrandForm";

export default async function EditBrandPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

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
