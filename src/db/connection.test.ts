import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import path from "path";

const postgresMock = vi.hoisted(() => vi.fn(() => ({ end: vi.fn() })));
vi.mock("postgres", () => ({ default: postgresMock }));

import { createPgClient, withUtcTimeZone, SESSION_TIME_ZONE } from "./connection";

describe("withUtcTimeZone", () => {
  it("adds TimeZone=UTC to the query string", () => {
    const u = new URL(withUtcTimeZone("postgresql://u:p@localhost:5432/platen"));
    expect(u.searchParams.get("TimeZone")).toBe("UTC");
    expect(u.pathname).toBe("/platen");
    expect(u.username).toBe("u");
  });
  it("keeps other params and replaces any existing timezone param", () => {
    const u = new URL(
      withUtcTimeZone("postgresql://u:p@h/db?sslmode=require&timezone=America%2FNew_York&TimeZone=EST")
    );
    expect(u.searchParams.get("sslmode")).toBe("require");
    expect(u.searchParams.getAll("TimeZone")).toEqual(["UTC"]);
    expect(u.searchParams.has("timezone")).toBe(false);
  });
});

describe("createPgClient", () => {
  it("forces TimeZone=UTC in the connection options and the URL, keeping caller options", () => {
    createPgClient("postgresql://u:p@h/db", { max: 1, connection: { application_name: "x" } });
    const [url, opts] = postgresMock.mock.calls.at(-1) as unknown as [string, any];
    expect(new URL(url).searchParams.get("TimeZone")).toBe(SESSION_TIME_ZONE);
    expect(opts.max).toBe(1);
    expect(opts.connection).toEqual({ application_name: "x", TimeZone: "UTC" });
  });
  it("a caller can't override it", () => {
    createPgClient("postgresql://u:p@h/db", { connection: { TimeZone: "America/New_York" } as any });
    const [, opts] = postgresMock.mock.calls.at(-1) as unknown as [string, any];
    expect(opts.connection.TimeZone).toBe("UTC");
  });
});

describe("every postgres client goes through createPgClient", () => {
  const root = path.resolve(__dirname, "../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|mjs|js)$/.test(name) && !/\.test\.ts$/.test(name)) files.push(p);
    }
  };
  for (const d of ["src", "scripts", "e2e"]) walk(path.join(root, d));
  files.push(path.join(root, "drizzle.config.ts"));

  it("no other file imports the postgres driver directly", () => {
    const offenders = files.filter((f) => {
      if (f.endsWith(path.join("src", "db", "connection.ts"))) return false;
      const src = readFileSync(f, "utf8");
      return /from\s+["'](postgres|pg)["']|require\(\s*["'](postgres|pg)["']\s*\)/.test(src);
    });
    expect(offenders.map((f) => path.relative(root, f))).toEqual([]);
  });

  it("drizzle-kit's config forces UTC too", () => {
    expect(readFileSync(path.join(root, "drizzle.config.ts"), "utf8")).toMatch(/withUtcTimeZone\(/);
  });
});

describe("withUtcTimeZone edge cases", () => {
  it("leaves an empty or unparseable URL alone", () => {
    expect(withUtcTimeZone("")).toBe("");
    expect(withUtcTimeZone("not a url")).toBe("not a url");
  });
});
