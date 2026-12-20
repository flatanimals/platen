/**
 * Structured errors for the Platen service layer / MCP tools.
 * Agents get actionable self-correction hints instead of stack traces.
 */

export type PlatenErrorCode =
  | "INVALID_ARGUMENT"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "TENANT_MISMATCH"
  | "IMPORT_BLOCKED"
  | "EMPTY_PROJECT"
  | "IO_ERROR"
  | "INTERNAL";

export interface PlatenErrorBody {
  code: PlatenErrorCode;
  message: string;
  field?: string;
  hint?: string;
  details?: unknown;
}

export class PlatenServiceError extends Error {
  readonly code: PlatenErrorCode;
  readonly field?: string;
  readonly hint?: string;
  readonly details?: unknown;

  constructor(body: PlatenErrorBody) {
    super(body.message);
    this.name = "PlatenServiceError";
    this.code = body.code;
    this.field = body.field;
    this.hint = body.hint;
    this.details = body.details;
  }

  toJSON(): PlatenErrorBody {
    const out: PlatenErrorBody = {
      code: this.code,
      message: this.message,
    };
    if (this.field !== undefined) out.field = this.field;
    if (this.hint !== undefined) out.hint = this.hint;
    if (this.details !== undefined) out.details = this.details;
    return out;
  }
}

export function isPlatenServiceError(err: unknown): err is PlatenServiceError {
  return err instanceof PlatenServiceError;
}

/** Normalize any thrown value into a structured Platen error body. */
export function toPlatenErrorBody(err: unknown): PlatenErrorBody {
  if (isPlatenServiceError(err)) return err.toJSON();
  if (err instanceof Error) {
    return {
      code: "INTERNAL",
      message: err.message || "Internal error",
      hint: "Retry with valid inputs; if it persists, check server logs.",
    };
  }
  return {
    code: "INTERNAL",
    message: "Unknown error",
    hint: "Retry with valid inputs; if it persists, check server logs.",
  };
}
