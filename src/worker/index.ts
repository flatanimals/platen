/**
 * Background worker entrypoint: claims rows from the `jobs` table and runs
 * the registered handlers (today: `pdf.render`).
 *
 * Production (Docker image):  node dist/worker.js      (npm run worker)
 * Local dev:                  npm run worker:dev       (tsx, reads .env.local)
 *
 * Shutdown: on SIGTERM/SIGINT it stops claiming, waits up to
 * WORKER_SHUTDOWN_TIMEOUT_MS (default 25000) for the running job, hands any
 * unfinished job back to the queue, closes Chromium and exits 0.
 */
import type { StopWorker } from "@/lib/jobs";
import { bootWorker, REQUIRED_JOB_TYPES } from "./boot";
import { closeBrowser } from "@/lib/pdf";

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function log(msg: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), proc: "worker", msg, ...extra }));
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error("worker: DATABASE_URL is not set");
    process.exit(1);
  }

  const concurrency = intEnv("WORKER_CONCURRENCY", 1);
  const pollIntervalMs = intEnv("WORKER_POLL_INTERVAL_MS", 1000);
  const shutdownTimeoutMs = intEnv("WORKER_SHUTDOWN_TIMEOUT_MS", 25_000);

  // Registers handlers (pdf.render), asserts them, then starts polling.
  const stop: StopWorker = await bootWorker({
    concurrency,
    pollIntervalMs,
    onError: (error, job) =>
      log("job error", { jobId: job?.id, type: job?.type, error: error.message }),
  });

  log("started", {
    pid: process.pid,
    concurrency,
    pollIntervalMs,
    handlers: REQUIRED_JOB_TYPES,
    storageDriver: process.env.STORAGE_DRIVER || "local",
  });

  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log("stopping", { signal, timeoutMs: shutdownTimeoutMs });
    try {
      const result = await stop({ timeoutMs: shutdownTimeoutMs });
      log("stopped", { ...result });
    } catch (error) {
      log("stop failed", { error: error instanceof Error ? error.message : String(error) });
    }
    await closeBrowser().catch(() => undefined);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error) => {
  console.error("worker: fatal", error);
  process.exit(1);
});
