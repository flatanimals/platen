/**
 * POST /api/projects/[id]/pdf-async: behind ASYNC_PDF_ENABLED, tenant-scoped
 * project lookup, and the job payload carries the caller's account.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.fn();
const findFirst = vi.fn();
const enqueue = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));
vi.mock("@/db", () => ({ db: { query: { projects: { findFirst: (...a: unknown[]) => findFirst(...a) } } } }));
vi.mock("drizzle-orm", async (orig) => ({
  ...(await orig<typeof import("drizzle-orm")>()),
  eq: (_c: unknown, v: unknown) => ({ eq: v }),
  and: (...parts: unknown[]) => ({ and: parts }),
}));
vi.mock("@/lib/jobs", async (orig) => ({
  ...(await orig<typeof import("@/lib/jobs")>()),
  enqueue: (...a: unknown[]) => enqueue(...a),
}));

import { POST } from "./route";
import { JOB_TYPES } from "@/lib/jobs";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const call = (qs = "") =>
  POST(new NextRequest(`http://localhost/api/projects/${PROJECT}/pdf-async${qs}`, { method: "POST" }), {
    params: { id: PROJECT },
  });

const prev = process.env.ASYNC_PDF_ENABLED;
beforeEach(() => {
  vi.clearAllMocks();
  process.env.ASYNC_PDF_ENABLED = "true";
  authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
  findFirst.mockResolvedValue({ id: PROJECT });
  enqueue.mockResolvedValue({ id: "job-1", status: "queued" });
});
afterEach(() => {
  if (prev === undefined) delete process.env.ASYNC_PDF_ENABLED;
  else process.env.ASYNC_PDF_ENABLED = prev;
});

describe("POST /api/projects/[id]/pdf-async", () => {
  it("400 when the flag is off, before auth or DB", async () => {
    process.env.ASYNC_PDF_ENABLED = "false";
    const res = await call();
    expect(res.status).toBe(400);
    expect(authMock).not.toHaveBeenCalled();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("401 without a session", async () => {
    authMock.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("404 (no job) for a project outside the caller's account", async () => {
    findFirst.mockResolvedValue(undefined);
    const res = await call();
    expect(res.status).toBe(404);
    expect(findFirst.mock.calls[0][0].where).toEqual({ and: [{ eq: PROJECT }, { eq: "acc-1" }] });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("enqueues a pdf.render job for the caller's account with defaults", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobId: "job-1", status: "queued", statusUrl: "/api/jobs/job-1" });
    const [type, payload, meta] = enqueue.mock.calls[0];
    expect(type).toBe(JOB_TYPES.PDF_RENDER);
    expect(payload).toEqual({
      projectId: PROJECT,
      accountId: "acc-1",
      templateId: "shelf-300",
      themeId: "standard-split",
      colorPresetId: "default",
    });
    expect(meta).toEqual({ accountId: "acc-1", userId: "u1" });
  });

  it.each([
    "template=nope",
    "template=__proto__",
    "theme=constructor",
    "theme=nope",
    "colorPreset=nope",
    `colorPreset=${encodeURIComponent('a"; filename=evil.html; x="')}`,
  ])("400 for %s, nothing queued", async (q) => {
    const res = await call(`?${q}`);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/^Invalid (template|theme|color preset): /);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("queues validated non-default params as given", async () => {
    await call("?template=shelf-300&theme=standard-split&colorPreset=sale-red");
    expect(enqueue.mock.calls[0][1]).toMatchObject({ templateId: "shelf-300", themeId: "standard-split", colorPresetId: "sale-red" });
  });

  it("500 when enqueue fails", async () => {
    enqueue.mockRejectedValue(new Error("db down"));
    expect((await call()).status).toBe(500);
  });
});
