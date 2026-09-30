"use client";

import { useState } from "react";
import Link from "next/link";
import { AddItemsDrawer } from "./AddItemsDrawer";
import { QuantityEditor } from "./QuantityEditor";
import { RemoveItemButton } from "./RemoveItemButton";
import { NoSkuBadge } from "@/components/NoSkuBadge";
import { useTerms } from "@/components/TermsProvider";

interface ItemWithPackage {
  id: string;
  name: string;
  sku: string;
  price: string;
  description: string | null;
  package?: {
    id: string;
    name: string;
    isDefault: boolean;
    size: string | null;
    unit: string | null;
    brand: {
      id: string;
      name: string;
    };
  } | null;
}

interface ProjectItem {
  id: string;
  itemId: string;
  quantity: string;
  item: {
    id: string;
    name: string;
    sku: string;
    price: string;
  };
}

interface Customer {
  id: string;
  name: string;
  chain: string | null;
}

interface ProjectPageClientProps {
  project: {
    id: string;
    name: string;
    description: string | null;
    projectItems: ProjectItem[];
    customer: Customer | null;
  };
  availableItems: ItemWithPackage[];
  retailPriceMap: Record<string, string>;
  missingRetailCount: number;
}

export function ProjectPageClient({
  project,
  availableItems,
  retailPriceMap,
  missingRetailCount,
}: ProjectPageClientProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const t = useTerms();

  const existingItemIds = new Set(project.projectItems.map((pi) => pi.itemId));
  const totalTags = project.projectItems.reduce(
    (sum, pi) => sum + (parseInt(pi.quantity, 10) || 1),
    0
  );

  return (
    <div>
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
          {project.description && (
            <p className="text-gray-600 mt-1">{project.description}</p>
          )}
          {project.customer && (
            <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
                <div>
                  <span className="text-sm font-medium text-green-800">{t.account}:</span>{" "}
                  <Link
                    href={`/dashboard/customers/${project.customer.id}`}
                    className="text-sm font-semibold text-green-700 hover:underline"
                  >
                    {project.customer.name}
                  </Link>
                  {project.customer.chain && (
                    <span className="ml-1 text-sm text-green-600">
                      ({project.customer.chain})
                    </span>
                  )}
                </div>
              </div>
              {t.storePricing && (<p className="mt-1 text-xs text-green-600 ml-7">
                {t.projectPricingNote}
              </p>)}
            </div>
          )}
          {t.storePricing && project.customer && missingRetailCount > 0 && (
            <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-amber-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                <span className="text-sm font-medium text-amber-800">
                  {missingRetailCount} item{missingRetailCount !== 1 ? "s" : ""} {t.missingPrice} — using catalog
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="flex gap-3">
          <Link
            href={`/dashboard/projects/${project.id}/edit`}
            className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Edit
          </Link>
          <Link
            href={`/dashboard/projects/${project.id}/preview`}
            className="px-4 py-2 text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
          >
            Preview
          </Link>
          <Link
            href={`/api/projects/${project.id}/pdf`}
            target="_blank"
            className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            Generate PDF
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold text-gray-900">Project Items</h2>
            {project.projectItems.length > 0 && (
              <span className="text-sm text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                Total: {totalTags} tag{totalTags !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <button
            onClick={() => setDrawerOpen(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Items
          </button>
        </div>

        {project.projectItems.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-gray-400 mb-3">
              <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                />
              </svg>
            </div>
            <p className="text-gray-500 mb-4">No items in this project yet.</p>
            <button
              onClick={() => setDrawerOpen(true)}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              Add your first items →
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Item
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider w-36">
                    Quantity
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-32">
                    Price
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-16">
                    
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {project.projectItems.map((projectItem) => {
                  const catalogPrice = parseFloat(projectItem.item.price).toFixed(2);
                  const retailPrice = retailPriceMap[projectItem.itemId];
                  const hasRetailPrice = !!retailPrice;
                  const hasCustomer = !!project.customer;
                  const qty = parseInt(projectItem.quantity, 10) || 1;

                  return (
                    <tr key={projectItem.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <p className="font-medium text-gray-900">{projectItem.item.name}</p>
                        <p className="text-sm text-gray-500">{projectItem.item.sku ? `SKU: ${projectItem.item.sku}` : <NoSkuBadge />}</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-center">
                          <QuantityEditor
                            projectId={project.id}
                            projectItemId={projectItem.id}
                            initialQuantity={qty}
                          />
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {hasRetailPrice ? (
                          <>
                            <p>
                              <span className="font-bold text-green-600">
                                ${parseFloat(retailPrice).toFixed(2)}
                              </span>
                              <span className="text-green-500 ml-1 text-xs">{t.accountLower}</span>
                            </p>
                            <p className="text-xs text-gray-500">catalog: ${catalogPrice}</p>
                          </>
                        ) : hasCustomer ? (
                          <p>
                            <span className="font-bold text-amber-600">${catalogPrice}</span>
                            <span className="text-amber-500 ml-1 text-xs">fallback</span>
                          </p>
                        ) : (
                          <p className="font-medium text-gray-900">${catalogPrice}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <RemoveItemButton projectId={project.id} projectItemId={projectItem.id} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AddItemsDrawer
        projectId={project.id}
        items={availableItems}
        existingItemIds={existingItemIds}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
