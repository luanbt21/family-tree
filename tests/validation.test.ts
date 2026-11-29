import assert from "node:assert/strict";
import { test } from "node:test";
import * as v from "valibot";
import { safeRedirect } from "../src/lib/utils/redirect";
import * as schemas from "../src/lib/validation";

test("collaborator roles cannot include OWNER or made-up values", () => {
  for (const role of ["OWNER", "ROOT", ""]) {
    const input = { id: "t", memberId: "m", role };
    assert.equal(v.safeParse(schemas.updateTreeMemberSchema, input).success, false, role);
  }
});

test("relationship types are limited", () => {
  const input = { sourceId: "a", targetId: "b", type: "BANANA" };
  assert.equal(v.safeParse(schemas.createEdgeSchema, input).success, false);
});

test("marriage details can be sent with a new link", () => {
  const input = { sourceId: "a", targetId: "b", type: "SPOUSE" };
  const parsed = v.parse(schemas.createEdgeSchema, { ...input, married: "02/05/1980", order: 2 });
  assert.equal(parsed.married, "1980-05-02");
  for (const bad of [{ order: 0 }, { order: 21 }, { married: "soon" }]) {
    assert.equal(v.safeParse(schemas.createEdgeSchema, { ...input, ...bad }).success, false);
  }
});

test("profile updates tell 'unchanged' apart from 'cleared'", () => {
  const { payload } = v.parse(schemas.updateNodeSchema, {
    id: "n",
    payload: { phone: "", deathDate: null },
  });
  assert.equal(payload.phone, null);
  assert.equal(payload.deathDate, null);
  assert.equal("email" in payload, false);
});

test("redirects stay on this site", () => {
  assert.equal(safeRedirect("/trees/1?x=1"), "/trees/1?x=1");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example"]) {
    assert.equal(safeRedirect(bad), "/trees", String(bad));
  }
});
