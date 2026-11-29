import assert from "node:assert/strict";
import { test } from "node:test";
import { wouldCreateCycle } from "../src/lib/utils/relations";
import { visibleNodeIds, type Link } from "../src/lib/utils/tree-visibility";

const parent = (sourceId: string, targetId: string): Link => ({
  sourceId,
  targetId,
  type: "PARENT_CHILD",
});
const ids = ["grandpa", "dad", "uncle", "me", "kid"];
const links = [
  parent("grandpa", "dad"),
  parent("grandpa", "uncle"),
  parent("dad", "me"),
  parent("me", "kid"),
];
const visible = (filters: Parameters<typeof visibleNodeIds>[2], from = links) =>
  [...visibleNodeIds(ids, from, filters)].sort();

test("collapsing a branch keeps the person and hides their descendants", () => {
  assert.deepEqual(visible({ collapsedDescendants: ["dad"] }), ["dad", "grandpa", "uncle"]);
});

test("collapsing ancestors keeps the person", () => {
  assert.deepEqual(visible({ collapsedAncestors: ["dad"] }), ["dad", "kid", "me", "uncle"]);
});

test("hiding a person also hides those whose parents are all hidden", () => {
  assert.deepEqual(visible({ hidden: ["dad"] }), ["grandpa", "uncle"]);
});

test("focus and blood-relative filters", () => {
  assert.deepEqual(visible({ focusedRootId: "dad" }), ["dad", "kid", "me"]);
  assert.deepEqual(visible({ cognatesRootId: "uncle" }), ids.toSorted());
});

test("existing loops in the data do not recurse forever", () => {
  const looped = [...links, parent("kid", "dad"), parent("uncle", "uncle")];
  assert.deepEqual(visible({ collapsedDescendants: ["dad"] }, looped), ["dad", "grandpa", "uncle"]);
});

test("wouldCreateCycle rejects self and ancestor links only", () => {
  assert.equal(wouldCreateCycle(links, "me", "me"), true);
  assert.equal(wouldCreateCycle(links, "kid", "grandpa"), true);
  assert.equal(wouldCreateCycle(links, "uncle", "kid"), false);
});

test("people who married into a hidden branch are hidden with it", () => {
  const family: Link[] = [...links, { sourceId: "me", targetId: "wife", type: "SPOUSE" }];
  const everyone = [...ids, "wife"];
  const shown = (filters: Parameters<typeof visibleNodeIds>[2]) =>
    [...visibleNodeIds(everyone, family, filters)].sort();
  assert.deepEqual(shown({ collapsedDescendants: ["dad"] }), ["dad", "grandpa", "uncle"]);
  // Collapsing below the person they married keeps them beside that person.
  assert.ok(shown({ collapsedDescendants: ["me"] }).includes("wife"));
  assert.ok(!shown({ hidden: ["me"] }).includes("wife"));
});
