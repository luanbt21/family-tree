import assert from "node:assert/strict";
import { test } from "node:test";
import { linkError, linkWarnings, toEdge } from "../src/lib/utils/relations";
import { matchesSearch } from "../src/lib/utils/search";
import type { Link } from "../src/lib/utils/tree-visibility";

const parent = (sourceId: string, targetId: string): Link => ({
  sourceId,
  targetId,
  type: "PARENT_CHILD",
});
const spouse = (sourceId: string, targetId: string): Link => ({
  sourceId,
  targetId,
  type: "SPOUSE",
});

type Gender = "MALE" | "FEMALE";
const person = (gender: Gender, birthDate: string | null = null) => ({ gender, birthDate });
const people = new Map([
  ["grandpa", person("MALE", "1930")],
  ["dad", person("MALE", "1955")],
  ["mum", person("FEMALE", "1957")],
  ["me", person("MALE", "1980")],
  ["sister", person("FEMALE", "1982")],
  ["stranger", person("MALE")],
  ["child", person("FEMALE", "1985")],
]);
const links = [
  parent("grandpa", "dad"),
  parent("dad", "me"),
  parent("mum", "me"),
  spouse("dad", "mum"),
  parent("dad", "sister"),
];

test("the kind is read from the selected person's side", () => {
  assert.deepEqual(toEdge("PARENT", "me", "x"), parent("x", "me"));
  assert.deepEqual(toEdge("CHILD", "me", "x"), parent("me", "x"));
  assert.deepEqual(toEdge("SPOUSE", "me", "x"), spouse("me", "x"));
});

test("clear errors are refused", () => {
  const error = (edge: Parameters<typeof linkError>[2]) => linkError(people, links, edge);
  assert.equal(error(toEdge("SPOUSE", "me", "me")), "self");
  assert.equal(error(toEdge("PARENT", "me", "dad")), "duplicate");
  assert.equal(error(toEdge("SPOUSE", "mum", "dad")), "duplicate");
  assert.equal(error(toEdge("CHILD", "me", "dad")), "reversed");
  assert.equal(error(toEdge("SPOUSE", "me", "dad")), "parent-and-spouse");
  assert.equal(error(toEdge("CHILD", "dad", "mum")), "parent-and-spouse");
  assert.equal(error(toEdge("CHILD", "me", "grandpa")), "cycle");
  assert.equal(error(toEdge("PARENT", "me", "stranger")), "two-parents");
  assert.equal(error(toEdge("PARENT", "sister", "mum")), null);
});

test("deleted people free a parent's place but still count for loops", () => {
  const living = new Map(people);
  living.delete("mum");
  living.delete("dad");
  assert.equal(linkError(living, links, toEdge("PARENT", "me", "stranger")), null);
  assert.equal(linkError(living, links, toEdge("CHILD", "me", "grandpa")), "cycle");
});

test("unusual links warn without being refused", () => {
  const warnings = (edge: Parameters<typeof linkWarnings>[2]) => linkWarnings(people, links, edge);
  assert.deepEqual(warnings(toEdge("PARENT", "sister", "mum")), []);
  assert.deepEqual(warnings(toEdge("CHILD", "stranger", "child")), []);
  // Born three years after the "child".
  assert.deepEqual(warnings(toEdge("CHILD", "child", "me")).includes("age-gap"), true);
  assert.deepEqual(warnings(toEdge("PARENT", "sister", "stranger")), ["same-gender-parent"]);
  assert.deepEqual(warnings(toEdge("SPOUSE", "grandpa", "sister")), ["generation"]);
});

test("a small age gap warns", () => {
  assert.deepEqual(linkWarnings(people, [], toEdge("CHILD", "me", "child")), ["age-gap"]);
});

test("names are found without accents or in any word order", () => {
  assert.equal(matchesSearch("Nguyễn Văn Dũng", "nguyen dung"), true);
  assert.equal(matchesSearch("Đỗ Thị Đào", "do dao"), true);
  assert.equal(matchesSearch("Nguyễn Văn Dũng", "DŨNG"), true);
  assert.equal(matchesSearch("Nguyễn Văn Dũng", "tran"), false);
  assert.equal(matchesSearch("Nguyễn Văn Dũng", ""), true);
  // Only the start of a word counts: "an" is not found inside "Văn".
  assert.equal(matchesSearch("Nguyễn Văn Dũng", "an"), false);
  assert.equal(matchesSearch("Nguyễn Văn An", "nguy an"), true);
});
