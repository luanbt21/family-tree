import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, parent }) => {
  const { user } = await parent();

  // Social sign-in accounts have no password to change or confirm.
  const credential = await locals.db.query.Account.findFirst({
    where: (a, { and, eq }) => and(eq(a.userId, user.id), eq(a.providerId, "credential")),
    columns: { id: true },
  });
  const owned = await locals.db.query.TreeMember.findMany({
    where: (tm, { and, eq }) => and(eq(tm.userId, user.id), eq(tm.role, "OWNER")),
    with: { tree: { columns: { name: true } } },
  });

  return { hasPassword: Boolean(credential), ownedTrees: owned.map((m) => m.tree.name) };
};
