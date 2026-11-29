import { indexRelations, type Link } from "./tree-visibility";

/**
 * How many generations each person in `start`'s connected family is below `start`.
 * Spouses share a generation; children are one below.
 */
function relativeDepths(
  start: string,
  { parents, children, spouses }: ReturnType<typeof indexRelations>,
): Map<string, number> {
  const depth = new Map<string, number>([[start, 0]]);
  const queue = [start];
  for (const current of queue) {
    const level = depth.get(current)!;
    const visit = (others: string[] | undefined, next: number) => {
      for (const other of others ?? []) {
        if (depth.has(other)) continue;
        depth.set(other, next);
        queue.push(other);
      }
    };
    visit(spouses.get(current), level);
    visit(children.get(current), level + 1);
    visit(parents.get(current), level - 1);
  }
  return depth;
}

/** Generations from `fromId` down to `toId`, or null if they are not connected. */
export function generationOffset(links: Link[], fromId: string, toId: string): number | null {
  return relativeDepths(fromId, indexRelations(links)).get(toId) ?? null;
}

/** Generation number (đời) of each person, 1 being the oldest line in their family. */
export function generationNumbers(ids: string[], links: Link[]): Map<string, number> {
  const relations = indexRelations(links);
  const result = new Map<string, number>();

  for (const start of ids) {
    if (result.has(start)) continue;
    // Walk one connected family, relative to the starting person.
    const depth = relativeDepths(start, relations);
    const top = Math.min(...depth.values());
    for (const [id, level] of depth) result.set(id, level - top + 1);
  }
  return result;
}
