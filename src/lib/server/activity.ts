import type { DbClient } from "$lib/server/db";
import { Activity } from "$lib/server/db/schema";

export type ActivityAction =
  | "node.create"
  | "node.update"
  | "node.delete"
  | "node.restore"
  | "edge.parent.create"
  | "edge.parent.delete"
  | "edge.spouse.create"
  | "edge.spouse.delete"
  | "edge.update"
  | "member.add"
  | "member.role"
  | "member.remove"
  | "tree.import"
  | "tree.share"
  | "tree.unshare";

/** A history row, returned as a statement so it can join the same `db.batch`. */
export function activityEntry(
  db: DbClient,
  entry: {
    treeId: string;
    userName: string;
    action: ActivityAction;
    subject: string;
    nodeId?: string;
  },
) {
  return db.insert(Activity).values({ id: crypto.randomUUID(), createdAt: new Date(), ...entry });
}
