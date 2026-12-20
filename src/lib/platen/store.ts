/**
 * Platen store adapters — Drizzle (production) and in-memory (evals/tests).
 * Domain logic lives in the service ops; stores only persist/query.
 */

import { randomUUID } from "crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  accounts,
  brands,
  packages,
  items,
  projects,
  projectItems,
  imports,
  importPriceChanges,
} from "@/db/schema";
import { IMPORT_RETENTION, hasReview } from "@/lib/import-history";
import { type PlatenParsedRow } from "@/lib/platen-csv";
import { PlatenServiceError } from "./errors";
import type { ImportMutationCounts } from "./types";

type Db = typeof import("@/db").db;
export type PlatenDb = Db;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface StoreBrand {
  id: string;
  accountId: string;
  name: string;
  description: string | null;
  manufacturerName: string | null;
}

export interface StorePackage {
  id: string;
  accountId: string;
  brandId: string;
  name: string;
  size: string | null;
  unit: string | null;
  description: string | null;
}

export interface StoreItem {
  id: string;
  accountId: string;
  packageId: string | null;
  name: string;
  sku: string;
  price: string;
  upc: string | null;
  description: string | null;
  externalId: string | null;
}

export interface StoreProject {
  id: string;
  accountId: string;
  name: string;
  description: string | null;
}

export interface StoreProjectItem {
  id: string;
  projectId: string;
  itemId: string;
  quantity: string;
}

export interface StoreProjectTagLine {
  itemId: string;
  quantity: number;
  name: string;
  sku: string;
  price: string;
  upc: string | null;
  brandName?: string;
  packageName?: string;
}

export interface ApplyImportPriceChange {
  itemId: string;
  oldPrice: string;
  newPrice: string;
  rowIndex: number;
}

export interface ApplyImportResult {
  counts: ImportMutationCounts;
  importId?: string;
  priceChanges: ApplyImportPriceChange[];
  totalRows: number;
}

export interface PlatenStore {
  ensureAccount(accountId: string): Promise<void>;
  listBrands(accountId: string): Promise<StoreBrand[]>;
  listPackages(accountId: string): Promise<StorePackage[]>;
  listItems(accountId: string): Promise<StoreItem[]>;
  findItemsByIds(accountId: string, itemIds: string[]): Promise<StoreItem[]>;
  createProject(input: {
    accountId: string;
    name: string;
    description?: string | null;
    items: Array<{ itemId: string; quantity: number }>;
  }): Promise<{ project: StoreProject; projectItems: StoreProjectItem[] }>;
  getProject(accountId: string, projectId: string): Promise<StoreProject | null>;
  loadProjectTagLines(
    accountId: string,
    projectId: string
  ): Promise<{ project: StoreProject; lines: StoreProjectTagLine[] } | null>;
  applyPlatenImport(
    accountId: string,
    rows: PlatenParsedRow[],
    fileName?: string
  ): Promise<ApplyImportResult>;
}

/**
 * Drizzle-backed store. Pass the app `db` explicitly so eval/memory imports of
 * this module never open a Postgres connection at load time.
 */
