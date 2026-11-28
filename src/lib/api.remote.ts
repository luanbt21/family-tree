import { command, getRequestEvent, query } from "$app/server";
import type { DbClient } from "$lib/server/db";
import {
  CustomField,
  CustomFieldValue,
  CustomKinshipTerm,
  Edge,
  Node,
  Tree,
  TreeMember,
} from "$lib/server/db/schema";
import { wouldCreateCycle } from "$lib/utils/relations";
import * as schemas from "$lib/validation";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

type Role = "OWNER" | "EDITOR" | "VIEWER";
// D1 has no interactive transactions; `db.batch` is its atomic multi-statement write.
type Statements = [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

const ANY_ROLE: Role[] = ["OWNER", "EDITOR", "VIEWER"];
const CAN_EDIT: Role[] = ["OWNER", "EDITOR"];
const NO_EDIT_PERMISSION = "You do not have permission to modify this family tree.";

const memberUserColumns = {
  id: true,
  name: true,
  email: true,
  image: true,
  username: true,
} as const;

// Helper to get request context synchronously
function getContext() {
  const event = getRequestEvent();
  const user = event.locals.user;
  if (!user) error(401, "Unauthorized");
  return { db: event.locals.db as DbClient, user };
}

// Helper to check user membership and role in a tree
async function requireRole(
  db: DbClient,
  userId: string,
  treeId: string,
  allowedRoles: Role[],
  message: string,
) {
  const membership = await db.query.TreeMember.findFirst({
    where: (tm, { and, eq }) => and(eq(tm.treeId, treeId), eq(tm.userId, userId)),
  });
  if (!membership || !allowedRoles.includes(membership.role as Role)) error(403, message);
  return membership;
}

async function findNode(db: DbClient, nodeId: string) {
  return db.query.Node.findFirst({ where: (n, { eq }) => eq(n.id, nodeId) });
}

async function requireNodeInTree(db: DbClient, nodeId: string, treeId: string) {
  const node = await findNode(db, nodeId);
  if (!node || node.treeId !== treeId) error(404, "Family member not found.");
  return node;
}

/** A membership looked up by id *and* tree, so owners can only act on their own tree. */
async function requireMember(db: DbClient, treeId: string, memberId: string) {
  const member = await db.query.TreeMember.findFirst({
    where: (tm, { and, eq }) => and(eq(tm.id, memberId), eq(tm.treeId, treeId)),
  });
  if (!member) error(404, "Collaborator not found.");
  return member;
}

/** Splits submitted custom values into ones to store and ones to remove. */
async function prepareCustomValues(
  db: DbClient,
  treeId: string,
  values: { fieldId: string; value?: string | number | boolean | null }[] = [],
) {
  const fields = await db.query.CustomField.findMany({
    where: (cf, { eq }) => eq(cf.treeId, treeId),
    columns: { id: true },
  });
  const known = new Set(fields.map((f) => f.id));

  const toSet: { fieldId: string; value: string }[] = [];
  const toClear: string[] = [];
  for (const { fieldId, value } of values) {
    if (!known.has(fieldId)) error(400, "Custom field does not belong to this tree.");
    if (value === undefined || value === null || value === "") toClear.push(fieldId);
    else toSet.push({ fieldId, value: String(value) });
  }
  return { toSet, toClear };
}

const newEdge = (sourceId: string, targetId: string, type: "PARENT_CHILD" | "SPOUSE") => ({
  id: crypto.randomUUID(),
  sourceId,
  targetId,
  type,
});

// =========================================================================
// TREES REMOTE FUNCTIONS
// =========================================================================

export const getTrees = query(async () => {
  const { db, user } = getContext();
  const treeMemberships = await db.query.TreeMember.findMany({
    where: (tm, { eq }) => eq(tm.userId, user.id),
    with: { tree: true },
  });
  return treeMemberships.map((mt: any) => ({
    ...mt.tree,
    role: mt.role,
  }));
});

export const createTree = command(schemas.createTreeSchema, async ({ name, description }) => {
  const { db, user } = getContext();
  const treeId = crypto.randomUUID();
  const now = new Date();
  const tree = { id: treeId, name, description, createdAt: now, updatedAt: now };

  await db.batch([
    db.insert(Tree).values(tree),
    db.insert(TreeMember).values({
      id: crypto.randomUUID(),
      treeId,
      userId: user.id,
      role: "OWNER",
      createdAt: now,
    }),
  ]);

  return { ...tree, role: "OWNER" };
});

export const updateTree = command(schemas.updateTreeSchema, async ({ id, name, description }) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, id, ["OWNER"], "Only the tree owner can edit this tree.");

  const [updated] = await db
    .update(Tree)
    .set({ name, description, updatedAt: new Date() })
    .where(eq(Tree.id, id))
    .returning();
  return updated;
});

