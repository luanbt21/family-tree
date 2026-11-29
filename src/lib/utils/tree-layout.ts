// Places a family on a plane.
//
// A "family group" is a person with their spouses, plus the groups of their children.
// Subtrees are packed row by row against each other's outlines, so a short branch can
// tuck in beside a long one instead of reserving a full-width column.
//
// All geometry is computed along two axes and mapped to x/y at the end:
//   b (breadth) runs along a generation, d (depth) runs from elders to descendants.
import { compareDates } from "./dates";
import { generationNumbers } from "./generations";

export interface TreeLayoutNode {
  id: string;
  firstName: string;
  lastName: string | null;
  gender: "MALE" | "FEMALE";
  birthDate: string | null;
  deathDate: string | null;
  deceased?: boolean;
  lunarBirthDate?: string | null;
  lunarDeathDate?: string | null;
  phone?: string | null;
  email?: string | null;
  major?: string | null;
  jobPosition?: string | null;
}

export interface TreeLayoutEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: "PARENT_CHILD" | "SPOUSE";
  order: number | null;
  metadata?: string | null;
}

export type Orientation = "down" | "right";

export interface RenderNode {
  id: string;
  data: TreeLayoutNode;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
}

export interface RenderEdge {
  id: string;
  path: string; // SVG path command (d attribute)
  type: "PARENT_CHILD" | "SPOUSE";
  /** The parents (or one spouse) this line starts from, for highlighting. */
  from: string[];
  to: string;
}

export const METRICS = {
  down: { breadth: 160, depth: 148, spouseGap: 28, siblingGap: 36, familyGap: 80, levelGap: 88 },
  right: { breadth: 76, depth: 232, spouseGap: 18, siblingGap: 22, familyGap: 56, levelGap: 92 },
} as const;

const UNDERPASS = 16;
const CORNER = 8;
// Offsets of the shared "bus" lines, so unrelated families do not run along one another.
const LANES = [0, -12, 12, -24, 24];

type Row = { min: number; max: number };
type Outline = Map<number, Row>;

interface Block {
  ids: string[];
  outline: Outline;
  /** Where the line from this block's own parents arrives. */
  anchor: number;
}

type Point = [b: number, d: number];

