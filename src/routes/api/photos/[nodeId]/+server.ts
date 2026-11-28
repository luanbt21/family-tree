import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

// Portraits are private: a member of the tree, or the holder of its share link.
export const GET: RequestHandler = async ({ params, url, locals }) => {
  const { db, user } = locals;
  const node = await db.query.Node.findFirst({
    where: (n, { and, eq, isNull }) => and(eq(n.id, params.nodeId), isNull(n.deletedAt)),
    with: { tree: { columns: { id: true, shareToken: true } }, photo: true },
  });
  const photo = node?.photo[0];
  if (!node || !photo) error(404, "Not Found");

  const token = url.searchParams.get("share");
  // A public link shows portraits of the deceased only.
  let allowed = Boolean(node.deceased && token && token === node.tree.shareToken);
  if (!allowed && user) {
    const membership = await db.query.TreeMember.findFirst({
      where: (tm, { and, eq }) => and(eq(tm.treeId, node.tree.id), eq(tm.userId, user.id)),
    });
    allowed = Boolean(membership);
  }
  if (!allowed) error(404, "Not Found");

  return new Response(Buffer.from(photo.data, "base64"), {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
};
