import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ProjectPreviewClient } from "./ProjectPreviewClient";

export default async function ProjectPreviewPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
    with: {
      projectItems: {
        with: {
          item: true,
        },
      },
    },
  });

  if (!project) {
    notFound();
  }

  const tags = project.projectItems.map((pi) => ({
    name: pi.item.name,
    sku: pi.item.sku,
    price: pi.item.price,
    description: pi.item.description,
    quantity: parseInt(pi.quantity, 10),
  }));

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link
              href={`/dashboard/projects/${project.id}`}
              className="hover:text-blue-600"
            >
              {project.name}
            </Link>
            <span>/</span>
            <span>Preview</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Tag Preview</h1>
        </div>
        <div className="flex gap-3">
          <Link
            href={`/dashboard/projects/${project.id}`}
            className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Back to Project
          </Link>
          <Link
            href={`/api/projects/${project.id}/pdf`}
            target="_blank"
            className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            Generate PDF
          </Link>
        </div>
      </div>

      {tags.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-500 mb-4">
            No items in this project. Add items to see a preview.
          </p>
          <Link
            href={`/dashboard/projects/${project.id}`}
            className="text-blue-600 hover:underline"
          >
            Go back and add items
          </Link>
        </div>
      ) : (
        <ProjectPreviewClient
          tags={tags}
          projectName={project.name}
          projectId={project.id}
        />
      )}
    </div>
  );
}
