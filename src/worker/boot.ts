import {
  getHandler,
  JOB_TYPES,
  registerAllHandlers,
  startWorker,
  type StopWorker,
} from "@/lib/jobs";

export interface BootOptions {
  concurrency: number;
  pollIntervalMs: number;
  onError?: (error: Error, job?: { id: string; type: string }) => void;
}

/** Job types the worker must be able to run, or it refuses to start. */
export const REQUIRED_JOB_TYPES: readonly string[] = [JOB_TYPES.PDF_RENDER];

/**
 * Register every handler, assert the required ones are present, then start
 * polling. Registration must happen first: an unregistered type makes every
 * claimed job fail with "No handler registered for job type".
 */
export async function bootWorker(options: BootOptions): Promise<StopWorker> {
  registerAllHandlers();

  const missing = REQUIRED_JOB_TYPES.filter((type) => !getHandler(type));
  if (missing.length > 0) {
    throw new Error(`worker: no handler registered for ${missing.join(", ")}`);
  }

  return startWorker(options);
}
