/**
 * Shared types for multi-tenant demo seeds
 */

import { DrizzleClient } from "./index";

export interface SeedContext {
  db: DrizzleClient;
}

export interface TenantSeedResult {
  tenantName: string;
  email: string;
  password: string;
  accountId: string;
  stats: {
    brands: number;
    packages: number;
    items: number;
    customers: number;
    retails: number;
    projects: number;
    projectItems: number;
  };
}

export interface TenantSeed {
  name: string;
  description: string;
  seed: (ctx: SeedContext) => Promise<TenantSeedResult>;
}
