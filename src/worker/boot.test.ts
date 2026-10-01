import { describe, it, expect, vi, beforeEach } from "vitest";

// Real worker + handler registry; only the DB-facing queue and the PDF
// pipeline are faked, so this checks the actual registration path.
const { claim } = vi.hoisted(() => ({ claim: vi.fn() }));
vi.mock("@/lib/jobs/queue", () => ({
  claim,
  complete: vi.fn(),
  fail: vi.fn(),
  release: vi.fn(),
  enqueue: vi.fn(),
  getJob: vi.fn(),
  getJobStatus: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/pdf", () => ({ generatePDF: vi.fn(), closeBrowser: vi.fn() }));

import { getHandler, JOB_TYPES } from "@/lib/jobs";
import { bootWorker, REQUIRED_JOB_TYPES } from "./boot";

describe("bootWorker", () => {
  beforeEach(() => claim.mockReset().mockResolvedValue(null));

  it("registers the pdf.render handler before polling starts", async () => {
    let registeredAtFirstClaim: boolean | undefined;
    claim.mockImplementation(async () => {
      registeredAtFirstClaim ??= !!getHandler(JOB_TYPES.PDF_RENDER);
      return null;
    });

    const stop = await bootWorker({ concurrency: 1, pollIntervalMs: 10 });
    await vi.waitFor(() => expect(claim).toHaveBeenCalled());
    await stop({ timeoutMs: 100 });

    expect(REQUIRED_JOB_TYPES).toContain("pdf.render");
    expect(getHandler("pdf.render")).toBeTypeOf("function");
    expect(registeredAtFirstClaim).toBe(true);
  });
});
