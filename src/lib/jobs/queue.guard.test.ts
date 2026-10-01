/**
 * complete()/fail() are conditional updates: they only touch a job that is
 * still `running` under the caller's claim (same startedAt). Runs without a
 * database by capturing the WHERE clause; queue.db.test.ts runs the full
 * release-then-late-complete scenario against Postgres.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const state = vi.hoisted(() => ({
  wheres: [] as unknown[],
  updateRows: [] as unknown[],
  selectRows: [] as unknown[],
}));

vi.mock("@/db", () => ({
  db: {
    update: () => ({
      set: () => ({
        where: (w: unknown) => {
          state.wheres.push(w);
          return { returning: async () => state.updateRows };
        },
      }),
    }),
    select: () => ({
      from: () => ({
        where: (w: unknown) => {
          state.wheres.push(w);
          return { limit: async () => state.selectRows };
        },
      }),
    }),
  },
}));

import { complete, fail } from "./queue";

const dialect = new PgDialect();
const render = (w: unknown) => dialect.sqlToQuery(w as any);

const startedAt = new Date("2026-09-30T12:00:00.000Z");
const claimed = { id: "job-1", startedAt };
const row = {
  id: "job-1", type: "pdf.render", accountId: null, userId: null, payload: {}, status: "running",
  priority: 0, attempts: 1, maxAttempts: 3, lastError: null, resultKey: null,
  createdAt: startedAt, updatedAt: startedAt, scheduledAt: startedAt, startedAt, completedAt: null,
};

beforeEach(() => {
  state.wheres = [];
  state.updateRows = [];
  state.selectRows = [];
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("complete() guard", () => {
  it("only updates a running job with the caller's claim (startedAt)", async () => {
    state.updateRows = [{ ...row, status: "completed" }];
    const out = await complete(claimed, { success: true });
    expect(out?.status).toBe("completed");

    const { sql, params } = render(state.wheres[0]);
    expect(sql).toMatch(/"jobs"\."id" = \$\d/);
    expect(sql).toMatch(/"jobs"\."status" = \$\d/);
    expect(sql).toMatch(/"jobs"\."started_at" = \$\d/);
    expect(params).toEqual(expect.arrayContaining(["job-1", "running"]));
  });

  it("is a logged no-op (null) when the job was released back to pending at shutdown", async () => {
    state.updateRows = []; // guard matched nothing
    const out = await complete(claimed, { success: true, data: "late" });
    expect(out).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("complete(job-1) ignored"));
  });

  it("a bare id still guards on status = 'running'", async () => {
    state.updateRows = [];
    await complete("job-1", { success: true });
    const { sql } = render(state.wheres[0]);
    expect(sql).toMatch(/"jobs"\."status" = \$\d/);
    expect(sql).not.toMatch(/started_at/);
  });
});

describe("fail() guard", () => {
  it("reads and writes under the same guard", async () => {
    state.selectRows = [row];
    state.updateRows = [{ ...row, status: "pending", lastError: "boom" }];
    const out = await fail(claimed, "boom");
    expect(out?.status).toBe("pending");
    expect(state.wheres).toHaveLength(2);
    for (const w of state.wheres) {
      const { sql } = render(w);
      expect(sql).toMatch(/"jobs"\."status" = \$\d/);
      expect(sql).toMatch(/"jobs"\."started_at" = \$\d/);
    }
  });

  it("is a logged no-op when the job is no longer running under this claim", async () => {
    state.selectRows = [];
    expect(await fail(claimed, "late failure")).toBeNull();
    expect(state.wheres).toHaveLength(1); // never reached the update
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("fail(job-1) ignored"));
  });

  it("is a no-op if the job is released between the read and the write", async () => {
    state.selectRows = [row];
    state.updateRows = [];
    expect(await fail(claimed, "raced")).toBeNull();
  });
});