export function createDrizzleStore(database: Db): PlatenStore {
  return {
    async ensureAccount(accountId) {
      const row = await database.query.accounts.findFirst({
        where: eq(accounts.id, accountId),
        columns: { id: true },
      });
      if (!row) {
        throw new PlatenServiceError({
          code: "NOT_FOUND",
          field: "accountId",
          message: `Account ${accountId} not found`,
          hint: "Confirm accountId belongs to an existing Platen tenant.",
        });
      }
    },

    async listBrands(accountId) {
      return database.query.brands.findMany({
        where: eq(brands.accountId, accountId),
      });
    },

    async listPackages(accountId) {
      return database.query.packages.findMany({
        where: eq(packages.accountId, accountId),
      });
    },

    async listItems(accountId) {
      return database.query.items.findMany({
        where: eq(items.accountId, accountId),
      });
    },

    async findItemsByIds(accountId, itemIds) {
      if (itemIds.length === 0) return [];
      return database.query.items.findMany({
        where: and(eq(items.accountId, accountId), inArray(items.id, itemIds)),
      });
    },

    async createProject(input) {
      return database.transaction(async (tx) => {
        const [project] = await tx
          .insert(projects)
          .values({
            accountId: input.accountId,
            name: input.name,
            description: input.description ?? null,
          })
          .returning();

        const inserted =
          input.items.length === 0
            ? []
            : await tx
                .insert(projectItems)
                .values(
                  input.items.map((line) => ({
                    projectId: project.id,
                    itemId: line.itemId,
                    quantity: String(line.quantity),
                  }))
                )
                .returning();

        return {
          project: {
            id: project.id,
            accountId: project.accountId,
            name: project.name,
            description: project.description,
          },
          projectItems: inserted.map((row) => ({
            id: row.id,
            projectId: row.projectId,
            itemId: row.itemId,
            quantity: row.quantity,
          })),
        };
      });
    },

    async getProject(accountId, projectId) {
      const project = await database.query.projects.findFirst({
        where: and(eq(projects.id, projectId), eq(projects.accountId, accountId)),
      });
      if (!project) return null;
      return {
        id: project.id,
        accountId: project.accountId,
        name: project.name,
        description: project.description,
      };
    },

    async loadProjectTagLines(accountId, projectId) {
      const project = await database.query.projects.findFirst({
        where: and(eq(projects.id, projectId), eq(projects.accountId, accountId)),
        with: {
          projectItems: {
            with: {
              item: {
                with: {
                  package: {
                    with: { brand: true },
                  },
                },
              },
            },
          },
        },
      });
      if (!project) return null;
      return {
        project: {
          id: project.id,
          accountId: project.accountId,
          name: project.name,
          description: project.description,
        },
        lines: project.projectItems.map((pi) => ({
          itemId: pi.itemId,
          quantity: Number(pi.quantity) || 1,
          name: pi.item.name,
          sku: pi.item.sku,
          price: pi.item.price,
          upc: pi.item.upc,
          brandName: pi.item.package?.brand?.name,
          packageName: pi.item.package?.name,
        })),
      };
    },

    async applyPlatenImport(accountId, rows, fileName) {
      const result = await database.transaction((tx) =>
        performPlatenImportTx(tx, accountId, rows, fileName)
      );
      return result;
    },
  };
}

/**
 * Shared Platen CSV writer used by the HTTP import route and the service layer.
 * One transaction; row-level matching mirrors historical `/api/import` behavior.
 */
