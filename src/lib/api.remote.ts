import { command, getRequestEvent } from "$app/server";
import { activityEntry, type ActivityAction } from "$lib/server/activity";
import type { DbClient } from "$lib/server/db";
import {
  CustomField,
  CustomFieldValue,
  CustomKinshipTerm,
  Edge,
  Node,
  NodePhoto,
  Tree,
  TreeMember,
} from "$lib/server/db/schema";
import { linkError, wouldCreateCycle, type LinkError, type NewLink } from "$lib/utils/relations";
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

/** Records who did what, for the tree's history page. */
function record(
  db: DbClient,
  user: { name: string },
  treeId: string,
  action: ActivityAction,
  subject: string,
  nodeId?: string,
) {
  return activityEntry(db, { treeId, userName: user.name, action, subject, nodeId });
}

const fullName = (node: { firstName: string; lastName?: string | null }) =>
  `${node.lastName ?? ""} ${node.firstName}`.trim();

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
  return db.query.Node.findFirst({
    where: (n, { and, eq, isNull }) => and(eq(n.id, nodeId), isNull(n.deletedAt)),
  });
}

async function requireNodeInTree(db: DbClient, nodeId: string, treeId: string) {
  const node = await findNode(db, nodeId);
  if (!node || node.treeId !== treeId) error(404, "Family member not found.");
  return node;
}

/** A person's parent links, leaving out parents who have been deleted. */
async function livingParentLinks(db: DbClient, childId: string) {
  const links = await db.query.Edge.findMany({
    where: (e, { and, eq }) => and(eq(e.targetId, childId), eq(e.type, "PARENT_CHILD")),
    with: { source: { columns: { deletedAt: true } } },
  });
  return links.filter((link) => !link.source.deletedAt);
}

/** How a relationship reads in the history: parent first, with an arrow. */
const linkSubject = (
  type: string,
  source: Parameters<typeof fullName>[0],
  target: Parameters<typeof fullName>[0],
) => `${fullName(source)} ${type === "PARENT_CHILD" ? "→" : "·"} ${fullName(target)}`;

const linkAction = (type: string, change: "create" | "delete") =>
  `edge.${type === "PARENT_CHILD" ? "parent" : "spouse"}.${change}` as const;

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
      remindMemorials: false,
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

export const deleteTree = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, id, ["OWNER"], "Only the tree owner can delete this family tree.");

  await db.delete(Tree).where(eq(Tree.id, id));
  return { success: true, message: "Family tree deleted successfully." };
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
    await db.batch([
      db.insert(TreeMember).values({
        id: memberId,
        treeId: id,
        userId: targetUser.id,
        role,
        remindMemorials: false,
        createdAt: new Date(),
      }),
      record(db, user, id, "member.add", `${targetUser.name} (${role})`),
    ]);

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

    const person = await db.query.User.findFirst({
      where: (u, { eq }) => eq(u.id, target.userId),
      columns: { name: true },
    });
    await db.batch([
      db.update(TreeMember).set({ role }).where(eq(TreeMember.id, target.id)),
      record(db, user, id, "member.role", `${person?.name ?? ""} (${role})`),
    ]);
    return { ...target, role };
  },
);

