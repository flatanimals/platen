import { auth } from "@/lib/auth";
import { db } from "@/db";
import { customers, items, retails } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { PricingEditor } from "./PricingEditor";
import { getTerms } from "@/lib/skin";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function CustomerPricingPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);
  const t = await getTerms(accountId);
  if (!t.storePricing) redirect(`/dashboard/customers/${params.id}`);

  const customer = await db.query.customers.findFirst({
    where: and(
      eq(customers.id, params.id),
      eq(customers.accountId, accountId)
    ),
  });

  if (!customer) {
    notFound();
  }

  const allItems = await db.query.items.findMany({
    where: eq(items.accountId, accountId),
    orderBy: [desc(items.createdAt)],
    with: {
      package: {
        with: {
          brand: true,
        },
      },
    },
  });

  const customerRetails = await db.query.retails.findMany({
    where: and(
      eq(retails.customerId, params.id),
      eq(retails.accountId, accountId)
    ),
  });

  const retailPriceMap: Record<string, string> = {};
  customerRetails.forEach((r) => {
    retailPriceMap[r.itemId] = r.price;
  });

  return (
    <div>
      <div className="flex justify-between items-start mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link href="/dashboard/customers" className="hover:text-blue-600">
              {t.accounts}
            </Link>
            <span>/</span>
            <Link
              href={`/dashboard/customers/${customer.id}`}
              className="hover:text-blue-600"
            >
              {customer.name}
            </Link>
            <span>/</span>
            <span>{t.accountPrices}</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t.setAccountPrices}
          </h1>
          <p className="text-gray-600 mt-1">
            {t.setPricesFor} {customer.name}
            {customer.chain && (
              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                {customer.chain}
              </span>
            )}
          </p>
        </div>
        <Link
          href={`/dashboard/customers/${customer.id}`}
          className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          {t.backToAccount}
        </Link>
      </div>

      <PricingEditor
        customerId={customer.id}
        items={allItems}
        initialPrices={retailPriceMap}
      />
    </div>
  );
}
