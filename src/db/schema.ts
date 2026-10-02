import { pgTable, text, timestamp, uuid, decimal, boolean, uniqueIndex, index, integer, bigserial } from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // Wording skin for the whole tenant (#49): distributor = Account/door, retailer = Store.
  skin: text("skin").$type<"distributor" | "retailer">().default("distributor").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  isOwner: boolean("is_owner").default(false).notNull(),
  // Set when Ops issues a one-time password (scripts/create-tenant.ts). The
  // dashboard shows only the change-password screen until the user picks
  // their own; POST /api/account/password clears it.
  mustChangePassword: boolean("must_change_password").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Fixed-window counters for auth rate limits (src/lib/rate-limit.ts). Keys are
// sha256 hashes of "<bucket>:<email|ip|userId>", so no email or IP is stored.
// Postgres-backed so the limit holds across Fly machines and restarts.
export const authRateLimits = pgTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
  count: integer("count").default(0).notNull(),
});

export const brands = pgTable("brands", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  manufacturerName: text("manufacturer_name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const packages = pgTable("packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  size: text("size"),
  unit: text("unit"),
  description: text("description"),
  // True only for the brand-level package the Shopify importer creates for a
  // "Default Title" variant (no options). It links the item to its brand and
  // is not a real package, so it is never shown as one (#44).
  isDefault: boolean("is_default").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const items = pgTable("items", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  packageId: uuid("package_id")
    .references(() => packages.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  sku: text("sku").notNull(),
  skuGenerated: boolean("sku_generated").default(false).notNull(),
  externalId: text("external_id"),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  compareAtPrice: decimal("compare_at_price", { precision: 10, scale: 2 }),
  upc: text("upc"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  accountSkuUnique: uniqueIndex("items_account_id_sku_unique").on(table.accountId, table.sku),
  externalIdIdx: index("items_external_id_idx").on(table.externalId),
}));

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  chain: text("chain"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  zip: text("zip"),
  externalId: text("external_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  accountExternalIdIdx: uniqueIndex("customers_account_external_id_idx")
    .on(table.accountId, table.externalId)
    .where(sql`external_id IS NOT NULL`),
}));

export const retails = pgTable("retails", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  itemId: uuid("item_id")
    .notNull()
    .references(() => items.id, { onDelete: "cascade" }),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  customerItemUnique: uniqueIndex("retails_customer_item_unique").on(table.customerId, table.itemId),
}));

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id")
    .references(() => customers.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const projectItems = pgTable("project_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  itemId: uuid("item_id")
    .notNull()
    .references(() => items.id, { onDelete: "cascade" }),
  quantity: decimal("quantity", { precision: 10, scale: 0 }).default("1").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  // Line order (src/lib/projects/item-order.ts). A sequence, so a multi-row
  // INSERT keeps the order of its VALUES list: insert lines in the order they
  // should print (CSV row order for import projects, selection order for adds).
  position: bigserial("position", { mode: "number" }).notNull(),
});

// Relations
export const accountsRelations = relations(accounts, ({ many }) => ({
  users: many(users),
  brands: many(brands),
  packages: many(packages),
  items: many(items),
  projects: many(projects),
  customers: many(customers),
  retails: many(retails),
  imports: many(imports),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  account: one(accounts, {
    fields: [brands.accountId],
    references: [accounts.id],
  }),
  packages: many(packages),
}));

export const packagesRelations = relations(packages, ({ one, many }) => ({
  account: one(accounts, {
    fields: [packages.accountId],
    references: [accounts.id],
  }),
  brand: one(brands, {
    fields: [packages.brandId],
    references: [brands.id],
  }),
  items: many(items),
}));

export const usersRelations = relations(users, ({ one }) => ({
  account: one(accounts, {
    fields: [users.accountId],
    references: [accounts.id],
  }),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  account: one(accounts, {
    fields: [items.accountId],
    references: [accounts.id],
  }),
  package: one(packages, {
    fields: [items.packageId],
    references: [packages.id],
  }),
  projectItems: many(projectItems),
  retails: many(retails),
  priceChanges: many(importPriceChanges),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  account: one(accounts, {
    fields: [customers.accountId],
    references: [accounts.id],
  }),
  projects: many(projects),
  retails: many(retails),
}));

export const retailsRelations = relations(retails, ({ one }) => ({
  account: one(accounts, {
    fields: [retails.accountId],
    references: [accounts.id],
  }),
  customer: one(customers, {
    fields: [retails.customerId],
    references: [customers.id],
  }),
  item: one(items, {
    fields: [retails.itemId],
    references: [items.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  account: one(accounts, {
    fields: [projects.accountId],
    references: [accounts.id],
  }),
  customer: one(customers, {
    fields: [projects.customerId],
    references: [customers.id],
  }),
  projectItems: many(projectItems),
}));

export const projectItemsRelations = relations(projectItems, ({ one }) => ({
  project: one(projects, {
    fields: [projectItems.projectId],
    references: [projects.id],
  }),
  item: one(items, {
    fields: [projectItems.itemId],
    references: [items.id],
  }),
}));

export const imports = pgTable("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  format: text("format").notNull(),
  fileName: text("file_name"),
  itemsCreated: decimal("items_created", { precision: 10, scale: 0 }).default("0").notNull(),
  itemsUpdated: decimal("items_updated", { precision: 10, scale: 0 }).default("0").notNull(),
  pricesChanged: decimal("prices_changed", { precision: 10, scale: 0 }).default("0").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const importPriceChanges = pgTable("import_price_changes", {
  id: uuid("id").primaryKey().defaultRandom(),
  importId: uuid("import_id")
    .notNull()
    .references(() => imports.id, { onDelete: "cascade" }),
  itemId: uuid("item_id")
    .notNull()
    .references(() => items.id, { onDelete: "cascade" }),
  oldPrice: decimal("old_price", { precision: 10, scale: 2 }),
  newPrice: decimal("new_price", { precision: 10, scale: 2 }).notNull(),
  isNew: boolean("is_new").default(false).notNull(),
  // CSV row number the change came from (header = row 1). Null for imports
  // recorded before this column existed.
  rowIndex: integer("row_index"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  importIdIdx: index("import_price_changes_import_id_idx").on(table.importId),
}));

export const importsRelations = relations(imports, ({ one, many }) => ({
  account: one(accounts, {
    fields: [imports.accountId],
    references: [accounts.id],
  }),
  priceChanges: many(importPriceChanges),
}));

export const importPriceChangesRelations = relations(importPriceChanges, ({ one }) => ({
  import: one(imports, {
    fields: [importPriceChanges.importId],
    references: [imports.id],
  }),
  item: one(items, {
    fields: [importPriceChanges.itemId],
    references: [items.id],
  }),
}));

// Types
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;
export type Package = typeof packages.$inferSelect;
export type NewPackage = typeof packages.$inferInsert;
export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;
export type Retail = typeof retails.$inferSelect;
export type NewRetail = typeof retails.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type ProjectItem = typeof projectItems.$inferSelect;
export type NewProjectItem = typeof projectItems.$inferInsert;
export type Import = typeof imports.$inferSelect;
export type NewImport = typeof imports.$inferInsert;
export type ImportPriceChange = typeof importPriceChanges.$inferSelect;
export type NewImportPriceChange = typeof importPriceChanges.$inferInsert;

// Re-export jobs schema for unified access
export { jobs, type JobRecord, type NewJobRecord } from "@/lib/jobs/schema";