export const deleteTreeMember = command(
  schemas.deleteTreeMemberSchema,
  async ({ id, memberId }) => {
    const { db, user } = getContext();
    await requireRole(db, user.id, id, ["OWNER"], "Only the owner can remove collaborators.");

    const target = await requireMember(db, id, memberId);
    if (target.role === "OWNER") error(403, "The owner cannot be removed.");

    const person = await db.query.User.findFirst({
      where: (u, { eq }) => eq(u.id, target.userId),
      columns: { name: true },
    });
    await db.batch([
      db.delete(TreeMember).where(eq(TreeMember.id, target.id)),
      record(db, user, id, "member.remove", person?.name ?? ""),
    ]);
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
  // A recorded date of death implies the person has died.
  const deceased = Boolean(profile.deceased || profile.deathDate || profile.lunarDeathDate);
  const { toSet } = await prepareCustomValues(db, treeId, customFields);

  const edges: ReturnType<typeof newEdge>[] = [];
  if (relation) {
    const { type, sourceId, otherParentId } = relation;
    await requireNodeInTree(db, sourceId, treeId);

    if (type === "SPOUSE") {
      edges.push(newEdge(sourceId, nodeId, "SPOUSE"));
    } else if (type === "PARENT") {
      if ((await livingParentLinks(db, sourceId)).length >= 2) {
        error(400, "This person already has two parents.");
      }
      edges.push(newEdge(nodeId, sourceId, "PARENT_CHILD"));
    } else if (type === "CHILD") {
      edges.push(newEdge(sourceId, nodeId, "PARENT_CHILD"));
      if (otherParentId && otherParentId !== sourceId) {
        await requireNodeInTree(db, otherParentId, treeId);
        edges.push(newEdge(otherParentId, nodeId, "PARENT_CHILD"));
      }
    } else {
      const parents = await livingParentLinks(db, sourceId);
      if (parents.length === 0) error(400, "Add a parent before adding a sibling.");
      for (const parent of parents) {
        edges.push(newEdge(parent.sourceId, nodeId, "PARENT_CHILD"));
      }
    }
  }

  const statements: Statements = [
    db
      .insert(Node)
      .values({ ...profile, deceased, id: nodeId, treeId, createdAt: now, updatedAt: now }),
    ...toSet.map((cv) =>
      db.insert(CustomFieldValue).values({ id: crypto.randomUUID(), nodeId, ...cv }),
    ),
    ...edges.map((edge) => db.insert(Edge).values(edge)),
    record(db, user, treeId, "node.create", fullName(profile), nodeId),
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

  // Marking someone as living forgets their death details; recording one marks them dead.
  if (profile.deceased === false) {
    profile.deathDate = null;
    profile.lunarDeathDate = null;
  } else if (profile.deathDate || profile.lunarDeathDate) {
    profile.deceased = true;
  }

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
    record(db, user, targetNode.treeId, "node.update", fullName({ ...targetNode, ...profile }), id),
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

  // Kept, with their relationships, so the history page can bring them back.
  await db.batch([
    db.update(Node).set({ deletedAt: new Date() }).where(eq(Node.id, id)),
    record(db, user, targetNode.treeId, "node.delete", fullName(targetNode), id),
  ]);
  return { success: true, message: "Member deleted successfully." };
});

export const restoreNode = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const node = await db.query.Node.findFirst({ where: (n, { eq }) => eq(n.id, id) });
  if (!node?.deletedAt) error(404, "Family member not found.");
  await requireRole(db, user.id, node.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  await db.batch([
    db.update(Node).set({ deletedAt: null }).where(eq(Node.id, id)),
    record(db, user, node.treeId, "node.restore", fullName(node), id),
  ]);
  return { success: true };
});

