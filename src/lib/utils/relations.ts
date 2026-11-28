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
