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
