import { loadTree } from "$lib/server/tree-data";
import { error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ params, locals, parent }) => {
  const { user } = await parent();
  const { id } = params;

  const membership = await locals.db.query.TreeMember.findFirst({
    where: (tm, { and, eq }) => and(eq(tm.treeId, id), eq(tm.userId, user.id)),
  });

  if (!membership) {
    throw error(403, "You do not have access to this family tree.");
  }

  const tree = await loadTree(locals.db, id);
  if (!tree) {
    throw error(404, "Family tree not found.");
  }

  const members = await locals.db.query.TreeMember.findMany({
    where: (tm, { eq }) => eq(tm.treeId, id),
    // Calendar tokens are secrets; each member only ever receives their own, below.
    columns: { calendarToken: false },
    with: {
      user: { columns: { id: true, name: true, email: true, image: true, username: true } },
    },
  });

  // Only the owner needs the link; it grants read access to anyone who has it.
  const { shareToken, ...publicFields } = tree;

  return {
    tree: { ...publicFields, members },
    role: membership.role,
    shareToken: membership.role === "OWNER" ? shareToken : null,
    remindMemorials: membership.remindMemorials,
    calendarToken: membership.calendarToken,
  };
};