export const setPhoto = command(schemas.setPhotoSchema, async ({ nodeId, contentType, data }) => {
  const { db, user } = getContext();
  const node = await findNode(db, nodeId);
  if (!node) error(404, "Family member not found.");
  await requireRole(db, user.id, node.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  const updatedAt = new Date();
  await db
    .insert(NodePhoto)
    .values({ nodeId, contentType, data, updatedAt })
    .onConflictDoUpdate({ target: NodePhoto.nodeId, set: { contentType, data, updatedAt } });
  return { success: true };
});

export const removePhoto = command(schemas.id, async (nodeId) => {
  const { db, user } = getContext();
  const node = await findNode(db, nodeId);
  if (!node) error(404, "Family member not found.");
  await requireRole(db, user.id, node.treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  await db.delete(NodePhoto).where(eq(NodePhoto.nodeId, nodeId));
  return { success: true };
});

const LINK_ERRORS: Record<LinkError, [status: 400 | 409, message: string]> = {
  self: [400, "A person cannot be related to themselves."],
  duplicate: [409, "This relationship already exists."],
  reversed: [409, "These two are already parent and child, the other way round."],
  "parent-and-spouse": [409, "Two people cannot be both parent and child, and spouses."],
  cycle: [400, "That link would make someone their own ancestor."],
  "two-parents": [400, "This person already has two parents."],
};

async function requireValidLink(db: DbClient, treeId: string, link: NewLink) {
  const [people, links] = await Promise.all([
    db.query.Node.findMany({
      where: (n, { and, eq, isNull }) => and(eq(n.treeId, treeId), isNull(n.deletedAt)),
      columns: { id: true },
    }),
    db
      .select({ sourceId: Edge.sourceId, targetId: Edge.targetId, type: Edge.type })
      .from(Edge)
      .innerJoin(Node, eq(Edge.sourceId, Node.id))
      .where(eq(Node.treeId, treeId)),
  ]);
  const problem = linkError(new Map(people.map((p) => [p.id, p])), links, link);
  if (problem) error(...LINK_ERRORS[problem]);
}

export const createEdge = command(
  schemas.createEdgeSchema,
  async ({ sourceId, targetId, type, married, divorced, order }) => {
    const { db, user } = getContext();
    const sourceNode = await findNode(db, sourceId);
    if (!sourceNode) error(404, "Source or target node not found.");
    const { treeId } = sourceNode;
    await requireRole(db, user.id, treeId, CAN_EDIT, NO_EDIT_PERMISSION);

    const targetNode = await findNode(db, targetId);
    if (!targetNode || targetNode.treeId !== treeId) {
      error(404, "Source or target node not found.");
    }
    await requireValidLink(db, treeId, { sourceId, targetId, type });

    const marriage =
      type === "SPOUSE"
        ? {
            order,
            metadata: JSON.stringify({ married: married ?? null, divorced: divorced ?? false }),
          }
        : {};
    const edge = { ...newEdge(sourceId, targetId, type), ...marriage };
    await db.batch([
      db.insert(Edge).values(edge),
      record(
        db,
        user,
        treeId,
        linkAction(type, "create"),
        linkSubject(type, sourceNode, targetNode),
      ),
    ]);
    return edge;
  },
);

async function requireEdge(db: DbClient, userId: string, edgeId: string) {
  const edge = await db.query.Edge.findFirst({
    where: (e, { eq }) => eq(e.id, edgeId),
    with: { source: true, target: true },
  });
  if (!edge) error(404, "Relationship not found.");
  await requireRole(db, userId, edge.source.treeId, CAN_EDIT, NO_EDIT_PERMISSION);
  return {
    edge,
    treeId: edge.source.treeId,
    subject: linkSubject(edge.type, edge.source, edge.target),
  };
}

export const updateEdge = command(
  schemas.updateEdgeSchema,
  async ({ id, married, divorced, order }) => {
    const { db, user } = getContext();
    const { edge, treeId, subject } = await requireEdge(db, user.id, id);
    if (edge.type !== "SPOUSE") error(400, "Only marriages have these details.");

    await db.batch([
      db
        .update(Edge)
        .set({ order, metadata: JSON.stringify({ married: married ?? null, divorced }) })
        .where(eq(Edge.id, id)),
      record(db, user, treeId, "edge.update", subject),
    ]);
    return { success: true };
  },
);

export const deleteEdge = command(schemas.id, async (id) => {
  const { db, user } = getContext();
  const { edge, treeId, subject } = await requireEdge(db, user.id, id);

  await db.batch([
    db.delete(Edge).where(eq(Edge.id, id)),
    record(db, user, treeId, linkAction(edge.type, "delete"), subject),
  ]);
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

// =========================================================================
// SHARING, REMINDERS AND IMPORT
// =========================================================================

export const createShareLink = command(schemas.id, async (treeId) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, treeId, ["OWNER"], "Only the owner can share this tree.");

  // A new link replaces the old one, which stops working.
  const token = secretToken();
  await db.batch([
    db.update(Tree).set({ shareToken: token }).where(eq(Tree.id, treeId)),
    record(db, user, treeId, "tree.share", ""),
  ]);
  return { token };
});

export const removeShareLink = command(schemas.id, async (treeId) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, treeId, ["OWNER"], "Only the owner can share this tree.");

  await db.batch([
    db.update(Tree).set({ shareToken: null }).where(eq(Tree.id, treeId)),
    record(db, user, treeId, "tree.unshare", ""),
  ]);
  return { success: true };
});

