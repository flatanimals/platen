import {
  pgTable,
  text,
  timestamp,
  uuid,
  integer,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import type { JobStatus, JobPayload } from "./types";

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    // Tenant isolation (PRD §7.5): owning account and requesting user.
    accountId: uuid("account_id"),
    userId: uuid("user_id"),
    payload: jsonb("payload").$type<JobPayload>().notNull(),
    status: text("status").$type<JobStatus>().notNull().default("pending"),
    priority: integer("priority").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lastError: text("last_error"),
    resultKey: text("result_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    scheduledAt: timestamp("scheduled_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    completedAt: timestamp("completed_at"),
  },
  (table) => ({
    statusScheduledIdx: index("jobs_status_scheduled_idx").on(
      table.status,
      table.scheduledAt
    ),
    typeStatusIdx: index("jobs_type_status_idx").on(table.type, table.status),
    accountIdx: index("jobs_account_idx").on(table.accountId),
  })
);

export type JobRecord = typeof jobs.$inferSelect;
export type NewJobRecord = typeof jobs.$inferInsert;