export function computeTreeLayout(
  nodes: TreeLayoutNode[],
  edges: TreeLayoutEdge[],
  orientation: Orientation = "down",
): { renderNodes: RenderNode[]; renderEdges: RenderEdge[] } {
  const size = METRICS[orientation];
  const pitch = size.depth + size.levelGap;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const known = edges.filter((e) => nodeMap.has(e.sourceId) && nodeMap.has(e.targetId));
  const byBirth = (a: string, b: string) =>
    compareDates(nodeMap.get(a)?.birthDate, nodeMap.get(b)?.birthDate);

  const spousesOf = new Map<string, string[]>();
  const childrenOf = new Map<string, string[]>();
  const parentsOf = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (!list) map.set(key, [value]);
    else if (!list.includes(value)) list.push(value);
  };
  const marriageOrder = new Map<string, number>();

  for (const edge of known) {
    const { sourceId, targetId } = edge;
    if (edge.type === "SPOUSE") {
      add(spousesOf, sourceId, targetId);
      add(spousesOf, targetId, sourceId);
      if (edge.order != null) {
        marriageOrder.set(sourceId + targetId, edge.order);
        marriageOrder.set(targetId + sourceId, edge.order);
      }
    } else {
      add(childrenOf, sourceId, targetId);
      add(parentsOf, targetId, sourceId);
    }
  }
  // Wives and husbands go in marriage order when it is recorded, else oldest first.
  for (const [id, spouses] of spousesOf) {
    spouses.sort(
      (a, b) =>
        (marriageOrder.get(id + a) ?? 99) - (marriageOrder.get(id + b) ?? 99) || byBirth(a, b),
    );
  }

  const generation = generationNumbers(
    nodes.map((n) => n.id),
    known,
  );
  const rowOf = (id: string) => generation.get(id)! - 1;

  // ---- Group people into families, each person exactly once.
  interface Group {
    members: string[];
    children: Group[];
  }
  const placed = new Set<string>();

  function buildGroup(primary: string): Group | null {
    if (placed.has(primary)) return null;
    const members = [primary];
    placed.add(primary);
    for (const spouse of spousesOf.get(primary) ?? []) {
      if (placed.has(spouse)) continue;
      members.push(spouse);
      placed.add(spouse);
    }

    // Children stay in the order of their other parent, then by age, to avoid crossings.
    const rank = (child: string) => {
      const other = (parentsOf.get(child) ?? []).find((p) => p !== primary && members.includes(p));
      return other ? members.indexOf(other) : 0;
    };
    const kids = [...new Set(members.flatMap((id) => childrenOf.get(id) ?? []))].sort(
      (a, b) => rank(a) - rank(b) || byBirth(a, b),
    );
    return { members, children: kids.flatMap((kid) => buildGroup(kid) ?? []) };
  }

  // Roots start a line. Someone who married into a family that has parents is not one:
  // they are placed beside their spouse.
  const hasParents = (id: string) => (parentsOf.get(id)?.length ?? 0) > 0;
  const ids = nodes.map((n) => n.id).sort(byBirth);
  const roots = [
    ...ids.filter((id) => !hasParents(id) && !(spousesOf.get(id) ?? []).some(hasParents)),
    // Anyone left over (for example in looped data) still gets a place.
    ...ids,
  ].flatMap((id) => buildGroup(id) ?? []);

  // ---- Pack the blocks.
  const position = new Map<string, number>(); // person -> leading edge along b

  function shift(block: Block, delta: number) {
    for (const id of block.ids) position.set(id, position.get(id)! + delta);
    for (const row of block.outline.values()) {
      row.min += delta;
      row.max += delta;
    }
    block.anchor += delta;
  }

  function widen(outline: Outline, row: number, min: number, max: number) {
    const found = outline.get(row);
    if (!found) outline.set(row, { min, max });
    else {
      found.min = Math.min(found.min, min);
      found.max = Math.max(found.max, max);
    }
  }

  /** Sets blocks side by side, each as close to the ones before as its rows allow. */
  function pack(blocks: Block[], gap: number): Outline {
    const total: Outline = new Map();
    let previousAnchor = -Infinity;
    for (const block of blocks) {
      let delta = -Infinity;
      for (const [row, { min }] of block.outline) {
        const taken = total.get(row);
        if (taken) delta = Math.max(delta, taken.max + gap - min);
      }
      if (delta === -Infinity) delta = 0;
      // Keep birth order even when two branches share no row.
      delta = Math.max(delta, previousAnchor + size.breadth + gap - block.anchor);
      shift(block, delta);
      for (const [row, { min, max }] of block.outline) widen(total, row, min, max);
      previousAnchor = block.anchor;
    }
    return total;
  }

  function layoutGroup(group: Group): Block {
    const children = group.children.map(layoutGroup);
    const outline = pack(children, size.siblingGap);
    const width = group.members.length * size.breadth + (group.members.length - 1) * size.spouseGap;

    let start = 0;
    if (children.length > 0) {
      const centre = (children[0].anchor + children[children.length - 1].anchor) / 2;
      start = centre - width / 2;
    }
    group.members.forEach((id, i) => {
      const at = start + i * (size.breadth + size.spouseGap);
      position.set(id, at);
      widen(outline, rowOf(id), at, at + size.breadth);
    });

    return {
      ids: [...group.members, ...children.flatMap((c) => c.ids)],
      outline,
      anchor: start + size.breadth / 2,
    };
  }

  pack(roots.map(layoutGroup), size.familyGap);
  const lowest = Math.min(...position.values(), Infinity);
  for (const [id, at] of position) position.set(id, at - lowest);

  // ---- Cards.
  const toXY = ([b, d]: Point): Point => (orientation === "down" ? [b, d] : [d, b]);

  const renderNodes: RenderNode[] = nodes.map((data) => {
    const [x, y] = toXY([position.get(data.id)!, rowOf(data.id) * pitch]);
    return {
      id: data.id,
      data,
      x,
      y,
      width: orientation === "down" ? size.breadth : size.depth,
      height: orientation === "down" ? size.depth : size.breadth,
      generation: generation.get(data.id)!,
    };
  });

  // ---- Lines.
  const top = (id: string) => rowOf(id) * pitch;
  const centre = (id: string) => position.get(id)! + size.breadth / 2;
  const adjacent = (left: string, right: string) =>
    top(left) === top(right) &&
    position.get(right)! - position.get(left)! <= size.breadth + size.spouseGap + 1;
  const inOrder = (a: string, b: string): [string, string] =>
    position.get(a)! <= position.get(b)! ? [a, b] : [b, a];

  /** A right-angled line with slightly rounded corners. */
  function path(points: Point[]) {
    const pts = points.map(toXY);
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1];
      const [x, y] = pts[i];
      const [nx, ny] = pts[i + 1];
      const before = Math.hypot(x - px, y - py);
      const after = Math.hypot(nx - x, ny - y);
      const r = Math.min(CORNER, before / 2, after / 2);
      if (r === 0) continue;
      d += ` L ${x - ((x - px) / before) * r} ${y - ((y - py) / before) * r}`;
      d += ` Q ${x} ${y} ${x + ((nx - x) / after) * r} ${y + ((ny - y) / after) * r}`;
    }
    const [lx, ly] = pts[pts.length - 1];
    return `${d} L ${lx} ${ly}`;
  }

  const renderEdges: RenderEdge[] = [];
  const married = new Set<string>();

  for (const edge of known) {
    if (edge.type !== "SPOUSE") continue;
    const [left, right] = inOrder(edge.sourceId, edge.targetId);
    const key = `${left}|${right}`;
    if (married.has(key)) continue;
    married.add(key);

    const middle = size.depth / 2;
    const below = Math.max(top(left), top(right)) + size.depth + UNDERPASS;
    renderEdges.push({
      id: edge.id,
      type: "SPOUSE",
      from: [left],
      to: right,
      path: adjacent(left, right)
        ? path([
            [position.get(left)! + size.breadth, top(left) + middle],
            [position.get(right)!, top(right) + middle],
          ])
        : path([
            [centre(left), top(left) + size.depth],
            [centre(left), below],
            [centre(right), below],
            [centre(right), top(right) + size.depth],
          ]),
    });
  }

  // One "union" per distinct set of parents: its children share a bus line.
  const unions = new Map<string, { parents: string[]; children: string[] }>();
  for (const [child, parents] of parentsOf) {
    const key = [...parents].sort().join("|");
    const union = unions.get(key) ?? { parents, children: [] };
    union.children.push(child);
    unions.set(key, union);
  }

  const drawn = [...unions.values()].map(({ parents, children }) => {
    let start: Point;
    if (parents.length > 1) {
      const [left, right] = inOrder(parents[0], parents[1]);
      const between = (position.get(left)! + size.breadth + position.get(right)!) / 2;
      start = adjacent(left, right)
        ? [between, top(left) + size.depth / 2]
        : [centre(right), top(right) + size.depth + UNDERPASS];
    } else {
      start = [centre(parents[0]), top(parents[0]) + size.depth];
    }
    const reach = [start[0], ...children.map(centre)];
    return {
      parents,
      children,
      start,
      row: Math.min(...children.map(rowOf)),
      min: Math.min(...reach),
      max: Math.max(...reach),
    };
  });

  const laneEnds = new Map<number, number[]>(); // row -> furthest b used per lane
  for (const union of drawn.sort((a, b) => a.row - b.row || a.min - b.min)) {
    const ends = laneEnds.get(union.row) ?? [];
    laneEnds.set(union.row, ends);
    let lane = ends.findIndex((end) => end < union.min - 8);
    if (lane === -1) lane = ends.length;
    ends[lane] = union.max;
    const offset = LANES[lane % LANES.length];

    for (const child of union.children) {
      const bus = top(child) - size.levelGap / 2 + offset;
      renderEdges.push({
        id: `${union.parents.join("+")}>${child}`,
        type: "PARENT_CHILD",
        from: union.parents,
        to: child,
        path: path([
          union.start,
          [union.start[0], bus],
          [centre(child), bus],
          [centre(child), top(child)],
        ]),
      });
    }
  }

  return { renderNodes, renderEdges };
}
