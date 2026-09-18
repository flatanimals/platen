"use client";

import { useState, useEffect } from "react";

interface Brand {
  id: string;
  name: string;
}

interface Package {
  id: string;
  name: string;
  size: string | null;
  unit: string | null;
  brandId: string;
}

interface PackageSelectorProps {
  brands: Brand[];
  packages: Package[];
  selectedPackageId: string | null;
  onChange: (packageId: string | null) => void;
}

export function PackageSelector({
  brands,
  packages,
  selectedPackageId,
  onChange,
}: PackageSelectorProps) {
  const selectedPackage = packages.find((p) => p.id === selectedPackageId);
  const [selectedBrandId, setSelectedBrandId] = useState<string>(
    selectedPackage?.brandId || ""
  );

  const filteredPackages = selectedBrandId
    ? packages.filter((p) => p.brandId === selectedBrandId)
    : [];

  useEffect(() => {
    if (selectedPackage && selectedPackage.brandId !== selectedBrandId) {
      setSelectedBrandId(selectedPackage.brandId);
    }
  }, [selectedPackage, selectedBrandId]);

  const handleBrandChange = (brandId: string) => {
    setSelectedBrandId(brandId);
    onChange(null);
  };

  const handlePackageChange = (packageId: string) => {
    onChange(packageId || null);
  };

  const formatPackageDisplay = (pkg: Package) => {
    if (pkg.size && pkg.unit) {
      return `${pkg.name} (${pkg.size} ${pkg.unit})`;
    }
    if (pkg.size || pkg.unit) {
      return `${pkg.name} (${pkg.size || pkg.unit})`;
    }
    return pkg.name;
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="brand" className="block text-sm font-medium text-gray-700 mb-1">
          Brand
        </label>
        <select
          id="brand"
          value={selectedBrandId}
          onChange={(e) => handleBrandChange(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
        >
          <option value="">Select a brand...</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="package" className="block text-sm font-medium text-gray-700 mb-1">
          Package
        </label>
        <select
          id="package"
          value={selectedPackageId || ""}
          onChange={(e) => handlePackageChange(e.target.value)}
          disabled={!selectedBrandId}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white disabled:bg-gray-100 disabled:cursor-not-allowed"
        >
          <option value="">
            {selectedBrandId ? "Select a package..." : "Select a brand first..."}
          </option>
          {filteredPackages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {formatPackageDisplay(pkg)}
            </option>
          ))}
        </select>
        {selectedBrandId && filteredPackages.length === 0 && (
          <p className="text-sm text-gray-500 mt-1">
            No packages for this brand yet.
          </p>
        )}
      </div>
    </div>
  );
}