export async function performPlatenImportTx(
  tx: Tx,
  accountId: string,
  rows: PlatenParsedRow[],
  fileName?: string,
  progress?: { rowNumber: number }
): Promise<ApplyImportResult> {
  const counts: ImportMutationCounts = {
    brands: { created: 0, updated: 0 },
    packages: { created: 0, updated: 0 },
    items: { created: 0, updated: 0, pricesChanged: 0, skipped: 0 },
  };

  const priceChanges: ApplyImportPriceChange[] = [];
  const newItems: Array<{ itemId: string; price: string; rowIndex: number }> = [];
  const validRows = rows.filter((r) => r.errors.length === 0 && r.duplicateOfRow === undefined);
  counts.items.skipped = rows.length - validRows.length;

  const brandCache = new Map<string, string>();
  const packageCache = new Map<string, string>();
  const brandFields = new Map<
    string,
    { description: string | null; manufacturerName: string | null }
  >();
  const packageFields = new Map<
    string,
    { size: string | null; unit: string | null; description: string | null }
  >();
  const createdBrandIds = new Set<string>();
  const updatedBrandIds = new Set<string>();
  const createdPackageIds = new Set<string>();
  const updatedPackageIds = new Set<string>();

  const existingBrands = await tx.query.brands.findMany({
    where: eq(brands.accountId, accountId),
  });
  for (const b of existingBrands) {
    brandCache.set(b.name.toLowerCase().trim(), b.id);
    brandFields.set(b.id, {
      description: b.description,
      manufacturerName: b.manufacturerName,
    });
  }

  const existingPackages = await tx.query.packages.findMany({
    where: eq(packages.accountId, accountId),
  });
  for (const p of existingPackages) {
    packageCache.set(`${p.brandId}|${p.name.toLowerCase().trim()}`, p.id);
    packageFields.set(p.id, { size: p.size, unit: p.unit, description: p.description });
  }

  const existingItems = await tx.query.items.findMany({
    where: eq(items.accountId, accountId),
  });
  const itemCache = new Map<string, { id: string; price: string }>();
  for (const item of existingItems) {
    itemCache.set(item.sku.toLowerCase().trim(), { id: item.id, price: item.price });
  }

  for (const row of validRows) {
    if (progress) progress.rowNumber = row.rowNumber;
    const { raw, hasBrand, hasPackage, hasItem } = row;
    let brandId: string | null = null;
    let packageId: string | null = null;

    if (hasBrand) {
      const brandNameLower = raw.brand_name.trim().toLowerCase();
      const existingBrandId = brandCache.get(brandNameLower);

      if (existingBrandId) {
        const current = brandFields.get(existingBrandId) ?? {
          description: null,
          manufacturerName: null,
        };
        const updateData: { description?: string; manufacturerName?: string } = {};
        const description = raw.brand_description.trim();
        const manufacturerName = raw.manufacturer_name.trim();
        if (description && description !== current.description) updateData.description = description;
        if (manufacturerName && manufacturerName !== current.manufacturerName) {
          updateData.manufacturerName = manufacturerName;
        }
        if (Object.keys(updateData).length > 0) {
          await tx
            .update(brands)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(brands.id, existingBrandId), eq(brands.accountId, accountId)));
          brandFields.set(existingBrandId, { ...current, ...updateData });
          if (!createdBrandIds.has(existingBrandId)) updatedBrandIds.add(existingBrandId);
        }
        brandId = existingBrandId;
      } else {
        const [newBrand] = await tx
          .insert(brands)
          .values({
            accountId,
            name: raw.brand_name.trim(),
            description: raw.brand_description.trim() || null,
            manufacturerName: raw.manufacturer_name.trim() || null,
          })
          .returning();
        brandId = newBrand.id;
        brandCache.set(brandNameLower, brandId);
        brandFields.set(brandId, {
          description: raw.brand_description.trim() || null,
          manufacturerName: raw.manufacturer_name.trim() || null,
        });
        createdBrandIds.add(brandId);
        counts.brands.created++;
      }
    }

    if (hasPackage && brandId) {
      const packageKey = `${brandId}|${raw.package_name.trim().toLowerCase()}`;
      const existingPackageId = packageCache.get(packageKey);

      if (existingPackageId) {
        const current = packageFields.get(existingPackageId) ?? {
          size: null,
          unit: null,
          description: null,
        };
        const updateData: { size?: string; unit?: string; description?: string } = {};
        const size = raw.package_size.trim();
        const unit = raw.package_unit.trim();
        const description = raw.package_description.trim();
        if (size && size !== current.size) updateData.size = size;
        if (unit && unit !== current.unit) updateData.unit = unit;
        if (description && description !== current.description) updateData.description = description;
        if (Object.keys(updateData).length > 0) {
          await tx
            .update(packages)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(packages.id, existingPackageId), eq(packages.accountId, accountId)));
          packageFields.set(existingPackageId, { ...current, ...updateData });
          if (!createdPackageIds.has(existingPackageId)) updatedPackageIds.add(existingPackageId);
        }
        packageId = existingPackageId;
      } else {
        const [newPackage] = await tx
          .insert(packages)
          .values({
            accountId,
            brandId,
            name: raw.package_name.trim(),
            size: raw.package_size.trim() || null,
            unit: raw.package_unit.trim() || null,
            description: raw.package_description.trim() || null,
          })
          .returning();
        packageId = newPackage.id;
        packageCache.set(packageKey, packageId);
        packageFields.set(packageId, {
          size: raw.package_size.trim() || null,
          unit: raw.package_unit.trim() || null,
          description: raw.package_description.trim() || null,
        });
        createdPackageIds.add(packageId);
        counts.packages.created++;
      }
    }

    if (hasItem) {
      const skuLower = raw.item_sku.trim().toLowerCase();
      const existingItem = itemCache.get(skuLower);

      if (existingItem) {
        const oldPrice = parseFloat(existingItem.price).toFixed(2);
        const newPrice = parseFloat(raw.item_price.trim()).toFixed(2);
        const priceChanged = oldPrice !== newPrice;

        await tx
          .update(items)
          .set({
            name: raw.item_name.trim(),
            price: raw.item_price.trim(),
            upc: raw.item_upc.trim() || null,
            description: raw.item_description.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            packageId: packageId,
            updatedAt: new Date(),
          })
          .where(and(eq(items.id, existingItem.id), eq(items.accountId, accountId)));
        counts.items.updated++;
        if (priceChanged) {
          counts.items.pricesChanged++;
          priceChanges.push({
            itemId: existingItem.id,
            oldPrice,
            newPrice,
            rowIndex: row.rowNumber,
          });
        }
      } else {
        const [newItem] = await tx
          .insert(items)
          .values({
            accountId,
            name: raw.item_name.trim(),
            sku: raw.item_sku.trim(),
            price: raw.item_price.trim(),
            upc: raw.item_upc.trim() || null,
            description: raw.item_description.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            packageId: packageId,
          })
          .returning();
        itemCache.set(skuLower, { id: newItem.id, price: raw.item_price.trim() });
        newItems.push({
          itemId: newItem.id,
          price: raw.item_price.trim(),
          rowIndex: row.rowNumber,
        });
        counts.items.created++;
      }
    }
  }

  if (progress) progress.rowNumber = 0;
  counts.brands.updated = updatedBrandIds.size;
  counts.packages.updated = updatedPackageIds.size;

  const [importRecord] = await tx
    .insert(imports)
    .values({
      accountId,
      format: "platen",
      fileName: fileName || null,
      itemsCreated: String(counts.items.created),
      itemsUpdated: String(counts.items.updated),
      pricesChanged: String(priceChanges.length),
    })
    .returning();

  if (priceChanges.length > 0 || newItems.length > 0) {
    await tx.insert(importPriceChanges).values([
      ...priceChanges.map((pc) => ({
        importId: importRecord.id,
        itemId: pc.itemId,
        oldPrice: pc.oldPrice,
        newPrice: pc.newPrice,
        rowIndex: pc.rowIndex,
      })),
      ...newItems.map((n) => ({
        importId: importRecord.id,
        itemId: n.itemId,
        oldPrice: null,
        newPrice: n.price || "0",
        isNew: true,
        rowIndex: n.rowIndex,
      })),
    ]);
  }

  await tx.execute(sql`
    delete from imports
    where account_id = ${accountId}
      and id not in (
        select id from imports where account_id = ${accountId}
        order by created_at desc, id desc
        limit ${IMPORT_RETENTION}
      )`);

  const importId = hasReview({
    itemsCreated: newItems.length,
    pricesChanged: priceChanges.length,
  })
    ? importRecord.id
    : undefined;

  return { counts, importId, priceChanges, totalRows: rows.length };
}

