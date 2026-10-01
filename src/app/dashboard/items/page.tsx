import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { emptyStateCopy } from "@/lib/empty-states";
import { DeleteItemButton } from "./DeleteItemButton";
import { NoSkuBadge } from "@/components/NoSkuBadge";

export default async function ItemsPage() {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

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

  return (
    <div data-testid="items-page">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Items</h1>
        <Link
          href="/dashboard/items/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          Add Item
        </Link>
      </div>

      {allItems.length === 0 ? (
        <EmptyState {...emptyStateCopy("items")} />
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200" data-testid="items-table">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Brand / Package
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  SKU
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Price
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {allItems.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{item.name}</div>
                    {item.description && (
                      <div className="text-sm text-gray-500 truncate max-w-xs">
                        {item.description}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {item.package ? (
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {item.package.brand.name}
                        </div>
                        {!item.package.isDefault && (
                          <div className="text-sm text-gray-500">
                            {item.package.name}
                            {item.package.size && item.package.unit && (
                              <span className="text-gray-400">
                                {" "}({item.package.size} {item.package.unit})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-sm text-gray-400">Not assigned</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {item.skuGenerated ? <NoSkuBadge /> : item.sku}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    ${parseFloat(item.price).toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                    <Link
                      href={`/dashboard/items/${item.id}/edit`}
                      className="text-blue-600 hover:text-blue-900"
                    >
                      Edit
                    </Link>
                    <DeleteItemButton itemId={item.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
