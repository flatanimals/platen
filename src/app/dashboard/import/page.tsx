"use client";

import { useState, useRef } from "react";
import Link from "next/link";

interface PreviewRow {
  rowNumber: number;
  brandName: string | null;
  packageName: string | null;
  itemSku: string | null;
  itemName: string | null;
  itemPrice: string | null;
  hasBrand: boolean;
  hasPackage: boolean;
  hasItem: boolean;
  errors: { row: number; field: string; message: string }[];
  warnings: string[];
  status: "ok" | "warning" | "error";
}

interface PreviewSummary {
  totalRows: number;
  uniqueBrands: number;
  uniquePackages: number;
  uniqueItems: number;
  errorCount: number;
  warningCount: number;
}

interface ImportResult {
  brands: { created: number; updated: number };
  packages: { created: number; updated: number };
  items: { created: number; updated: number };
  errors: { row: number; field: string; message: string }[];
  totalRows: number;
}

type ImportState = "idle" | "uploading" | "preview" | "importing" | "complete" | "error";

const CSV_TEMPLATE = `manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_description
Nature's Best Foods Inc.,Nature's Best,Fresh produce and natural foods,Bunch,1,bunch,Fresh produce bunch,Organic Bananas,PROD-001,1.49,Fresh organic bananas sold by the bunch
Nature's Best Foods Inc.,Nature's Best,,5oz Container,5,oz,Small container,Baby Spinach,PROD-002,4.49,Organic baby spinach leaves
Organic Valley Cooperative,Organic Valley,Premium organic dairy,Gallon,1,gal,1 gallon container,Organic Whole Milk,PROD-003,4.99,Fresh organic whole milk
Organic Valley Cooperative,Organic Valley,,Half Gallon,0.5,gal,Half gallon container,Organic 2% Milk,PROD-004,3.49,Fresh organic 2% milk
Organic Valley Cooperative,Organic Valley,,Dozen Eggs,12,ct,Carton of 12 eggs,Free Range Eggs,PROD-005,6.49,Dozen large free range eggs
,Artisan Bakery,Hand-crafted baked goods,Single Loaf,1,loaf,Single artisan loaf,Sourdough Bread,PROD-006,5.99,Fresh baked artisan sourdough loaf`;