/** In-memory store for deterministic evals and unit tests (no Postgres). */
export class MemoryPlatenStore implements PlatenStore {
  readonly accountIds = new Set<string>();
  brands: StoreBrand[] = [];
  packages: StorePackage[] = [];
  items: StoreItem[] = [];
  projects: StoreProject[] = [];
  projectItems: StoreProjectItem[] = [];
  private mutated = false;

  constructor(seedAccountIds: string[] = []) {
    for (const id of seedAccountIds) this.accountIds.add(id);
  }

  /** True if any write method ran (used by dryRun safety evals). */
  didMutate(): boolean {
    return this.mutated;
  }

  resetMutationFlag(): void {
    this.mutated = false;
  }

  ensureAccountSync(accountId: string): void {
    if (!this.accountIds.has(accountId)) {
      throw new PlatenServiceError({
        code: "NOT_FOUND",
        field: "accountId",
        message: `Account ${accountId} not found`,
        hint: "Confirm accountId belongs to an existing Platen tenant.",
      });
    }
  }

  async ensureAccount(accountId: string): Promise<void> {
    this.ensureAccountSync(accountId);
  }

  async listBrands(accountId: string): Promise<StoreBrand[]> {
    return this.brands.filter((b) => b.accountId === accountId);
  }

  async listPackages(accountId: string): Promise<StorePackage[]> {
    return this.packages.filter((p) => p.accountId === accountId);
  }

