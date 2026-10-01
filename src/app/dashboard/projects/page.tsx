import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items, projects } from "@/db/schema";
import { eq, desc, count } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { emptyStateCopy } from "@/lib/empty-states";
import { DeleteProjectButton } from "./DeleteProjectButton";

export default async function ProjectsPage() {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  const allProjects = await db.query.projects.findMany({
    where: eq(projects.accountId, accountId),
    orderBy: [desc(projects.createdAt)],
    with: {
      projectItems: true,
    },
  });

  const hasCatalog =
    allProjects.length > 0 ||
    ((
      await db.select({ count: count() }).from(items).where(eq(items.accountId, accountId))
    )[0]?.count ?? 0) > 0;

  return (
    <div data-testid="projects-page">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
        <Link
          href="/dashboard/projects/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          New Project
        </Link>
      </div>

      {allProjects.length === 0 ? (
        <EmptyState {...emptyStateCopy("projects", { hasCatalog })} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="projects-grid">
          {allProjects.map((project) => (
            <div
              key={project.id}
              className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 hover:border-gray-300 transition-colors"
              data-testid={`project-card-${project.id}`}
            >
              <h2 className="text-lg font-semibold text-gray-900 mb-1" data-testid="project-name">
                {project.name}
              </h2>
              {project.description && (
                <p className="text-sm text-gray-500 mb-3 line-clamp-2">
                  {project.description}
                </p>
              )}
              <p className="text-sm text-gray-500 mb-4">
                {project.projectItems.length} item{project.projectItems.length !== 1 ? "s" : ""}
              </p>
              <div className="flex gap-3">
                <Link
                  href={`/dashboard/projects/${project.id}`}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  View
                </Link>
                <Link
                  href={`/dashboard/projects/${project.id}/edit`}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  Edit
                </Link>
                <DeleteProjectButton projectId={project.id} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