export default function ImportPage() {
  const [state, setState] = useState<ImportState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [summary, setSummary] = useState<PreviewSummary | null>(null);
  const [canImport, setCanImport] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "catalog-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const processFile = async (selectedFile: File) => {
    if (!selectedFile.name.toLowerCase().endsWith(".csv")) {
      setError("Please select a CSV file");
      return;
    }

    setFile(selectedFile);
    setError(null);
    setState("uploading");

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("action", "preview");

    try {
      const response = await fetch("/api/import", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to parse CSV");
        setState("error");
        return;
      }

      setPreview(data.preview);
      setSummary(data.summary);
      setCanImport(data.canImport);
      setState("preview");
    } catch {
      setError("Failed to upload file");
      setState("error");
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    await processFile(selectedFile);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (!droppedFile) return;
    await processFile(droppedFile);
  };

  const handleImport = async () => {
    if (!file) return;

    setState("importing");
    setError(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("action", "import");

    try {
      const response = await fetch("/api/import", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Import failed");
        setState("error");
        return;
      }

      setResult(data.result);
      setState("complete");
    } catch {
      setError("Import failed");
      setState("error");
    }
  };

  const reset = () => {
    setState("idle");
    setError(null);
    setFile(null);
    setPreview([]);
    setSummary(null);
    setCanImport(false);
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Import Catalog</h1>
      </div>

      {/* Instructions */}
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Bulk Import Brands, Packages & Items</h2>
        <p className="text-gray-600 mb-4">
          Upload a CSV file to create or update your catalog in bulk. The import supports brands, packages, and items in a single file.
        </p>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <h3 className="font-medium text-blue-900 mb-2">How it works:</h3>
          <ul className="list-disc list-inside text-sm text-blue-800 space-y-1">
            <li><strong>Brands</strong> are matched by name (case-insensitive). Existing brands are updated with new description/manufacturer.</li>
            <li><strong>Packages</strong> are matched by brand + package name. Must have a brand in the same row.</li>
            <li><strong>Items</strong> are matched by SKU (case-insensitive). Price, name, description, and package link are updated on match.</li>
            <li>Leave cells empty to skip creating/updating that entity for a row.</li>
            <li>Items without package info will be imported without a package link.</li>
          </ul>
        </div>

        <button
          onClick={downloadTemplate}
          className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
        >
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download CSV Template
        </button>
      </div>

      {/* Upload Section */}
      {(state === "idle" || state === "error") && (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <h3 className="font-medium text-gray-900 mb-4">Upload CSV File</h3>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm mb-4">
              {error}
            </div>
          )}

          <div
            onDragOver={handleDragOver}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              isDragOver
                ? "border-blue-500 bg-blue-50"
                : "border-gray-300"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,text/plain,application/vnd.ms-excel"
              onChange={handleFileSelect}
              className="hidden"
              id="csv-upload"
            />
            <label
              htmlFor="csv-upload"
              className="cursor-pointer"
            >
              <svg className={`mx-auto h-12 w-12 ${isDragOver ? "text-blue-500" : "text-gray-400"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <p className="mt-2 text-sm text-gray-600">
                <span className="text-blue-600 font-medium hover:underline">Click to upload</span> or drag and drop
              </p>
              <p className="mt-1 text-xs text-gray-500">CSV files up to 5MB</p>
            </label>
          </div>
        </div>
      )}

      {/* Uploading */}
      {state === "uploading" && (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="flex items-center justify-center">
            <svg className="animate-spin h-6 w-6 text-blue-600 mr-3" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span className="text-gray-600">Parsing CSV...</span>
          </div>
        </div>
      )}

      {/* Preview */}
      {state === "preview" && summary && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-medium text-gray-900 mb-1">Preview: {file?.name}</h3>
                <p className="text-sm text-gray-500">{summary.totalRows} rows parsed</p>
              </div>
              <button
                onClick={reset}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Cancel
              </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <div className="text-2xl font-bold text-gray-900">{summary.uniqueBrands}</div>
                <div className="text-xs text-gray-500">Brands</div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <div className="text-2xl font-bold text-gray-900">{summary.uniquePackages}</div>
                <div className="text-xs text-gray-500">Packages</div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <div className="text-2xl font-bold text-gray-900">{summary.uniqueItems}</div>
                <div className="text-xs text-gray-500">Items</div>
              </div>
              <div className={`rounded-lg p-3 text-center ${summary.errorCount > 0 ? "bg-red-50" : "bg-gray-50"}`}>
                <div className={`text-2xl font-bold ${summary.errorCount > 0 ? "text-red-600" : "text-gray-900"}`}>
                  {summary.errorCount}
                </div>
                <div className="text-xs text-gray-500">Errors</div>
              </div>
              <div className={`rounded-lg p-3 text-center ${summary.warningCount > 0 ? "bg-yellow-50" : "bg-gray-50"}`}>
                <div className={`text-2xl font-bold ${summary.warningCount > 0 ? "text-yellow-600" : "text-gray-900"}`}>
                  {summary.warningCount}
                </div>
                <div className="text-xs text-gray-500">Warnings</div>
              </div>
            </div>

            {!canImport && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm mb-4">
                Please fix the errors above before importing. Rows with errors will be skipped.
              </div>
            )}

            {/* Preview Table */}
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Row</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Brand</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Package</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item SKU</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item Name</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Price</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Notes</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {preview.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={
                        row.status === "error"
                          ? "bg-red-50"
                          : row.status === "warning"
                          ? "bg-yellow-50"
                          : ""
                      }
                    >
                      <td className="px-3 py-2 text-gray-500">{row.rowNumber}</td>
                      <td className="px-3 py-2">
                        {row.status === "ok" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                            OK
                          </span>
                        )}
                        {row.status === "warning" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                            Warning
                          </span>
                        )}
                        {row.status === "error" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                            Error
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-gray-900">{row.brandName || "-"}</td>
                      <td className="px-3 py-2 text-gray-900">{row.packageName || "-"}</td>
                      <td className="px-3 py-2 font-mono text-gray-900">{row.itemSku || "-"}</td>
                      <td className="px-3 py-2 text-gray-900">{row.itemName || "-"}</td>
                      <td className="px-3 py-2 text-gray-900">
                        {row.itemPrice ? `$${parseFloat(row.itemPrice).toFixed(2)}` : "-"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.errors.map((err, i) => (
                          <div key={i} className="text-red-600">{err.message}</div>
                        ))}
                        {row.warnings.map((warn, i) => (
                          <div key={i} className="text-yellow-600">{warn}</div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.length === 100 && summary.totalRows > 100 && (
              <p className="text-sm text-gray-500 mt-2">
                Showing first 100 rows of {summary.totalRows}
              </p>
            )}

            {/* Import Button */}
            <div className="mt-6 flex gap-4">
              <button
                onClick={handleImport}
                disabled={!canImport}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm Import
              </button>
              <button
                onClick={reset}
                className="px-6 py-2 text-gray-600 hover:text-gray-900"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Importing */}
      {state === "importing" && (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center justify-center">
            <svg className="animate-spin h-6 w-6 text-blue-600 mr-3" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span className="text-gray-600">Importing data...</span>
          </div>
        </div>
      )}

      {/* Complete */}
      {state === "complete" && result && (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center mb-4">
            <div className="flex-shrink-0">
              <svg className="h-8 w-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-medium text-gray-900">Import Complete</h3>
              <p className="text-sm text-gray-500">Successfully processed {result.totalRows} rows</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-2">Brands</h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Created:</span>
                  <span className="font-medium text-green-600">{result.brands.created}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Updated:</span>
                  <span className="font-medium text-blue-600">{result.brands.updated}</span>
                </div>
              </div>
            </div>
            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-2">Packages</h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Created:</span>
                  <span className="font-medium text-green-600">{result.packages.created}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Updated:</span>
                  <span className="font-medium text-blue-600">{result.packages.updated}</span>
                </div>
              </div>
            </div>
            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-2">Items</h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Created:</span>
                  <span className="font-medium text-green-600">{result.items.created}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Updated:</span>
                  <span className="font-medium text-blue-600">{result.items.updated}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              onClick={reset}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
            >
              Import More
            </button>
            <Link
              href="/dashboard/brands"
              className="px-4 py-2 text-gray-600 hover:text-gray-900"
            >
              View Brands
            </Link>
            <Link
              href="/dashboard/items"
              className="px-4 py-2 text-gray-600 hover:text-gray-900"
            >
              View Items
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
