/**
 * PRD §7.5 tenant isolation for the async PDF routes: tenant A must not be
 * able to read tenant B's job (GET /api/jobs/[id]) or file
 * (GET /api/storage/[...path]), and both routes sit behind ASYNC_PDF_ENABLED.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";

const ACCOUNT_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ACCOUNT_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
// Job ids are uuids (the route 404s anything else before looking it up).
const JOB_A = "0000000a-0000-4000-8000-00000000000a";
const JOB_B = "0000000b-0000-4000-8000-00000000000b";
const JOB_ORPHAN = "0000000c-0000-4000-8000-00000000000c";

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));

const jobsById = new Map<string, any>();
vi.mock("@/lib/jobs", async () => {
  const flags = await vi.importActual<typeof import("@/lib/jobs/flags")>(
    "@/lib/jobs/flags"
  );
  return {
    ...flags,
    getJob: vi.fn(async (id: string) => jobsById.get(id) ?? null),
  };
});

import { GET as getJobRoute } from "./jobs/[id]/route";
import { GET as getStorageRoute } from "./storage/[...path]/route";
import { resetStorage, getStorage, tenantStorageKey } from "@/lib/storage";

function signInAs(accountId: string) {
  authMock.mockResolvedValue({
    user: { id: `user-${accountId}`, accountId },
  });
}

function makeJob(id: string, accountId: string, storageKey: string) {
  return {
    id,
    type: "pdf.render",
    accountId,
    userId: `user-${accountId}`,
    payload: {},
    status: "completed",
    priority: 0,
    attempts: 1,
    maxAttempts: 3,
    lastError: null,
    resultKey: JSON.stringify({ storageKey, filename: "tags.pdf", size: 3 }),
    createdAt: new Date(),
    updatedAt: new Date(),
    scheduledAt: new Date(),
    startedAt: new Date(),
    completedAt: new Date(),
  };
}

const keyA = tenantStorageKey(ACCOUNT_A, "pdfs", "proj-a", "job-a", "tags.pdf");
const keyB = tenantStorageKey(ACCOUNT_B, "pdfs", "proj-b", "job-b", "tags.pdf");

function jobReq(id: string) {
  return getJobRoute(new NextRequest(`http://localhost/api/jobs/${id}`), {
    params: { id },
  });
}

function fileReq(key: string) {
  return getStorageRoute(new NextRequest(`http://localhost/api/storage/${key}`), {
    params: { path: key.split("/") },
  });
}

let tmpDir: string;
const originalEnv = { ...process.env };

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "platen-tenant-"));
  process.env.STORAGE_DRIVER = "local";
  process.env.STORAGE_LOCAL_PATH = tmpDir;
  resetStorage();
  await getStorage().put(keyA, Buffer.from("A!!"));
  await getStorage().put(keyB, Buffer.from("B!!"));
  jobsById.set(JOB_A, makeJob(JOB_A, ACCOUNT_A, keyA));
  jobsById.set(JOB_B, makeJob(JOB_B, ACCOUNT_B, keyB));
});

afterAll(async () => {
  process.env = originalEnv;
  resetStorage();
  await fs.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  process.env.ASYNC_PDF_ENABLED = "true";
  signInAs(ACCOUNT_A);
});

describe("GET /api/jobs/[id] tenant isolation", () => {
  it("returns the caller's own job with a download URL", async () => {
    const res = await jobReq(JOB_A);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ jobId: JOB_A, status: "completed" });
    expect(body.downloadUrl).toContain(keyA);
  });

  it("returns 404 for another tenant's job and leaks nothing", async () => {
    const res = await jobReq(JOB_B);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain(ACCOUNT_B);
    expect(body.downloadUrl).toBeUndefined();
  });

  it("returns 404 for a job with no owning tenant", async () => {
    jobsById.set(JOB_ORPHAN, { ...makeJob(JOB_ORPHAN, ACCOUNT_A, keyA), accountId: null });
    expect((await jobReq(JOB_ORPHAN)).status).toBe(404);
  });

  it("returns 401 when signed out", async () => {
    authMock.mockResolvedValue(null);
    expect((await jobReq(JOB_A)).status).toBe(401);
  });

  it("is disabled unless ASYNC_PDF_ENABLED=true", async () => {
    delete process.env.ASYNC_PDF_ENABLED;
    const res = await jobReq(JOB_A);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/storage/[...path] tenant isolation", () => {
  it("serves the caller's own file", async () => {
    const res = await fileReq(keyA);
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("A!!");
  });

  it("returns 404 for another tenant's file", async () => {
    const res = await fileReq(keyB);
    expect(res.status).toBe(404);
    signInAs(ACCOUNT_B);
    expect((await fileReq(keyA)).status).toBe(404);
    expect((await fileReq(keyB)).status).toBe(200);
  });

  it("rejects keys outside any tenant prefix and traversal attempts", async () => {
    expect((await fileReq(`pdfs/${ACCOUNT_B}/proj-b/job-b/tags.pdf`)).status).toBe(404);
    expect(
      (await fileReq(`tenants/${ACCOUNT_A}/../${ACCOUNT_B}/pdfs/proj-b/job-b/tags.pdf`)).status
    ).toBe(404);
  });

  it("returns 401 when signed out", async () => {
    authMock.mockResolvedValue(null);
    expect((await fileReq(keyA)).status).toBe(401);
  });

  it("is disabled unless ASYNC_PDF_ENABLED=true", async () => {
    delete process.env.ASYNC_PDF_ENABLED;
    expect((await fileReq(keyA)).status).toBe(400);
  });
});
