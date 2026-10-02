import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import {
  enqueue,
  JOB_TYPES,
  isAsyncPdfEnabled,
  ASYNC_PDF_DISABLED_ERROR,
  type PdfRenderPayload,
} from "@/lib/jobs";
import { parsePdfParams } from "@/lib/templates/pdf-params";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isAsyncPdfEnabled()) {
    return NextResponse.json(
      { error: ASYNC_PDF_DISABLED_ERROR },
      { status: 400 }
    );
  }

  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const invalidId = notFoundForInvalidIds(params.id);
    if (invalidId) return invalidId;

    const accountId = (session.user as any).accountId;

    const { searchParams } = new URL(request.url);
    // Same validation as the sync route, before anything is queued.
    const pdfParams = parsePdfParams(searchParams);
    if (!pdfParams.ok) {
      return NextResponse.json({ error: pdfParams.error }, { status: 400 });
    }
    const { templateId, themeId, colorPresetId } = pdfParams;

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
      columns: { id: true },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const job = await enqueue<PdfRenderPayload>(
      JOB_TYPES.PDF_RENDER,
      {
        projectId: params.id,
        accountId,
        templateId,
        themeId,
        colorPresetId,
      },
      { accountId, userId: session.user.id }
    );

    return NextResponse.json({
      jobId: job.id,
      status: job.status,
      statusUrl: `/api/jobs/${job.id}`,
    });
  } catch (error) {
    console.error("Async PDF enqueue error:", error);
    return NextResponse.json(
      { error: "Failed to enqueue PDF generation" },
      { status: 500 }
    );
  }
}