  async listItems(accountId: string): Promise<StoreItem[]> {
    return this.items.filter((i) => i.accountId === accountId);
  }

  async findItemsByIds(accountId: string, itemIds: string[]): Promise<StoreItem[]> {
    const want = new Set(itemIds);
    return this.items.filter((i) => i.accountId === accountId && want.has(i.id));
  }

  async createProject(input: {
    accountId: string;
    name: string;
    description?: string | null;
    items: Array<{ itemId: string; quantity: number }>;
  }): Promise<{ project: StoreProject; projectItems: StoreProjectItem[] }> {
    this.mutated = true;
    const project: StoreProject = {
      id: randomUUID(),
      accountId: input.accountId,
      name: input.name,
      description: input.description ?? null,
    };
    this.projects.push(project);
    const lines = input.items.map((line) => {
      const row: StoreProjectItem = {
        id: randomUUID(),
        projectId: project.id,
        itemId: line.itemId,
        quantity: String(line.quantity),
      };
      this.projectItems.push(row);
      return row;
    });
    return { project, projectItems: lines };
  }

  async getProject(accountId: string, projectId: string): Promise<StoreProject | null> {
    return (
      this.projects.find((p) => p.id === projectId && p.accountId === accountId) ?? null
    );
  }

  async loadProjectTagLines(
    accountId: string,
    projectId: string
  ): Promise<{ project: StoreProject; lines: StoreProjectTagLine[] } | null> {
    const project = await this.getProject(accountId, projectId);
    if (!project) return null;
    const lines = this.projectItems
      .filter((pi) => pi.projectId === projectId)
      .map((pi) => {
        const item = this.items.find((i) => i.id === pi.itemId)!;
        const pkg = item.packageId
          ? this.packages.find((p) => p.id === item.packageId)
          : undefined;
        const brand = pkg ? this.brands.find((b) => b.id === pkg.brandId) : undefined;
        return {
          itemId: pi.itemId,
          quantity: Number(pi.quantity) || 1,
          name: item.name,
          sku: item.sku,
          price: item.price,
          upc: item.upc,
          brandName: brand?.name,
          packageName: pkg?.name,
        };
      });
    return { project, lines };
  }

