import { auth } from "@/lib/auth";
import { db } from "@/db";
import { customers, retails, projects } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { NoSkuBadge } from "@/components/NoSkuBadge";
import { getTerms } from "@/lib/skin";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function CustomerPage({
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

  const customerRetails = await db.query.retails.findMany({
    where: and(
      eq(retails.customerId, params.id),
      eq(retails.accountId, accountId)
    ),
    with: {
      item: {
        with: {
          package: {
            with: {
              brand: true,
            },
          },
        },
      },
    },
    orderBy: [desc(retails.createdAt)],
  });

  const linkedProjects = await db.query.projects.findMany({
    where: and(
      eq(projects.customerId, params.id),
      eq(projects.accountId, accountId)
    ),
    orderBy: [desc(projects.createdAt)],
  });

  return (
    <div>
      <div className="flex justify-between items-start mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link
              href="/dashboard/customers"
              className="hover:text-blue-600"
            >
              {t.accounts}
            </Link>
            <span>/</span>
            <span>{customer.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{customer.name}</h1>
          {customer.chain && (
            <span className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
              {customer.chain}
            </span>
          )}
        </div>
        <div className="flex gap-3">
          <Link
            href={`/dashboard/customers/${customer.id}/edit`}
            className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Edit
          </Link>
          {t.storePricing && (<Link
            href={`/dashboard/customers/${customer.id}/pricing`}
            className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            {t.setAccountPrices}
          </Link>)}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              {t.accountDetails}
            </h2>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-gray-500">{t.accountName}</dt>
                <dd className="text-sm text-gray-900">{customer.name}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Chain</dt>
                <dd className="text-sm text-gray-900">
                  {customer.chain || "Independent"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-sm font-medium text-gray-500">Address</dt>
                <dd className="text-sm text-gray-900">
                  {customer.address || "—"}
                  {customer.city && (
                    <>
                      <br />
                      {customer.city}
                      {customer.state && `, ${customer.state}`}
                      {customer.zip && ` ${customer.zip}`}
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">
                  External ID
                </dt>
                <dd className="text-sm text-gray-900 font-mono">
                  {customer.externalId || "—"}
                </dd>
              </div>
            </dl>
          </div>

          {t.storePricing && (<div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {t.accountPrices} ({customerRetails.length})
                </h2>
                <p className="text-xs text-gray-500">{t.accountPricesHint}</p>
              </div>
              <Link
                href={`/dashboard/customers/${customer.id}/pricing`}
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                Edit Prices
              </Link>
            </div>
            {customerRetails.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                {t.noAccountPrices}{" "}
                <Link
                  href={`/dashboard/customers/${customer.id}/pricing`}
                  className="text-blue-600 hover:underline"
                >
                  {t.setAccountPrices}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
                {customerRetails.map((retail) => (
                  <div
                    key={retail.id}
                    className="px-6 py-3 flex justify-between items-center"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {retail.item.name}
                      </p>
                      <p className="text-sm text-gray-500">
                        {retail.item.package?.brand?.name && (
                          <span>{retail.item.package.brand.name} · </span>
                        )}
                        {retail.item.skuGenerated ? <NoSkuBadge /> : <>SKU: {retail.item.sku}</>}
                        <span className="text-gray-400 ml-2">
                          (Catalog: ${parseFloat(retail.item.price).toFixed(2)})
                        </span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-semibold text-green-600">
                        ${parseFloat(retail.price).toFixed(2)}
                      </span>
                      <p className="text-xs text-gray-400">{t.accountPriceLabel}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>)}
        </div>

        <div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">
                Linked Projects
              </h2>
            </div>
            {linkedProjects.length === 0 ? (
              <div className="p-6 text-center text-gray-500 text-sm">
                No projects linked to this customer yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {linkedProjects.map((project) => (
                  <Link
                    key={project.id}
                    href={`/dashboard/projects/${project.id}`}
                    className="block px-6 py-3 hover:bg-gray-50"
                  >
                    <p className="font-medium text-blue-600">{project.name}</p>
                    {project.description && (
                      <p className="text-sm text-gray-500 truncate">
                        {project.description}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
