export type JobStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface JobPayload {
  [key: string]: unknown;
}

export interface Job<T extends JobPayload = JobPayload> {
  id: string;
  type: string;
  accountId: string | null;
  userId: string | null;
  payload: T;
  status: JobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  resultKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  scheduledAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface EnqueueOptions {
  /** Owning tenant; required for any job whose status/result is user-visible. */
  accountId?: string;
  /** User who requested the job. */
  userId?: string;
  priority?: number;
  maxAttempts?: number;
  scheduledAt?: Date;
}

export interface JobResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export type JobHandler<T extends JobPayload = JobPayload, R = unknown> = (
  job: Job<T>
) => Promise<JobResult<R>>;

export interface PdfRenderPayload extends JobPayload {
  projectId: string;
  accountId: string;
  templateId: string;
  themeId: string;
  colorPresetId: string;
}

export const JOB_TYPES = {
  PDF_RENDER: "pdf.render",
} as const;

export type JobType = (typeof JOB_TYPES)[keyof typeof JOB_TYPES];
