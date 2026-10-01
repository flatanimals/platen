import { describe, it, expect, vi, beforeEach } from "vitest";

const { claim, complete, fail, release } = vi.hoisted(() => ({
  claim: vi.fn(),
  complete: vi.fn(),
  fail: vi.fn(),
  release: vi.fn(),
}));

vi.mock("./queue", () => ({ claim, complete, fail, release }));

import { startWorker, registerHandler } from "./worker";
import type { JobResult } from "./types";

function job(id: string, type = "test.stop") {
  return { id, type, payload: {}, status: "running", attempts: 1, maxAttempts: 3 } as any;
}

describe("startWorker stop()", () => {
  beforeEach(() => {
    claim.mockReset();
    complete.mockReset().mockResolvedValue(null);
    fail.mockReset().mockResolvedValue(null);
    release.mockReset().mockImplementation(async (id: string) => ({ id }));
  });

  it("waits for the in-flight job to finish, then stops without releasing", async () => {
    let finish!: () => void;
    registerHandler("test.stop", () => new Promise<JobResult>((r) => (finish = () => r({ success: true }))));
    claim.mockResolvedValueOnce(job("j1")).mockResolvedValue(null);

    const stop = await startWorker({ pollIntervalMs: 10 });
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));

    const stopping = stop({ timeoutMs: 2000 });
    setTimeout(() => finish(), 50);
    const result = await stopping;

    expect(result).toEqual({ drained: true, released: [] });
    expect(complete).toHaveBeenCalledWith("j1", { success: true });
    expect(release).not.toHaveBeenCalled();
  });

  it("releases a job that is still running after the timeout", async () => {
    registerHandler("test.hang", () => new Promise<JobResult>(() => undefined));
    claim.mockResolvedValueOnce(job("j2", "test.hang")).mockResolvedValue(null);

    const stop = await startWorker({ pollIntervalMs: 10 });
    await vi.waitFor(() => expect(claim).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));

    const result = await stop({ timeoutMs: 100 });

    expect(result).toEqual({ drained: false, released: ["j2"] });
    expect(release).toHaveBeenCalledWith("j2");
    expect(complete).not.toHaveBeenCalled();
  });

  it("stops claiming new jobs after stop()", async () => {
    claim.mockResolvedValue(null);
    const stop = await startWorker({ pollIntervalMs: 10 });
    await vi.waitFor(() => expect(claim).toHaveBeenCalled());

    await stop({ timeoutMs: 100 });
    const calls = claim.mock.calls.length;
    await new Promise((r) => setTimeout(r, 50));

    expect(claim.mock.calls.length).toBe(calls);
  });
});
