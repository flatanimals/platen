import { describe, it, expect } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import fs from "fs";
import path from "path";
import {
  projectItemsOrderBy,
  compareProjectItems,
  sortProjectItems,
  orderByImportRow,
} from "./item-order";

const t0 = new Date("2026-09-29T12:00:00.000Z");

describe("project item order", () => {
  it("orders by position, not by id or createdAt", () => {
    const rows = [
      { id: "a", position: 3, createdAt: t0 },
      { id: "z", position: 1, createdAt: t0 },
      { id: "m", position: 2, createdAt: t0 },
    ];
    expect(sortProjectItems(rows).map((r) => r.id)).toEqual(["z", "m", "a"]);
    expect(sortProjectItems([...rows].reverse()).map((r) => r.id)).toEqual(["z", "m", "a"]);
  });

  it("id is only the final tie-break", () => {
    expect(compareProjectItems({ id: "b", position: 1 }, { id: "a", position: 1 })).toBeGreaterThan(0);
    expect(compareProjectItems({ id: "b", position: 1 }, { id: "a", position: 2 })).toBeLessThan(0);
  });

  it("accepts bigint-as-string positions", () => {
    expect(compareProjectItems({ id: "a", position: "10" }, { id: "b", position: "9" })).toBeGreaterThan(0);
  });

  it("does not re-sort when a quantity changes", () => {
    const rows = [
      { id: "a1", position: 1, quantity: "2" },
      { id: "b2", position: 2, quantity: "2" },
      { id: "c3", position: 3, quantity: "2" },
    ];
    const before = sortProjectItems(rows).map((r) => r.id);
    const edited = rows.map((r) => (r.id === "a1" ? { ...r, quantity: "99" } : r));
    const reshuffled = [edited[2], edited[0], edited[1]];
    expect(sortProjectItems(reshuffled).map((r) => r.id)).toEqual(before);
  });

  it("SQL orderBy is position asc, then id asc (no created_at, no quantity)", () => {
    const q = new PgDialect().sqlToQuery(sql.join(projectItemsOrderBy, sql`, `));
    expect(q.sql).toBe('"project_items"."position" asc, "project_items"."id" asc');
  });
});

describe("orderByImportRow (CSV row order for projects made from an import)", () => {
  it("sorts by row index whatever order the records come back in", () => {
    const recs = [
      { id: "r-c", itemId: "dogfish", rowIndex: 4, createdAt: t0 },
      { id: "r-a", itemId: "sierra", rowIndex: 2, createdAt: t0 },
      { id: "r-b", itemId: "bells", rowIndex: 3, createdAt: t0 },
    ];
    expect(orderByImportRow(recs)).toEqual(["sierra", "bells", "dogfish"]);
  });

  it("puts legacy records without a row index last, by createdAt then id", () => {
    const later = new Date(t0.getTime() + 1000);
    const recs = [
      { id: "z", itemId: "old2", rowIndex: null, createdAt: t0 },
      { id: "a", itemId: "old1", rowIndex: null, createdAt: t0 },
      { id: "q", itemId: "old3", rowIndex: null, createdAt: later },
      { id: "m", itemId: "new", rowIndex: 7, createdAt: later },
    ];
    expect(orderByImportRow(recs)).toEqual(["new", "old1", "old2", "old3"]);
  });

  it("keeps an item's first row only", () => {
    const recs = [
      { id: "1", itemId: "x", rowIndex: 5, createdAt: t0 },
      { id: "2", itemId: "x", rowIndex: 2, createdAt: t0 },
      { id: "3", itemId: "y", rowIndex: 3, createdAt: t0 },
    ];
    expect(orderByImportRow(recs)).toEqual(["x", "y"]);
  });
});

describe("every tag render path uses the one loader", () => {
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf-8");
  const renderSites = [
    "src/app/dashboard/projects/[id]/preview/page.tsx",
    "src/app/api/projects/[id]/pdf/route.ts",
    "src/lib/jobs/handlers/pdf-render.ts",
  ];
  it.each(renderSites)("%s loads tags with loadProjectTags and has no query of its own", (file) => {
    const src = read(file);
    expect(src).toMatch(/loadProjectTags\(/);
    expect(src).not.toMatch(/db\.query\.projects/);
    expect(src).not.toMatch(/mapProjectItemsToTags\(/);
  });
  it("the loader and the project page order with projectItemsOrderBy", () => {
    for (const f of ["src/lib/projects/project-tags.ts", "src/app/dashboard/projects/[id]/page.tsx"]) {
      expect(read(f)).toMatch(/projectItems:\s*\{\s*orderBy:\s*projectItemsOrderBy,/);
    }
  });
});