export const setReminder = command(schemas.setReminderSchema, async ({ treeId, enabled }) => {
  const { db, user } = getContext();
  const membership = await requireRole(
    db,
    user.id,
    treeId,
    ANY_ROLE,
    "You do not have access to this family tree.",
  );
  if (enabled && !user.emailVerified) error(400, "Verify your email to receive reminders.");

  await db
    .update(TreeMember)
    .set({ remindMemorials: enabled })
    .where(eq(TreeMember.id, membership.id));
  return { success: true };
});

/** A secret hard enough to guess that knowing it can stand for permission. */
const secretToken = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");

// Each member has their own feed address, which stops working when they lose access.
export const createCalendarFeed = command(schemas.id, async (treeId) => {
  const { db, user } = getContext();
  const membership = await requireRole(
    db,
    user.id,
    treeId,
    ANY_ROLE,
    "You do not have access to this family tree.",
  );
  const token = secretToken();
  await db.update(TreeMember).set({ calendarToken: token }).where(eq(TreeMember.id, membership.id));
  return { token };
});

export const removeCalendarFeed = command(schemas.id, async (treeId) => {
  const { db, user } = getContext();
  const membership = await requireRole(
    db,
    user.id,
    treeId,
    ANY_ROLE,
    "You do not have access to this family tree.",
  );
  await db.update(TreeMember).set({ calendarToken: null }).where(eq(TreeMember.id, membership.id));
  return { success: true };
});

/** D1 allows 100 bound values per statement, so rows are inserted in small groups. */
function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

export const importPeople = command(schemas.importSchema, async ({ treeId, people, links }) => {
  const { db, user } = getContext();
  await requireRole(db, user.id, treeId, CAN_EDIT, NO_EDIT_PERMISSION);

  const ids = new Map(people.map((p) => [p.ref, crypto.randomUUID()]));
  if (ids.size !== people.length) error(400, "Two people in the file share an id.");

  const now = new Date();
  const nodes = people.map((p) => ({
    id: ids.get(p.ref)!,
    treeId,
    firstName: p.firstName,
    lastName: p.lastName ?? null,
    gender: p.gender,
    birthDate: p.birthDate ?? null,
    deathDate: p.deathDate ?? null,
    deceased: Boolean(p.deceased || p.deathDate || p.lunarDeathDate),
    lunarDeathDate: p.lunarDeathDate ?? null,
    biography: p.biography ?? null,
    burialPlace: p.burialPlace ?? null,
    createdAt: now,
    updatedAt: now,
  }));

  const seen = new Set<string>();
  const parentLinks: { sourceId: string; targetId: string }[] = [];
  const edges: ReturnType<typeof newEdge>[] = [];
  for (const { sourceRef, targetRef, type } of links) {
    const sourceId = ids.get(sourceRef);
    const targetId = ids.get(targetRef);
    if (!sourceId || !targetId || sourceId === targetId) continue;

    const pair = type === "SPOUSE" ? [sourceId, targetId].sort() : [sourceId, targetId];
    const key = `${type}:${pair.join(":")}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (type === "PARENT_CHILD") {
      if (wouldCreateCycle(parentLinks, sourceId, targetId)) {
        error(400, "The file makes someone their own ancestor.");
      }
      parentLinks.push({ sourceId, targetId });
    }
    edges.push(newEdge(sourceId, targetId, type));
  }

  const statements = [
    ...chunks(nodes, 6).map((rows) => db.insert(Node).values(rows)),
    ...chunks(edges, 20).map((rows) => db.insert(Edge).values(rows)),
    record(db, user, treeId, "tree.import", String(nodes.length)),
  ] as unknown as Statements;
  await db.batch(statements);

  return { people: nodes.length, relationships: edges.length };
});
