import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/db", () => {
  const mockJobs: any[] = [];
  let nextId = 1;

  return {
    db: {
      insert: vi.fn().mockImplementation(() => ({
        values: vi.fn().mockImplementation((values: any) => ({
          returning: vi.fn().mockImplementation(async () => {
            const job = {
              id: `job-${nextId++}`,
              type: values.type,
              accountId: values.accountId ?? null,
              userId: values.userId ?? null,
              payload: values.payload,
              status: "pending",
              priority: values.priority ?? 0,
              attempts: 0,
              maxAttempts: values.maxAttempts ?? 3,
              lastError: null,
              resultKey: null,
              createdAt: new Date(),
              updatedAt: new Date(),
              scheduledAt: values.scheduledAt ?? new Date(),
              startedAt: null,
              completedAt: null,
            };
            mockJobs.push(job);
            return [job];
          }),
        })),
      })),
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockImplementation((updates: any) => ({
          where: vi.fn().mockImplementation(() => ({
            returning: vi.fn().mockImplementation(async () => {
              const job = mockJobs[0];
              if (job) {
                Object.assign(job, updates);
                return [job];
              }
              return [];
            }),
          })),
        })),
      })),
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation(() => ({
          where: vi.fn().mockImplementation(() => ({
            limit: vi.fn().mockImplementation(async () => {
              return mockJobs.length > 0 ? [mockJobs[0]] : [];
            }),
          })),
        })),
      })),
      delete: vi.fn().mockImplementation(() => ({
        where: vi.fn().mockImplementation(async () => {
          return { rowCount: 0 };
        }),
      })),
    },
    _getMockJobs: () => mockJobs,
    _clearMockJobs: () => {
      mockJobs.length = 0;
      nextId = 1;
    },
  };
});

import { enqueue, getJob, getJobStatus } from "./queue";
import type { JobPayload } from "./types";

interface TestPayload extends JobPayload {
  testField: string;
}

describe("Job Queue", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const dbMock = await import("@/db");
    (dbMock as any)._clearMockJobs?.();
  });

  describe("enqueue", () => {
    it("should create a job with default options", async () => {
      const payload: TestPayload = { testField: "test-value" };
      const job = await enqueue("test.job", payload);

      expect(job).toBeDefined();
      expect(job.type).toBe("test.job");
      expect(job.payload).toEqual(payload);
      expect(job.status).toBe("pending");
      expect(job.priority).toBe(0);
      expect(job.maxAttempts).toBe(3);
      expect(job.attempts).toBe(0);
    });

    it("should create a job with custom priority", async () => {
      const job = await enqueue("high.priority", { data: 1 }, { priority: 10 });

      expect(job.priority).toBe(10);
    });

    it("should create a job with custom max attempts", async () => {
      const job = await enqueue("retryable", { data: 1 }, { maxAttempts: 5 });

      expect(job.maxAttempts).toBe(5);
    });

    it("should create a job with scheduled time", async () => {
      const futureDate = new Date(Date.now() + 3600000);
      const job = await enqueue("scheduled", { data: 1 }, { scheduledAt: futureDate });

      expect(job.scheduledAt).toEqual(futureDate);
    });

    it("should store the owning tenant and requesting user", async () => {
      const job = await enqueue(
        "pdf.render",
        { data: 1 },
        { accountId: "acc-456", userId: "user-789" }
      );

      expect(job.accountId).toBe("acc-456");
      expect(job.userId).toBe("user-789");
    });

    it("should default tenant and user to null", async () => {
      const job = await enqueue("test.job", { data: 1 });

      expect(job.accountId).toBeNull();
      expect(job.userId).toBeNull();
    });

    it("should return a job with an id", async () => {
      const job = await enqueue("test.job", { data: 1 });

      expect(job.id).toBeDefined();
      expect(typeof job.id).toBe("string");
      expect(job.id.length).toBeGreaterThan(0);
    });
  });

  describe("job types", () => {
    it("should preserve complex payload structures", async () => {
      const complexPayload = {
        projectId: "proj-123",
        accountId: "acc-456",
        options: {
          nested: {
            value: true,
          },
          array: [1, 2, 3],
        },
      };

      const job = await enqueue("complex.job", complexPayload);

      expect(job.payload).toEqual(complexPayload);
    });
  });

  describe("job status tracking", () => {
    it("should start with pending status", async () => {
      const job = await enqueue("test.job", { data: 1 });

      expect(job.status).toBe("pending");
      expect(job.startedAt).toBeNull();
      expect(job.completedAt).toBeNull();
    });

    it("should have timestamps", async () => {
      const job = await enqueue("test.job", { data: 1 });

      expect(job.createdAt).toBeInstanceOf(Date);
      expect(job.updatedAt).toBeInstanceOf(Date);
      expect(job.scheduledAt).toBeInstanceOf(Date);
    });
  });
});

describe("Job Queue - Integration behavior", () => {
  it("should support the pdf.render job type", async () => {
    const pdfPayload = {
      projectId: "proj-123",
      accountId: "acc-456",
      templateId: "shelf-4x6",
      themeId: "classic",
      colorPresetId: "default",
    };

    const job = await enqueue("pdf.render", pdfPayload);

    expect(job.type).toBe("pdf.render");
    expect(job.payload.projectId).toBe("proj-123");
  });
});
