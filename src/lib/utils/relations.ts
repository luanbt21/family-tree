import { isBornBefore, yearOf } from "./dates";
import { generationOffset } from "./generations";
import type { Link } from "./tree-visibility";

interface ParentLink {
  sourceId: string;
  targetId: string;
}

/** True if adding `parentId -> childId` would make someone their own ancestor. */
export function wouldCreateCycle(links: ParentLink[], parentId: string, childId: string): boolean {
  const childrenOf = new Map<string, string[]>();
  for (const link of links) {
    const children = childrenOf.get(link.sourceId) ?? [];
    children.push(link.targetId);
    childrenOf.set(link.sourceId, children);
  }

  const seen = new Set<string>();
  const stack = [childId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === parentId) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(childrenOf.get(current) ?? []));
  }
  return false;
}

/** What the other person is to the person being linked. */
export type LinkKind = "PARENT" | "CHILD" | "SPOUSE";

export interface NewLink extends Link {
  type: "PARENT_CHILD" | "SPOUSE";
}

/** For a parent-child edge the source is the parent. */
export function toEdge(kind: LinkKind, personId: string, otherId: string): NewLink {
  if (kind === "PARENT") return { sourceId: otherId, targetId: personId, type: "PARENT_CHILD" };
  const type = kind === "CHILD" ? "PARENT_CHILD" : "SPOUSE";
  return { sourceId: personId, targetId: otherId, type };
}

export type LinkError =
  | "self"
  | "duplicate"
  | "reversed"
  | "parent-and-spouse"
  | "cycle"
  | "two-parents";

export type LinkWarning = "age-gap" | "same-gender-parent" | "generation";

interface RelatedPerson {
  gender?: "MALE" | "FEMALE";
  birthDate?: string | null;
}

/** The parents of a child, leaving out anyone who has been deleted. */
const parentsOf = (people: ReadonlyMap<string, unknown>, links: Link[], childId: string) =>
  links
    .filter((l) => l.type === "PARENT_CHILD" && l.targetId === childId && people.has(l.sourceId))
    .map((l) => l.sourceId);

/**
 * Why a link must be refused, or null if it can be made.
 *
 * `people` holds those who are not deleted. `links` should include the deleted people's links,
 * so that restoring someone can never close a loop.
 */
export function linkError(
  people: ReadonlyMap<string, unknown>,
  links: Link[],
  { sourceId, targetId, type }: NewLink,
): LinkError | null {
  if (sourceId === targetId) return "self";

  const between = links.filter(
    (l) =>
      (l.sourceId === sourceId && l.targetId === targetId) ||
      (l.sourceId === targetId && l.targetId === sourceId),
  );
  const same = between.find((l) => l.type === type);
  if (same) return type === "PARENT_CHILD" && same.sourceId !== sourceId ? "reversed" : "duplicate";
  if (between.length > 0) return "parent-and-spouse";

  if (type === "PARENT_CHILD") {
    const parentLinks = links.filter((l) => l.type === "PARENT_CHILD");
    if (wouldCreateCycle(parentLinks, sourceId, targetId)) return "cycle";
    if (parentsOf(people, links, targetId).length >= 2) return "two-parents";
  }
  return null;
}

/** Everyone who cannot be linked to `personId` in this way, with the reason. */
export function blockedTargets(
  people: ReadonlyMap<string, unknown>,
  links: Link[],
  personId: string,
  kind: LinkKind,
): Map<string, LinkError> {
  const blocked = new Map<string, LinkError>();
  for (const otherId of people.keys()) {
    const problem = linkError(people, links, toEdge(kind, personId, otherId));
    if (problem) blocked.set(otherId, problem);
  }
  return blocked;
}

/** Things that are unusual but can be true in a real family, so they only warn. */
export function linkWarnings(
  people: ReadonlyMap<string, RelatedPerson>,
  links: Link[],
  { sourceId, targetId, type }: NewLink,
): LinkWarning[] {
  const warnings: LinkWarning[] = [];
  const living = links.filter((l) => people.has(l.sourceId) && people.has(l.targetId));

  if (type === "PARENT_CHILD") {
    const parent = people.get(sourceId);
    const born = yearOf(parent?.birthDate);
    const childBorn = yearOf(people.get(targetId)?.birthDate);
    if (
      isBornBefore(people.get(targetId)?.birthDate, parent?.birthDate) ||
      (born !== null && childBorn !== null && childBorn - born < 12)
    ) {
      warnings.push("age-gap");
    }
    if (
      parentsOf(people, living, targetId).some((id) => people.get(id)?.gender === parent?.gender)
    ) {
      warnings.push("same-gender-parent");
    }
  }

  const offset = generationOffset(living, sourceId, targetId);
  if (offset !== null && offset !== (type === "PARENT_CHILD" ? 1 : 0)) warnings.push("generation");

  return warnings;
}
