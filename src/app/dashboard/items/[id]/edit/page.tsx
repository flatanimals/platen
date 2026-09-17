import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditItemForm } from "./EditItemForm";

export default async function EditItemPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  const item = await db.query.items.findFirst({
    where: and(eq(items.id, params.id), eq(items.accountId, accountId)),
  });

  if (!item) {
    notFound();
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Item</h1>
      <EditItemForm item={item} />
    </div>
  );
}
