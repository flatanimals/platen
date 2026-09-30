import { describe, it, expect } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import fs from "fs";
import path from "path";
import {
  projectItemsOrderBy,
  compareProjectItems,
  sortProjectItems,
} from "./item-order";

const t0 = new Date("2026-09-29T12:00:00.000Z");
const t1 = new Date("2026-09-29T12:00:01.000Z");

describe("project item order (issue #46)", () => {
  it("orders by createdAt first", () => {
    const rows = [
      { id: "a", createdAt: t1, quantity: "1" },
      { id: "z", createdAt: t0, quantity: "1" },
    ];
    expect(sortProjectItems(rows).map((r) => r.id)).toEqual(["z", "a"]);
  });

  it("breaks equal createdAt (multi-add) ties by id", () => {
    const rows = [
      { id: "c3", createdAt: t0 },
      { id: "a1", createdAt: t0 },
      { id: "b2", createdAt: t0 },
    ];
    expect(sortProjectItems(rows).map((r) => r.id)).toEqual(["a1", "b2", "c3"]);
    // Any input permutation yields the same order.
    expect(sortProjectItems([...rows].reverse()).map((r) => r.id)).toEqual(["a1", "b2", "c3"]);
  });

  it("does not re-sort when a quantity changes", () => {
    const rows = [
      { id: "a1", createdAt: t0, quantity: "2" },
      { id: "b2", createdAt: t0, quantity: "2" },
      { id: "c3", createdAt: t1, quantity: "2" },
    ];
    const before = sortProjectItems(rows).map((r) => r.id);
    const edited = rows.map((r) => (r.id === "a1" ? { ...r, quantity: "99" } : r));
    // Simulate a DB returning the updated row in a different heap position.
    const reshuffled = [edited[2], edited[0], edited[1]];
    expect(sortProjectItems(reshuffled).map((r) => r.id)).toEqual(before);
  });

  it("accepts ISO strings as well as Dates", () => {
    expect(
      compareProjectItems({ id: "a", createdAt: t0.toISOString() }, { id: "b", createdAt: t0 })
    ).toBeLessThan(0);
  });

  it("SQL orderBy is created_at asc, then id asc (quantity not involved)", () => {
    const q = new PgDialect().sqlToQuery(sql.join(projectItemsOrderBy, sql`, `));
    expect(q.sql).toBe('"project_items"."created_at" asc, "project_items"."id" asc');
  });
});

describe("every project-item read uses the shared order", () => {
  // Project page, preview, sync PDF route and async PDF job must agree.
  const sites = [
    "src/app/dashboard/projects/[id]/page.tsx",
    "src/app/dashboard/projects/[id]/preview/page.tsx",
    "src/app/api/projects/[id]/pdf/route.ts",
    "src/lib/jobs/handlers/pdf-render.ts",
  ];
  it.each(sites)("%s orders project items with projectItemsOrderBy", (file) => {
    const src = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
    expect(src).toMatch(/projectItems:\s*\{\s*orderBy:\s*projectItemsOrderBy,/);
    expect(src).not.toMatch(/asc\(projectItems\./);
  });
});
