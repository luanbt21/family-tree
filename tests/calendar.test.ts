import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPartialDate, isBornBefore, parsePartialDate } from "../src/lib/utils/dates";
import { lunarToSolar, solarToLunar } from "../src/lib/utils/lunar";
import { memorialDay, upcomingMemorials } from "../src/lib/utils/memorials";

test("partial dates accept year, month and full forms only", () => {
  assert.equal(parsePartialDate("1890"), "1890");
  assert.equal(parsePartialDate("5/1960"), "1960-05");
  assert.equal(parsePartialDate("02/05/1960"), "1960-05-02");
  assert.equal(parsePartialDate("1960-05-02"), "1960-05-02");
  for (const bad of ["31/02/1960", "13/1960", "abc", "60", ""]) {
    assert.equal(parsePartialDate(bad), null, bad);
  }
  assert.equal(formatPartialDate("1960-05"), "05/1960");
  assert.equal(isBornBefore("1960", "1961-02"), true);
  assert.equal(isBornBefore("1960", "1960-02"), null);
  assert.equal(isBornBefore(null, "1960"), null);
});

// Published Vietnamese calendar dates. 1985 is the year Tết differed from China's.
const known: [string, number, number, number][] = [
  ["1985-01-21", 1985, 1, 1],
  ["2024-02-10", 2024, 1, 1],
  ["2025-01-29", 2025, 1, 1],
  ["2026-02-17", 2026, 1, 1],
  ["2027-02-06", 2027, 1, 1],
  ["2025-04-07", 2025, 3, 10],
  ["2026-04-26", 2026, 3, 10],
  ["2025-10-06", 2025, 8, 15],
];

test("lunar conversion matches known dates both ways", () => {
  for (const [solar, year, month, day] of known) {
    const [y, m, d] = solar.split("-").map(Number);
    assert.deepEqual(solarToLunar(y, m, d), { year, month, day, leap: false }, solar);
    assert.deepEqual(lunarToSolar(year, month, day), { year: y, month: m, day: d }, solar);
  }
  // 2025 has a leap sixth month starting 25 July.
  assert.deepEqual(solarToLunar(2025, 7, 25), { year: 2025, month: 6, day: 1, leap: true });
});

const grandpa = {
  id: "a",
  firstName: "A",
  deceased: true,
  deathDate: null,
  lunarDeathDate: "10/03/Kỷ Mão",
};

test("giỗ uses the written lunar day, else converts the solar date", () => {
  assert.deepEqual(memorialDay(grandpa), { day: 10, month: 3 });
  assert.deepEqual(memorialDay({ ...grandpa, lunarDeathDate: null, deathDate: "2025-10-06" }), {
    day: 15,
    month: 8,
  });
  assert.equal(memorialDay({ ...grandpa, lunarDeathDate: null, deathDate: "1990" }), null);
  assert.equal(memorialDay({ ...grandpa, deceased: false }), null);
});

test("upcoming giỗ gives the next occurrence only", () => {
  const [next, ...rest] = upcomingMemorials([grandpa], "2026-04-19");
  assert.equal(next.date, "2026-04-26");
  assert.equal(next.daysAway, 7);
  assert.equal(rest.length, 0);
  assert.equal(upcomingMemorials([grandpa], "2026-04-27")[0].date.slice(0, 4), "2027");
});
