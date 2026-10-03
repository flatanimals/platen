import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, customers } from "@/db/schema";
import { eq, and, asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditProjectForm } from "./EditProjectForm";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function EditProjectPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
  });

  if (!project) {
    notFound();
  }

  const allCustomers = await db.query.customers.findMany({
    where: eq(customers.accountId, accountId),
    orderBy: [asc(customers.name)],
  });

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Project</h1>
      <EditProjectForm project={project} customers={allCustomers} />
    </div>
  );
}
