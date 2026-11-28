import { loadTree } from "$lib/server/tree-data";
import { yearOf } from "$lib/utils/dates";
import { error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Anyone with the link can read this, so fields are chosen one by one. Living people
// show only their name, gender and birth year; contact details are never included.
export const load: PageServerLoad = async ({ params, locals, setHeaders }) => {
  const row = await locals.db.query.Tree.findFirst({
    where: (t, { eq }) => eq(t.shareToken, params.token),
    columns: { id: true },
  });
  const tree = row && (await loadTree(locals.db, row.id));
  if (!tree) error(404, "This link is no longer available.");

  setHeaders({ "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" });

  const living = new Set(tree.nodes.filter((n) => !n.deceased).map((n) => n.id));
  const publicEdge = (e: (typeof tree.nodes)[number]["relationsAsSource"][number]) => ({
    id: e.id,
    sourceId: e.sourceId,
    targetId: e.targetId,
    type: e.type as "PARENT_CHILD" | "SPOUSE",
    order: e.order,
    metadata: living.has(e.sourceId) || living.has(e.targetId) ? null : e.metadata,
  });

  return {
    token: params.token,
    tree: {
      name: tree.name,
      description: tree.description,
      fields: [],
      customTerms: tree.customTerms.map(({ pathKey, term }) => ({ pathKey, term })),
      nodes: tree.nodes.map((n) => {
        const dead = n.deceased;
        const year = yearOf(n.birthDate);
        return {
          id: n.id,
          firstName: n.firstName,
          lastName: n.lastName,
          gender: n.gender as "MALE" | "FEMALE",
          deceased: dead,
          birthDate: dead ? n.birthDate : year ? String(year).padStart(4, "0") : null,
          deathDate: dead ? n.deathDate : null,
          lunarDeathDate: dead ? n.lunarDeathDate : null,
          biography: dead ? n.biography : null,
          burialPlace: dead ? n.burialPlace : null,
          photoVersion: dead ? n.photoVersion : null,
          relationsAsSource: n.relationsAsSource.map(publicEdge),
        };
      }),
    },
  };
};
