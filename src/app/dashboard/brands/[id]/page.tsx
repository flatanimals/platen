import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands, packages } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { DeletePackageButton } from "./DeletePackageButton";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function BrandDetailPage({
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

  const brandPackages = await db.query.packages.findMany({
    where: and(eq(packages.brandId, params.id), eq(packages.accountId, accountId)),
    orderBy: [desc(packages.createdAt)],
  });

  return (
    <div>
      <div className="mb-6">
        <Link href="/dashboard/brands" className="text-blue-600 hover:underline text-sm mb-2 inline-block">
          &larr; Back to Brands
        </Link>
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{brand.name}</h1>
            {brand.manufacturerName && (
              <p className="text-gray-500 mt-1">by {brand.manufacturerName}</p>
            )}
            {brand.description && (
              <p className="text-gray-600 mt-2">{brand.description}</p>
            )}
          </div>
          <Link
            href={`/dashboard/brands/${brand.id}/edit`}
            className="px-4 py-2 text-blue-600 border border-blue-600 rounded-lg font-medium hover:bg-blue-50 transition-colors"
          >
            Edit Brand
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Packages</h2>
          <Link
            href={`/dashboard/brands/${brand.id}/packages/new`}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm"
          >
            Add Package
          </Link>
        </div>

        {brandPackages.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-600 mb-4">No packages yet for this brand.</p>
            <Link
              href={`/dashboard/brands/${brand.id}/packages/new`}
              className="text-blue-600 hover:underline"
            >
              Add your first package
            </Link>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Package Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Size
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {brandPackages.map((pkg) => (
                <tr key={pkg.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-gray-900">{pkg.name}</div>
                    {pkg.description && (
                      <div className="text-sm text-gray-500 truncate max-w-xs">
                        {pkg.description}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {pkg.size && pkg.unit
                      ? `${pkg.size} ${pkg.unit}`
                      : pkg.size || pkg.unit || "-"}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-medium space-x-3">
                    <Link
                      href={`/dashboard/brands/${brand.id}/packages/${pkg.id}/edit`}
                      className="text-blue-600 hover:text-blue-900"
                    >
                      Edit
                    </Link>
                    <DeletePackageButton packageId={pkg.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
