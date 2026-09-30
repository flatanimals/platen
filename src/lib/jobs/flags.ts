/**
 * Single flag gating the async PDF path: the enqueue endpoint, the job status
 * endpoint, and the storage file-serving route. Read at request time.
 */
export function isAsyncPdfEnabled(): boolean {
  return process.env.ASYNC_PDF_ENABLED === "true";
}

export const ASYNC_PDF_DISABLED_ERROR = "Async PDF generation is not enabled";
