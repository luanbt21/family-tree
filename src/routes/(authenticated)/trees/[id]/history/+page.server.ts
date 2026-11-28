import type { PageServerLoad } from "./$types";

// The parent layout has already checked that the user belongs to this tree.
export const load: PageServerLoad = async ({ params, locals, parent }) => {
  await parent();

  const [activity, deleted] = await Promise.all([
    locals.db.query.Activity.findMany({
      where: (a, { eq }) => eq(a.treeId, params.id),
      orderBy: (a, { desc }) => desc(a.createdAt),
      limit: 100,
    }),
    locals.db.query.Node.findMany({
      where: (n, { and, eq, isNotNull }) => and(eq(n.treeId, params.id), isNotNull(n.deletedAt)),
      columns: { id: true, firstName: true, lastName: true, deletedAt: true },
      orderBy: (n, { desc }) => desc(n.deletedAt),
    }),
  ]);

  return { activity, deleted };
};
