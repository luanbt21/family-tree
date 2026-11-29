export interface Link {
  sourceId: string;
  targetId: string;
  type: string;
}

export interface VisibilityFilters {
  /** Hide everything below these people. */
  collapsedDescendants?: Iterable<string>;
  /** Hide everything above these people. */
  collapsedAncestors?: Iterable<string>;
  /** People the viewer hid by hand. */
  hidden?: Iterable<string>;
  /** Show only this person, their descendants and those people's spouses. */
  focusedRootId?: string | null;
  /** Show only this person's blood relatives. */
  cognatesRootId?: string | null;
}

export function indexRelations(links: Link[]) {
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  const spouses = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };

  for (const { sourceId, targetId, type } of links) {
    if (type === "PARENT_CHILD") {
      push(children, sourceId, targetId);
      push(parents, targetId, sourceId);
    } else if (type === "SPOUSE") {
      push(spouses, sourceId, targetId);
      push(spouses, targetId, sourceId);
    }
  }
  return { parents, children, spouses };
}

/** Everyone reachable from `startIds`, including them. Safe on data that contains loops. */
function reachable(startIds: Iterable<string>, next: Map<string, string[]>): Set<string> {
  const seen = new Set(startIds);
  // A Set iterates items added during iteration, so this walks the whole graph.
  for (const current of seen) {
    for (const neighbour of next.get(current) ?? []) seen.add(neighbour);
  }
  return seen;
}

export function visibleNodeIds(
  nodeIds: string[],
  links: Link[],
  filters: VisibilityFilters,
): Set<string> {
  const { parents, children, spouses } = indexRelations(links);
  const hidden = new Set<string>();

  const collapse = (ids: Iterable<string>, next: Map<string, string[]>) => {
    for (const id of ids) {
      for (const other of reachable([id], next)) {
        // The collapsed person stays visible so the branch can be expanded again.
        if (other !== id) hidden.add(other);
      }
    }
  };
  collapse(filters.collapsedDescendants ?? [], children);
  collapse(filters.collapsedAncestors ?? [], parents);

  // Hiding someone also hides anyone whose parents are all hidden.
  const byHand = new Set(filters.hidden ?? []);
  let changed = byHand.size > 0;
  while (changed) {
    changed = false;
    for (const id of nodeIds) {
      const own = parents.get(id);
      if (!byHand.has(id) && own && own.every((parent) => byHand.has(parent))) {
        byHand.add(id);
        changed = true;
      }
    }
  }

  // Someone who married in has no line of their own to hang from: once everyone they
  // married is out of view, they go too instead of floating among the eldest.
  const gone = (id: string) => hidden.has(id) || byHand.has(id);
  const strandedSpouses = nodeIds.filter((id) => {
    const partners = spouses.get(id);
    return !parents.has(id) && partners !== undefined && partners.every(gone);
  });
  for (const id of strandedSpouses) hidden.add(id);

  let focused: Set<string> | null = null;
  if (filters.focusedRootId) {
    const line = reachable([filters.focusedRootId], children);
    focused = new Set(line);
    for (const id of line) {
      for (const spouse of spouses.get(id) ?? []) focused.add(spouse);
    }
  }

  const cognates = filters.cognatesRootId
    ? reachable(reachable([filters.cognatesRootId], parents), children)
    : null;

  return new Set(
    nodeIds.filter(
      (id) =>
        !hidden.has(id) &&
        !byHand.has(id) &&
        (!focused || focused.has(id)) &&
        (!cognates || cognates.has(id)),
    ),
  );
}

/** A person's direct line: themselves, their ancestors and descendants, and their spouses. */
export function lineageOf(id: string, links: Link[]): Set<string> {
  const { parents, children, spouses } = indexRelations(links);
  return new Set([
    ...reachable([id], parents),
    ...reachable([id], children),
    ...(spouses.get(id) ?? []),
  ]);
}

/** How many people sit above or below someone, for the "show N more" buttons. */
export function countRelated(id: string, next: Map<string, string[]>): number {
  return reachable([id], next).size - 1;
}
