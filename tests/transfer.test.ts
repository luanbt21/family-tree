import assert from "node:assert/strict";
import { test } from "node:test";
import * as v from "valibot";
import { treeToSvg } from "../src/lib/utils/svg-export";
import {
  fromCsv,
  fromGedcom,
  toCsv,
  toGedcom,
  type TransferData,
  type TransferPerson,
} from "../src/lib/utils/transfer";
import { computeTreeLayout } from "../src/lib/utils/tree-layout";
import * as schemas from "../src/lib/validation";

const person = (ref: string, extra: Partial<TransferPerson>): TransferPerson => ({
  ref,
  firstName: ref,
  lastName: "Nguyễn",
  gender: "MALE",
  birthDate: null,
  deathDate: null,
  deceased: false,
  lunarDeathDate: null,
  burialPlace: null,
  biography: null,
  ...extra,
});

const data: Pick<TransferData, "people" | "links"> = {
  people: [
    person("a", { birthDate: "1930", deathDate: "1999-03-02", deceased: true }),
    person("b", { gender: "FEMALE", birthDate: "1932-05", biography: 'Says "hi",\nthen leaves' }),
    person("c", { birthDate: "1955-12-31", deceased: true, burialPlace: "Hà Nội" }),
  ],
  links: [
    { sourceRef: "a", targetRef: "b", type: "SPOUSE" },
    { sourceRef: "a", targetRef: "c", type: "PARENT_CHILD" },
    { sourceRef: "b", targetRef: "c", type: "PARENT_CHILD" },
  ],
};

const shape = (result: Pick<TransferData, "people" | "links">) => {
  const name = new Map(result.people.map((p) => [p.ref, p.firstName]));
  return {
    people: result.people.map(({ ref: _ref, lunarDeathDate: _lunar, ...p }) => p),
    links: result.links
      .map((l) => `${name.get(l.sourceRef)} ${l.type} ${name.get(l.targetRef)}`)
      .sort(),
  };
};

for (const [format, write, read] of [
  ["CSV", toCsv, fromCsv],
  ["GEDCOM", toGedcom, fromGedcom],
] as const) {
  test(`${format} keeps people, dates and relationships through a round trip`, () => {
    const result = read(write(data));
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(shape(result), shape(data));
  });
}

test("CSV cells cannot run as spreadsheet formulas", () => {
  const csv = toCsv({ people: [person("x", { firstName: "=HYPERLINK(1)" })], links: [] });
  assert.ok(csv.includes("'=HYPERLINK(1)"));
  assert.equal(fromCsv(csv).people[0].firstName, "=HYPERLINK(1)");
});

test("a semicolon CSV from Excel is read, and bad rows are reported", () => {
  const result = fromCsv("first_name;gender;birth_date;parent_ids\nAn;nam;31/02/1960;zz\n;nữ;;");
  assert.equal(result.people.length, 1);
  assert.equal(result.people[0].birthDate, null);
  assert.equal(result.warnings.length, 3);
});

test("what the importers produce passes server validation", () => {
  const parsed = fromCsv(toCsv(data));
  const input = { treeId: "t", people: parsed.people, links: parsed.links };
  assert.equal(v.safeParse(schemas.importSchema, input).success, true);
});

test("names are escaped in the exported picture", () => {
  const layout = computeTreeLayout(
    [{ ...person("a", { firstName: "<script>x</script>", lastName: null }), id: "a" }],
    [],
  );
  const svg = treeToSvg(layout, "<b>");
  assert.ok(!svg.includes("<script>") && !svg.includes("<b>"));
});