export const getTree = query(schemas.id, async (id) => {
  const { db, user } = getContext();
  const access = await requireRole(
    db,
    user.id,
    id,
    ANY_ROLE,
    "You do not have access to this family tree.",
  );

  const treeData = await db.query.Tree.findFirst({
    where: (t, { eq }) => eq(t.id, id),
    with: {
      nodes: {
        with: {
          customValues: true,
          relationsAsSource: true,
          relationsAsTarget: true,
        },
      },
      fields: true,
      customTerms: true,
    },
  });

  if (!treeData) error(404, "Family tree not found.");

  return { tree: treeData, role: access.role };
});

export const deleteTree = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, id, ["OWNER"], "Only the tree owner can delete this family tree.");

  await db.delete(Tree).where(eq(Tree.id, id));
  return { success: true, message: "Family tree deleted successfully." };
});

export const getTreeMembers = query(schemas.id, async (id) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, id, ANY_ROLE, "Access denied.");

  return db.query.TreeMember.findMany({
    where: (tm, { eq }) => eq(tm.treeId, id),
    with: { user: { columns: memberUserColumns } },
  });
});

export const addTreeMember = command(
  schemas.addTreeMemberSchema,
  async ({ id, emailOrUsername, role }) => {
    const { db, user } = getContext();
    await requireRole(db, user.id, id, ["OWNER"], "Only the owner can manage collaborations.");

    // Email and username are both stored lowercased by Better Auth.
    const lookup = emailOrUsername.toLowerCase();
    const byEmail = lookup.includes("@");
    const targetUser = await db.query.User.findFirst({
      where: (u, { eq }) => (byEmail ? eq(u.email, lookup) : eq(u.username, lookup)),
    });

    // An unverified address proves nothing: anyone could have registered it.
    if (!targetUser || (byEmail && !targetUser.emailVerified)) {
      error(
        404,
        byEmail
          ? "No account has verified that email. Ask them to verify it, or invite by username."
          : "User not found.",
      );
    }

    const existingMember = await db.query.TreeMember.findFirst({
      where: (tm, { and, eq }) => and(eq(tm.treeId, id), eq(tm.userId, targetUser.id)),
    });
    if (existingMember) error(409, "User is already a member of this tree.");

    const memberId = crypto.randomUUID();
    await db.insert(TreeMember).values({
      id: memberId,
      treeId: id,
      userId: targetUser.id,
      role,
      createdAt: new Date(),
    });

    return db.query.TreeMember.findFirst({
      where: (tm, { eq }) => eq(tm.id, memberId),
      with: { user: { columns: memberUserColumns } },
    });
  },
);

export const updateTreeMember = command(
  schemas.updateTreeMemberSchema,
  async ({ id, memberId, role }) => {
    const { db, user } = getContext();
    await requireRole(db, user.id, id, ["OWNER"], "Only the owner can update roles.");

    const target = await requireMember(db, id, memberId);
    if (target.role === "OWNER") error(403, "The owner's role cannot be changed.");

    const [updated] = await db
      .update(TreeMember)
      .set({ role })
      .where(eq(TreeMember.id, target.id))
      .returning();
    return updated;
  },
);

export const deleteTreeMember = command(
  schemas.deleteTreeMemberSchema,
  async ({ id, memberId }) => {
    const { db, user } = getContext();
    await requireRole(db, user.id, id, ["OWNER"], "Only the owner can remove collaborators.");

    const target = await requireMember(db, id, memberId);
    if (target.role === "OWNER") error(403, "The owner cannot be removed.");

    await db.delete(TreeMember).where(eq(TreeMember.id, target.id));
    return { success: true, message: "Collaborator removed successfully." };
  },
);

export const leaveTree = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const membership = await requireRole(
    db,
    user.id,
    id,
    ANY_ROLE,
    "You do not have access to this family tree.",
  );
  if (membership.role === "OWNER") error(403, "The owner cannot leave. Delete the tree instead.");

  await db.delete(TreeMember).where(eq(TreeMember.id, membership.id));
  return { success: true, message: "You left the family tree." };
});

