import { requireAccountId } from "./account";
import { PlatenServiceError } from "./errors";
import type { PlatenStore } from "./store";
import type {
  CatalogEntityType,
  SearchCatalogHit,
  SearchCatalogInput,
  SearchCatalogResult,
} from "./types";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function includesQuery(haystack: string | null | undefined, query: string): boolean {
  if (!haystack) return false;
  return haystack.toLowerCase().includes(query);
}

export async function searchCatalog(
  input: SearchCatalogInput,
  store: PlatenStore
): Promise<SearchCatalogResult> {
  const accountId = requireAccountId(input.accountId);

  const limit = Math.min(
    Math.max(1, input.limit ?? DEFAULT_LIMIT),
    MAX_LIMIT
  );
  const offset = Math.max(0, input.offset ?? 0);
  const types: CatalogEntityType[] =
    input.types && input.types.length > 0
      ? input.types
      : ["brand", "package", "item"];
  const q = (input.query ?? "").trim().toLowerCase();

  if (input.brandId !== undefined && input.brandId !== null && input.brandId !== "") {
    const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.brandId
    );
    if (!uuidOk) {
      throw new PlatenServiceError({
        code: "INVALID_ARGUMENT",
        field: "brandId",
        message: "brandId must be a UUID when provided",
        hint: "Omit brandId or pass a brand id from search_catalog / your catalog.",
      });
    }
  }

  await store.ensureAccount(accountId);

  const [brands, packages, items] = await Promise.all([
    store.listBrands(accountId),
    store.listPackages(accountId),
    store.listItems(accountId),
  ]);

  const brandById = new Map(brands.map((b) => [b.id, b] as const));
  const packageById = new Map(packages.map((p) => [p.id, p] as const));

  const hits: SearchCatalogHit[] = [];

  if (types.includes("brand")) {
    for (const brand of brands) {
      if (input.brandId && brand.id !== input.brandId) continue;
      if (
        q &&
        !includesQuery(brand.name, q) &&
        !includesQuery(brand.manufacturerName, q) &&
        !includesQuery(brand.description, q)
      ) {
        continue;
      }
      hits.push({
        type: "brand",
        id: brand.id,
        name: brand.name,
        manufacturerName: brand.manufacturerName,
      });
    }
  }

  if (types.includes("package")) {
    for (const pkg of packages) {
      if (input.brandId && pkg.brandId !== input.brandId) continue;
      if (input.packageId && pkg.id !== input.packageId) continue;
      const brand = brandById.get(pkg.brandId);
      if (
        q &&
        !includesQuery(pkg.name, q) &&
        !includesQuery(pkg.description, q) &&
        !includesQuery(brand?.name, q)
      ) {
        continue;
      }
      hits.push({
        type: "package",
        id: pkg.id,
        name: pkg.name,
        brandId: pkg.brandId,
        brandName: brand?.name,
        packageId: pkg.id,
        packageName: pkg.name,
      });
    }
  }

  if (types.includes("item")) {
    for (const item of items) {
      if (input.packageId && item.packageId !== input.packageId) continue;
      const pkg = item.packageId ? packageById.get(item.packageId) : undefined;
      if (input.brandId && pkg?.brandId !== input.brandId) continue;
      const brand = pkg ? brandById.get(pkg.brandId) : undefined;
      if (
        q &&
        !includesQuery(item.name, q) &&
        !includesQuery(item.sku, q) &&
        !includesQuery(item.upc, q) &&
        !includesQuery(brand?.name, q) &&
        !includesQuery(pkg?.name, q)
      ) {
        continue;
      }
      hits.push({
        type: "item",
        id: item.id,
        name: item.name,
        sku: item.sku,
        upc: item.upc,
        price: item.price,
        brandId: brand?.id,
        brandName: brand?.name,
        packageId: pkg?.id,
        packageName: pkg?.name,
      });
    }
  }

  const total = hits.length;
  return {
    hits: hits.slice(offset, offset + limit),
    total,
    limit,
    offset,
  };
}
