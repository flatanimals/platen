import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStorage, LocalStorageDriver, isKeyInTenant } from "@/lib/storage";
import { isAsyncPdfEnabled, ASYNC_PDF_DISABLED_ERROR } from "@/lib/jobs/flags";

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  json: "application/json",
  txt: "text/plain",
  csv: "text/csv",
};

function getContentType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  return CONTENT_TYPES[ext] || "application/octet-stream";
}

export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  if (!isAsyncPdfEnabled()) {
    return NextResponse.json({ error: ASYNC_PDF_DISABLED_ERROR }, { status: 400 });
  }

  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const storage = getStorage();

    if (!(storage instanceof LocalStorageDriver)) {
      return NextResponse.json(
        { error: "Direct storage access not available" },
        { status: 400 }
      );
    }

    const accountId = (session.user as any).accountId as string | undefined;
    const key = params.path.join("/");

    // Tenant isolation: only serve keys under the caller's own
    // `tenants/<accountId>/` prefix. Anything else looks like a missing file.
    if (!isKeyInTenant(key, accountId)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const data = await storage.get(key);

    if (!data) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const filename = params.path[params.path.length - 1] || "download";
    const contentType = getContentType(filename);

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filename}"`,
        "Content-Length": String(data.length),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("Storage get error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve file" },
      { status: 500 }
    );
  }
}