  async applyPlatenImport(
    accountId: string,
    rows: PlatenParsedRow[],
    _fileName?: string
  ): Promise<ApplyImportResult> {
    this.mutated = true;
    const counts: ImportMutationCounts = {
      brands: { created: 0, updated: 0 },
      packages: { created: 0, updated: 0 },
      items: { created: 0, updated: 0, pricesChanged: 0, skipped: 0 },
    };
    const validRows = rows.filter((r) => r.errors.length === 0 && r.duplicateOfRow === undefined);
    counts.items.skipped = rows.length - validRows.length;

    const brandByName = new Map(
      this.brands
        .filter((b) => b.accountId === accountId)
        .map((b) => [b.name.toLowerCase(), b] as const)
    );
    const packageByKey = new Map<string, StorePackage>();
    for (const p of this.packages) {
      if (p.accountId !== accountId) continue;
      packageByKey.set(`${p.brandId}|${p.name.toLowerCase()}`, p);
    }
    const itemBySku = new Map(
      this.items
        .filter((i) => i.accountId === accountId)
        .map((i) => [i.sku.toLowerCase(), i] as const)
    );

    for (const row of validRows) {
      const { raw, hasBrand, hasPackage, hasItem } = row;
      let brandId: string | null = null;
      let packageId: string | null = null;

      if (hasBrand) {
        const key = raw.brand_name.trim().toLowerCase();
        const existing = brandByName.get(key);
        if (existing) {
          let changed = false;
          const desc = raw.brand_description.trim();
          const mfr = raw.manufacturer_name.trim();
          if (desc && desc !== (existing.description ?? "")) {
            existing.description = desc;
            changed = true;
          }
          if (mfr && mfr !== (existing.manufacturerName ?? "")) {
            existing.manufacturerName = mfr;
            changed = true;
          }
          if (changed) counts.brands.updated++;
          brandId = existing.id;
        } else {
          const brand: StoreBrand = {
            id: randomUUID(),
            accountId,
            name: raw.brand_name.trim(),
            description: raw.brand_description.trim() || null,
            manufacturerName: raw.manufacturer_name.trim() || null,
          };
          this.brands.push(brand);
          brandByName.set(key, brand);
          brandId = brand.id;
          counts.brands.created++;
        }
      }

      if (hasPackage && brandId) {
        const key = `${brandId}|${raw.package_name.trim().toLowerCase()}`;
        const existing = packageByKey.get(key);
        if (existing) {
          let changed = false;
          const size = raw.package_size.trim();
          const unit = raw.package_unit.trim();
          const desc = raw.package_description.trim();
          if (size && size !== (existing.size ?? "")) {
            existing.size = size;
            changed = true;
          }
          if (unit && unit !== (existing.unit ?? "")) {
            existing.unit = unit;
            changed = true;
          }
          if (desc && desc !== (existing.description ?? "")) {
            existing.description = desc;
            changed = true;
          }
          if (changed) counts.packages.updated++;
          packageId = existing.id;
        } else {
          const pkg: StorePackage = {
            id: randomUUID(),
            accountId,
            brandId,
            name: raw.package_name.trim(),
            size: raw.package_size.trim() || null,
            unit: raw.package_unit.trim() || null,
            description: raw.package_description.trim() || null,
          };
          this.packages.push(pkg);
          packageByKey.set(key, pkg);
          packageId = pkg.id;
          counts.packages.created++;
        }
      }

      if (hasItem) {
        const skuKey = raw.item_sku.trim().toLowerCase();
        const existing = itemBySku.get(skuKey);
        if (existing) {
          const oldPrice = parseFloat(existing.price).toFixed(2);
          const newPrice = parseFloat(raw.item_price.trim()).toFixed(2);
          existing.name = raw.item_name.trim();
          existing.price = raw.item_price.trim();
          existing.upc = raw.item_upc.trim() || null;
          existing.description = raw.item_description.trim() || null;
          existing.externalId = raw.item_external_id.trim() || null;
          existing.packageId = packageId;
          counts.items.updated++;
          if (oldPrice !== newPrice) counts.items.pricesChanged++;
        } else {
          const item: StoreItem = {
            id: randomUUID(),
            accountId,
            packageId,
            name: raw.item_name.trim(),
            sku: raw.item_sku.trim(),
            price: raw.item_price.trim(),
            upc: raw.item_upc.trim() || null,
            description: raw.item_description.trim() || null,
            externalId: raw.item_external_id.trim() || null,
          };
          this.items.push(item);
          itemBySku.set(skuKey, item);
          counts.items.created++;
        }
      }
    }

    return { counts, importId: undefined, priceChanges: [], totalRows: rows.length };
  }
}
