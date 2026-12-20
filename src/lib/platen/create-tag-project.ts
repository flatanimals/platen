import { z } from "zod";
import { requireAccountId } from "./account";
import { PlatenServiceError } from "./errors";
import type { PlatenStore } from "./store";
import type { CreateTagProjectInput, CreateTagProjectResult } from "./types";

const itemLineSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().int().min(1).max(9999).optional().default(1),
});

const inputSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  items: z.array(itemLineSchema).min(1),
});

export async function createTagProject(
  input: CreateTagProjectInput,
  store: PlatenStore
): Promise<CreateTagProjectResult> {
  const accountId = requireAccountId(input.accountId);

  const parsed = inputSchema.safeParse({
    name: input.name,
    description: input.description,
    items: input.items,
  });
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const firstField = Object.keys(fieldErrors)[0];
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: firstField,
      message: "Invalid create_tag_project input",
      hint: "Provide name (non-empty) and items: [{ itemId (uuid), quantity? }].",
      details: fieldErrors,
    });
  }

  await store.ensureAccount(accountId);

  const requestedIds = parsed.data.items.map((i) => i.itemId);
  const uniqueIds = Array.from(new Set(requestedIds));
  const found = await store.findItemsByIds(accountId, uniqueIds);
  const foundIds = new Set(found.map((i) => i.id));
  const missing = uniqueIds.filter((id) => !foundIds.has(id));

  if (missing.length > 0) {
    throw new PlatenServiceError({
      code: "TENANT_MISMATCH",
      field: "items",
      message: `Item(s) not found in account ${accountId}: ${missing.join(", ")}`,
      hint: "Use search_catalog with this accountId to resolve item ids. Cross-tenant or unknown ids are rejected.",
      details: { missingItemIds: missing },
    });
  }

  // Preserve first-seen order; quantity from the first occurrence of each itemId.
  const quantityById = new Map<string, number>();
  for (const line of parsed.data.items) {
    if (!quantityById.has(line.itemId)) {
      quantityById.set(line.itemId, line.quantity);
    }
  }
  const orderedUnique = Array.from(new Set(requestedIds));

  const created = await store.createProject({
    accountId,
    name: parsed.data.name.trim(),
    description: parsed.data.description?.trim() || null,
    items: orderedUnique.map((itemId) => ({
      itemId,
      quantity: quantityById.get(itemId) ?? 1,
    })),
  });

  return {
    project: created.project,
    projectItems: created.projectItems.map((pi) => ({
      id: pi.id,
      itemId: pi.itemId,
      quantity: pi.quantity,
    })),
    addedCount: created.projectItems.length,
  };
}
