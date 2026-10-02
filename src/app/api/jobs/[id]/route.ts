import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import {
  getJob,
  isAsyncPdfEnabled,
  ASYNC_PDF_DISABLED_ERROR,
} from "@/lib/jobs";
import { getStorage, isKeyInTenant } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isAsyncPdfEnabled()) {
    return NextResponse.json({ error: ASYNC_PDF_DISABLED_ERROR }, { status: 400 });
  }

  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const invalidId = notFoundForInvalidIds(params.id);
    if (invalidId) return invalidId;

    const accountId = (session.user as any).accountId as string | undefined;

    const job = await getJob(params.id);

    // Tenant isolation: a job owned by another account (or by none) is
    // indistinguishable from a job that doesn't exist.
    if (!job || !accountId || job.accountId !== accountId) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const response: {
      jobId: string;
      status: string;
      error?: string | null;
      downloadUrl?: string;
    } = {
      jobId: job.id,
      status: job.status,
    };

    if (job.status === "failed") {
      response.error = job.lastError;
    }

    if (job.status === "completed" && job.resultKey) {
      let storageKey: unknown;
      try {
        storageKey = JSON.parse(job.resultKey).storageKey;
      } catch {
        storageKey = undefined;
      }
      if (typeof storageKey === "string" && isKeyInTenant(storageKey, accountId)) {
        const storage = getStorage();
        response.downloadUrl = await storage.getSignedUrl(storageKey, 3600);
      }
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error("Job status error:", error);
    return NextResponse.json(
      { error: "Failed to get job status" },
      { status: 500 }
    );
  }
}
