import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";

const createCustomerSchema = z.object({
  name: z.string().min(1),
  chain: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  zip: z.string().optional().nullable(),
  externalId: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    const body = await request.json();
    const parsed = createCustomerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, chain, address, city, state, zip, externalId } = parsed.data;

    const [customer] = await db
      .insert(customers)
      .values({
        accountId,
        name,
        chain: chain || null,
        address: address || null,
        city: city || null,
        state: state || null,
        zip: zip || null,
        externalId: externalId || null,
      })
      .returning();

    return NextResponse.json({ success: true, customer });
  } catch (error) {
    console.error("Create customer error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;

    const allCustomers = await db.query.customers.findMany({
      where: eq(customers.accountId, accountId),
      orderBy: [desc(customers.createdAt)],
    });

    return NextResponse.json({ customers: allCustomers });
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
