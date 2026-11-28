import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateKinship } from "../src/lib/utils/kinship";
import type { TreeLayoutEdge, TreeLayoutNode } from "../src/lib/utils/tree-layout";

const person = (id: string, gender: "MALE" | "FEMALE", year: number): TreeLayoutNode => ({
  id,
  gender,
  firstName: id,
  lastName: null,
  birthDate: year ? String(year) : null,
  deathDate: null,
});
const parentOf = (sourceId: string, targetId: string): TreeLayoutEdge => ({
  id: `${sourceId}>${targetId}`,
  sourceId,
  targetId,
  type: "PARENT_CHILD",
  order: null,
});
const married = (sourceId: string, targetId: string): TreeLayoutEdge => ({
  id: `${sourceId}=${targetId}`,
  sourceId,
  targetId,
  type: "SPOUSE",
  order: null,
});

const people = [
  person("dad", "MALE", 1960),
  person("mum", "FEMALE", 1962),
  person("me", "MALE", 1990),
  person("sis", "FEMALE", 1988),
  person("sisHusband", "MALE", 1995),
  person("wife", "FEMALE", 1991),
  person("wifeDad", "MALE", 1960),
  person("wifeBrother", "MALE", 1985),
  person("kid", "MALE", 2015),
  person("kidWife", "FEMALE", 2016),
];
const links = [
  married("dad", "mum"),
  parentOf("dad", "me"),
  parentOf("mum", "me"),
  parentOf("dad", "sis"),
  parentOf("mum", "sis"),
  married("sis", "sisHusband"),
  married("me", "wife"),
  parentOf("wifeDad", "wife"),
  parentOf("wifeDad", "wifeBrother"),
  parentOf("me", "kid"),
  married("kid", "kidWife"),
];

const cases: [string, string, string, string][] = [
  ["me", "mum", "Mother", "Mẹ"],
  ["me", "wifeDad", "Father-in-law", "Bố vợ"],
  ["me", "kidWife", "Daughter-in-law", "Con dâu"],
  // Seniority follows the sibling (older sister), not her younger husband.
  ["me", "sisHusband", "Brother-in-law", "Anh rể"],
  ["me", "wifeBrother", "Brother-in-law", "Anh vợ"],
  ["wife", "kid", "Stepson", "Con trai riêng của vợ/chồng"],
];

for (const [from, to, en, vi] of cases) {
  test(`${from} -> ${to} is ${en}`, () => {
    const result = calculateKinship(from, to, people, links);
    assert.equal(result.termEn, en);
    assert.equal(result.termVi, vi);
  });
}

test("southern wording, gendered overrides and unknown birth years", () => {
  assert.equal(calculateKinship("me", "mum", people, links, [], "south").termVi, "Má");
  const custom = [
    { pathKey: "PARENT", term: "Thầy" },
    { pathKey: "PARENT:FEMALE", term: "U" },
  ];
  assert.equal(calculateKinship("me", "mum", people, links, custom).termVi, "U");
  assert.equal(calculateKinship("me", "dad", people, links, custom).termVi, "Thầy");

  const unknown = [...people, person("baby", "MALE", 0)];
  const siblings = [...links, parentOf("dad", "baby")];
  assert.equal(calculateKinship("me", "baby", unknown, siblings).termVi, "Anh/Em trai");
});
