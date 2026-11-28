import type { DbClient } from "$lib/server/db";

/**
 * A tree with its people and relationships, as every view reads it.
 * Deleted people, and relationships that touch them, are left out.
 */
export async function loadTree(db: DbClient, treeId: string) {
  const tree = await db.query.Tree.findFirst({
    where: (t, { eq }) => eq(t.id, treeId),
    with: {
      nodes: {
        where: (n, { isNull }) => isNull(n.deletedAt),
        with: {
          customValues: true,
          relationsAsSource: true,
          relationsAsTarget: true,
          photo: { columns: { updatedAt: true } },
        },
      },
      fields: true,
      customTerms: true,
    },
  });
  if (!tree) return null;

  const alive = new Set(tree.nodes.map((n) => n.id));
  const nodes = tree.nodes.map(({ photo, relationsAsSource, relationsAsTarget, ...node }) => ({
    ...node,
    gender: node.gender as "MALE" | "FEMALE",
    // Changes whenever the portrait does, so browsers can cache it.
    photoVersion: photo[0]?.updatedAt.getTime() ?? null,
    relationsAsSource: relationsAsSource.filter((e) => alive.has(e.targetId)),
    relationsAsTarget: relationsAsTarget.filter((e) => alive.has(e.sourceId)),
  }));

  return { ...tree, nodes };
}

export type LoadedTree = NonNullable<Awaited<ReturnType<typeof loadTree>>>;
