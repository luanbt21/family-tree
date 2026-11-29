import assert from "node:assert/strict";
import { test } from "node:test";
import { generationNumbers } from "../src/lib/utils/generations";
import {
  computeTreeLayout,
  type TreeLayoutEdge,
  type TreeLayoutNode,
} from "../src/lib/utils/tree-layout";

const nodes: TreeLayoutNode[] = [];
const edges: TreeLayoutEdge[] = [];
const person = (id: string, birthDate: string | null = null) =>
  nodes.push({ id, firstName: id, lastName: null, gender: "MALE", birthDate, deathDate: null });
const link = (
  sourceId: string,
  targetId: string,
  type: TreeLayoutEdge["type"],
  order: number | null = null,
) => edges.push({ id: `${sourceId}-${targetId}`, sourceId, targetId, type, order });

// Ten generations; each head has three wives and two children.
let head = "g0";
person(head, "1700");
for (let generation = 1; generation <= 10; generation++) {
  for (const wife of [3, 1, 2]) {
    person(`${head}w${wife}`);
    link(head, `${head}w${wife}`, "SPOUSE", wife);
  }
  const next = `g${generation}`;
  person(next, String(1700 + generation * 25));
  person(`${next}b`);
  link(head, next, "PARENT_CHILD");
  link(`${head}w3`, next, "PARENT_CHILD");
  link(head, `${next}b`, "PARENT_CHILD");
  head = next;
}
// A married-in spouse born long before the family must not start a line of their own.
person("elder", "1600");
link("g5", "elder", "SPOUSE");

const layout = computeTreeLayout(nodes, edges);
const at = (id: string) => layout.renderNodes.find((n) => n.id === id)!;

test("every person is placed once and no cards overlap", () => {
  assert.equal(layout.renderNodes.length, nodes.length);
  const boxes = layout.renderNodes;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = Math.abs(a.x - b.x) < a.width && Math.abs(a.y - b.y) < a.height;
      assert.equal(overlap, false, `${a.id} overlaps ${b.id}`);
    }
  }
});

test("spouses share a row, in marriage order", () => {
  assert.equal(at("g0").y, at("g0w1").y);
  assert.ok(at("g0w1").x < at("g0w2").x && at("g0w2").x < at("g0w3").x);
  assert.equal(at("elder").y, at("g5").y);
});

test("generation numbers count down the line", () => {
  const numbers = generationNumbers(
    nodes.map((n) => n.id),
    edges,
  );
  assert.equal(numbers.get("g0"), 1);
  assert.equal(numbers.get("g10"), 11);
  assert.equal(numbers.get("elder"), 6);
});

const overlaps = (boxes: typeof layout.renderNodes) =>
  boxes.filter((a, i) =>
    boxes.some((b, j) => j > i && Math.abs(a.x - b.x) < a.width && Math.abs(a.y - b.y) < a.height),
  );

test("left to right swaps the axes and still avoids overlaps", () => {
  const sideways = computeTreeLayout(nodes, edges, "right");
  assert.equal(overlaps(sideways.renderNodes).length, 0);
  const x = (id: string) => sideways.renderNodes.find((n) => n.id === id)!.x;
  assert.ok(x("g0") < x("g1") && x("g1") < x("g2"));
});

const family = () => {
  const people: TreeLayoutNode[] = ["dad", "mum", "a", "b", "c", "a1", "a2", "a3"].map((id, i) => ({
    id,
    firstName: id,
    lastName: null,
    gender: "MALE",
    birthDate: String(1900 + i),
    deathDate: null,
  }));
  const parent = (sourceId: string, targetId: string): TreeLayoutEdge => ({
    id: `${sourceId}-${targetId}`,
    sourceId,
    targetId,
    type: "PARENT_CHILD",
    order: null,
  });
  return computeTreeLayout(people, [
    { id: "m", sourceId: "dad", targetId: "mum", type: "SPOUSE", order: null },
    ...["a", "b", "c"].flatMap((kid) => [parent("dad", kid), parent("mum", kid)]),
    ...["a1", "a2", "a3"].map((kid) => parent("a", kid)),
  ]);
};

test("parents sit over their children and share one line to them", () => {
  const { renderNodes, renderEdges } = family();
  const middle = (id: string) => {
    const node = renderNodes.find((n) => n.id === id)!;
    return node.x + node.width / 2;
  };
  assert.ok(Math.abs((middle("dad") + middle("mum")) / 2 - (middle("a") + middle("c")) / 2) < 100);
  assert.ok(Math.abs(middle("a") - (middle("a1") + middle("a3")) / 2) < 1);
  // Three children of the couple: three lines from the same starting point.
  const starts = renderEdges.filter((e) => e.from.length === 2).map((e) => e.path.split(" L ")[0]);
  assert.equal(starts.length, 3);
  assert.equal(new Set(starts).size, 1);
});

test("a wide branch does not push its childless siblings apart", () => {
  const { renderNodes } = family();
  const at = (id: string) => renderNodes.find((n) => n.id === id)!;
  // b and c have no children, so they sit together although a's children spread wide.
  assert.equal(at("c").x - at("b").x, at("b").width + 36);
});