// =========================================================================
// NODES & EDGES REMOTE FUNCTIONS
// =========================================================================

export const createNode = command(schemas.createNodeSchema, async (input) => {
  const { db, user } = getContext();
  const { treeId, customFields, relation, ...profile } = input;
  await requireRole(db, user.id, treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  const nodeId = crypto.randomUUID();
  const now = new Date();
  const { toSet } = await prepareCustomValues(db, treeId, customFields);

  const edges: ReturnType<typeof newEdge>[] = [];
  if (relation) {
    const { type, sourceId, otherParentId } = relation;
    await requireNodeInTree(db, sourceId, treeId);

    if (type === "SPOUSE") {
      edges.push(newEdge(sourceId, nodeId, "SPOUSE"));
    } else if (type === "PARENT") {
      edges.push(newEdge(nodeId, sourceId, "PARENT_CHILD"));
    } else if (type === "CHILD") {
      edges.push(newEdge(sourceId, nodeId, "PARENT_CHILD"));
      if (otherParentId && otherParentId !== sourceId) {
        await requireNodeInTree(db, otherParentId, treeId);
        edges.push(newEdge(otherParentId, nodeId, "PARENT_CHILD"));
      }
    } else {
      const parents = await db.query.Edge.findMany({
        where: (e, { and, eq }) => and(eq(e.targetId, sourceId), eq(e.type, "PARENT_CHILD")),
      });
      if (parents.length === 0) error(400, "Add a parent before adding a sibling.");
      for (const parent of parents) {
        edges.push(newEdge(parent.sourceId, nodeId, "PARENT_CHILD"));
      }
    }
  }

  const statements: Statements = [
    db.insert(Node).values({ ...profile, id: nodeId, treeId, createdAt: now, updatedAt: now }),
    ...toSet.map((cv) =>
      db.insert(CustomFieldValue).values({ id: crypto.randomUUID(), nodeId, ...cv }),
    ),
    ...edges.map((edge) => db.insert(Edge).values(edge)),
  ];
  await db.batch(statements);

  return db.query.Node.findFirst({
    where: (n, { eq }) => eq(n.id, nodeId),
    with: { customValues: true },
  });
});

export const updateNode = command(schemas.updateNodeSchema, async ({ id, payload }) => {
  const { db, user } = getContext();
  const targetNode = await findNode(db, id);
  if (!targetNode) error(404, "Family member not found.");
  await requireRole(db, user.id, targetNode.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  const { customFields, ...profile } = payload;
  const { toSet, toClear } = await prepareCustomValues(db, targetNode.treeId, customFields);

  // Drizzle skips `undefined` columns and writes `null` ones.
  const statements: Statements = [
    db
      .update(Node)
      .set({ ...profile, updatedAt: new Date() })
      .where(eq(Node.id, id)),
    ...toSet.map(({ fieldId, value }) =>
      db
        .insert(CustomFieldValue)
        .values({ id: crypto.randomUUID(), nodeId: id, fieldId, value })
        .onConflictDoUpdate({
          target: [CustomFieldValue.nodeId, CustomFieldValue.fieldId],
          set: { value },
        }),
    ),
    ...toClear.map((fieldId) =>
      db
        .delete(CustomFieldValue)
        .where(and(eq(CustomFieldValue.nodeId, id), eq(CustomFieldValue.fieldId, fieldId))),
    ),
  ];
  await db.batch(statements);

  return db.query.Node.findFirst({
    where: (n, { eq }) => eq(n.id, id),
    with: { customValues: true },
  });
});

export const deleteNode = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const targetNode = await findNode(db, id);
  if (!targetNode) error(404, "Family member not found.");
  await requireRole(db, user.id, targetNode.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  await db.delete(Node).where(eq(Node.id, id));
  return { success: true, message: "Member deleted successfully." };
});

export const createEdge = command(
  schemas.createEdgeSchema,
  async ({ sourceId, targetId, type, order }) => {
    const { db, user } = getContext();
    const sourceNode = await findNode(db, sourceId);
    if (!sourceNode) error(404, "Source or target node not found.");
    const { treeId } = sourceNode;
    await requireRole(db, user.id, treeId, CAN_EDIT, NO_EDIT_PERMISSION);

    if (sourceId === targetId) error(400, "A person cannot be related to themselves.");
    const targetNode = await findNode(db, targetId);
    if (!targetNode || targetNode.treeId !== treeId) {
      error(404, "Source or target node not found.");
    }

    const existing = await db.query.Edge.findFirst({
      where: (e, { or, and, eq }) =>
        or(
          and(eq(e.sourceId, sourceId), eq(e.targetId, targetId), eq(e.type, type)),
          and(eq(e.sourceId, targetId), eq(e.targetId, sourceId), eq(e.type, type)),
        ),
    });
    if (existing) error(409, "This relationship already exists.");

    if (type === "PARENT_CHILD") {
      const parentLinks = await db
        .select({ sourceId: Edge.sourceId, targetId: Edge.targetId })
        .from(Edge)
        .innerJoin(Node, eq(Edge.sourceId, Node.id))
        .where(and(eq(Node.treeId, treeId), eq(Edge.type, "PARENT_CHILD")));
      if (wouldCreateCycle(parentLinks, sourceId, targetId)) {
        error(400, "That link would make someone their own ancestor.");
      }
    }

    const [edge] = await db
      .insert(Edge)
      .values({ ...newEdge(sourceId, targetId, type), order })
      .returning();
    return edge;
  },
);

export const deleteEdge = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const targetEdge = await db.query.Edge.findFirst({
    where: (e, { eq }) => eq(e.id, id),
    with: { source: true },
  });
  if (!targetEdge) error(404, "Relationship not found.");
  await requireRole(db, user.id, targetEdge.source.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  await db.delete(Edge).where(eq(Edge.id, id));
  return { success: true, message: "Relationship removed successfully." };
});

