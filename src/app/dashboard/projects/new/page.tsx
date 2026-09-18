import { auth } from "@/lib/auth";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { NewProjectForm } from "./NewProjectForm";

export default async function NewProjectPage() {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  const allCustomers = await db.query.customers.findMany({
    where: eq(customers.accountId, accountId),
    orderBy: [asc(customers.name)],
  });

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">New Project</h1>
      <NewProjectForm customers={allCustomers} />
    </div>
  );
}
