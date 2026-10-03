import { auth } from "@/lib/auth";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditCustomerForm } from "./EditCustomerForm";
import { getTerms } from "@/lib/skin";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function EditCustomerPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);
  const t = await getTerms(accountId);

  const customer = await db.query.customers.findFirst({
    where: and(
      eq(customers.id, params.id),
      eq(customers.accountId, accountId)
    ),
  });

  if (!customer) {
    notFound();
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{t.editAccount}</h1>
      <EditCustomerForm customer={customer} />
    </div>
  );
}