// =========================================================================
// CUSTOM FIELDS & KINSHIP TERMS REMOTE FUNCTIONS
// =========================================================================

export const createCustomField = command(
  schemas.createCustomFieldSchema,
  async ({ treeId, name, type }) => {
    const { db, user } = getContext();
    await requireRole(
      db,
      user.id,
      treeId,
      ["OWNER"],
      "Only the tree owner can define custom fields.",
    );

    const duplicate = await db.query.CustomField.findFirst({
      where: (cf, { and, eq }) => and(eq(cf.treeId, treeId), eq(cf.name, name)),
    });
    if (duplicate) error(409, "A field with that name already exists.");

    const [field] = await db
      .insert(CustomField)
      .values({ id: crypto.randomUUID(), treeId, name, type })
      .returning();
    return field;
  },
);

export const deleteCustomField = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const field = await db.query.CustomField.findFirst({ where: (cf, { eq }) => eq(cf.id, id) });
  if (!field) error(404, "Custom field not found.");
  await requireRole(
    db,
    user.id,
    field.treeId,
    ["OWNER"],
    "Only the tree owner can delete custom fields.",
  );

  await db.delete(CustomField).where(eq(CustomField.id, id));
  return { success: true, message: "Custom field deleted successfully." };
});

export const getKinshipTerms = query(schemas.id, async (id) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, id, ANY_ROLE, "Access denied.");

  return db.query.CustomKinshipTerm.findMany({
    where: (ckt, { eq }) => eq(ckt.treeId, id),
  });
});

export const saveKinshipTerm = command(
  schemas.saveKinshipTermSchema,
  async ({ treeId, pathKey, term }) => {
    const { db, user } = getContext();
    await requireRole(
      db,
      user.id,
      treeId,
      ["OWNER"],
      "Only the tree owner can define custom kinship terms.",
    );

    const [saved] = await db
      .insert(CustomKinshipTerm)
      .values({ id: crypto.randomUUID(), treeId, pathKey, term })
      .onConflictDoUpdate({
        target: [CustomKinshipTerm.treeId, CustomKinshipTerm.pathKey],
        set: { term },
      })
      .returning();
    return saved;
  },
);

export const deleteKinshipTerm = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const term = await db.query.CustomKinshipTerm.findFirst({
    where: (ckt, { eq }) => eq(ckt.id, id),
  });
  if (!term) error(404, "Kinship term override not found.");
  await requireRole(
    db,
    user.id,
    term.treeId,
    ["OWNER"],
    "Only the tree owner can remove kinship term overrides.",
  );

  await db.delete(CustomKinshipTerm).where(eq(CustomKinshipTerm.id, id));
  return { success: true, message: "Custom kinship term removed successfully." };
});
