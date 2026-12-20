import { z } from "zod";
import { PlatenServiceError } from "./errors";

const accountIdSchema = z.string().uuid();

/**
 * Every DB-backed Platen operation requires a tenant accountId.
 * Throws a structured error agents can self-correct from.
 */
export function requireAccountId(accountId: unknown): string {
  if (accountId === undefined || accountId === null || accountId === "") {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "accountId",
      message: "accountId is required",
      hint: "Pass the tenant UUID from your Platen account (accounts.id).",
    });
  }
  const parsed = accountIdSchema.safeParse(accountId);
  if (!parsed.success) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "accountId",
      message: "accountId must be a UUID",
      hint: "Use a valid UUID string, e.g. from the accounts table or signup response.",
    });
  }
  return parsed.data;
}
