import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isUuid } from "@/lib/import-history";
import { db } from "@/db";
import { imports, importPriceChanges } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { mapProjectItemToTagData } from "@/lib/templates/tag-data";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    const importId = params.id;
    // A pruned or junk id is a plain 404, never a Postgres uuid error (#55 history).
    if (!isUuid(importId)) {
      return NextResponse.json({ error: "Import not found" }, { status: 404 });
    }

    const importRecord = await db.query.imports.findFirst({
      where: and(eq(imports.id, importId), eq(imports.accountId, accountId)),
    });

    if (!importRecord) {
      return NextResponse.json({ error: "Import not found" }, { status: 404 });
    }

    const priceChangesRaw = await db.query.importPriceChanges.findMany({
      where: eq(importPriceChanges.importId, importId),
      with: {
        item: {
          with: {
            package: {
              with: {
                brand: true,
              },
            },
          },
        },
      },
    });

    const priceChanges = priceChangesRaw
      .filter((pc) => pc.item !== null)
      .map((pc) => {
        const tagData = mapProjectItemToTagData({
          itemId: pc.itemId,
          item: pc.item,
          quantity: "1",
        });

        return {
          id: pc.id,
          itemId: pc.itemId,
          itemName: pc.item.name,
          itemSku: tagData.sku || null,
          itemSkuGenerated: pc.item.skuGenerated,
          itemUpc: pc.item.upc,
          oldPrice: pc.oldPrice,
          newPrice: pc.newPrice,
          isNew: pc.isNew,
          direction: pc.isNew ? "new" : parseFloat(pc.newPrice) > parseFloat(pc.oldPrice ?? "0") ? "up" : "down",
          createdAt: pc.createdAt,
        };
      });

    return NextResponse.json({
      import: {
        id: importRecord.id,
        format: importRecord.format,
        fileName: importRecord.fileName,
        itemsCreated: importRecord.itemsCreated,
        itemsUpdated: importRecord.itemsUpdated,
        pricesChanged: importRecord.pricesChanged,
        createdAt: importRecord.createdAt,
      },
      priceChanges,
    });
  } catch (error) {
    console.error("Get import error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
