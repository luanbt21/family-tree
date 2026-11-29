import assert from "node:assert/strict";
import { test } from "node:test";
import {
  familyEvents,
  googleEventUrl,
  subscribeLinks,
  toIcs,
  type CalendarPerson,
} from "../src/lib/utils/calendar";
import { lineageOf, type Link } from "../src/lib/utils/tree-visibility";

const person = (id: string, extra: Partial<CalendarPerson> = {}): CalendarPerson => ({
  id,
  firstName: id,
  lastName: "Nguyễn",
  deceased: false,
  birthDate: null,
  deathDate: null,
  ...extra,
});
const people = [
  person("grandpa", { deceased: true, deathDate: "2024", lunarDeathDate: "10/3" }),
  person("dad", { birthDate: "1960-05-02" }),
  person("mum", { birthDate: "1962" }),
];
const marriages = [
  {
    id: "m",
    sourceId: "dad",
    targetId: "mum",
    type: "SPOUSE",
    metadata: JSON.stringify({ married: "1985-11-20" }),
  },
];
const wording = {
  memorial: (name: string, day: number, month: number) => `Giỗ ${name} ${day}/${month}`,
  birthday: (name: string) => `Sinh nhật ${name}`,
  anniversary: (names: string) => `Cưới ${names}`,
};
const options = { year: 2026, wording, treeName: "Gia phả, chi 3; Hà Nội" };

test("giỗ are listed year by year on their solar dates, after the death only", () => {
  const events = familyEvents(people, marriages, options);
  assert.equal(
    events.every((e) => !e.yearly),
    true,
  );
  const dates = events.map((e) => e.date);
  assert.ok(dates.includes("2026-04-26"), dates.join());
  // 2025 is the first anniversary of a death in 2024; there is none in 2024 itself.
  assert.ok(dates[0].startsWith("2025"), dates.join());
  assert.equal(new Set(events.map((e) => e.uid)).size, events.length);
});

test("birthdays and anniversaries are opt-in and need a full date", () => {
  const events = familyEvents(people, marriages, {
    ...options,
    birthdays: true,
    anniversaries: true,
  }).filter((e) => e.yearly);
  assert.deepEqual(
    events.map((e) => [e.date, e.title]),
    [
      ["2025-05-02", "Sinh nhật Nguyễn dad"],
      ["2025-11-20", "Cưới Nguyễn dad & Nguyễn mum"],
    ],
  );
});

test("the feed is valid iCalendar: escaped, folded at 75 bytes, CRLF", () => {
  const long = "Ông Cụ Tổ Đời Thứ Nhất ".repeat(8);
  const ics = toIcs(
    [{ uid: "u@x", date: "2026-12-31", title: long, description: "a,b;c\nd", yearly: true }],
    "Lịch",
    new Date("2026-11-29T01:02:03.456Z"),
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(line) <= 75, line);
  }
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes(`SUMMARY:${long}`));
  assert.ok(unfolded.includes("DESCRIPTION:a\\,b\\;c\\nd"));
  assert.ok(unfolded.includes("DTSTAMP:20261129T010203Z"));
  // All-day events end on the following day, across a year boundary too.
  assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101"));
  assert.ok(unfolded.includes("RRULE:FREQ=YEARLY"));
});

test("Google links carry the event and the subscription address", () => {
  const url = new URL(googleEventUrl({ date: "2026-04-26", title: "Giỗ A", description: "T" }));
  assert.equal(url.searchParams.get("dates"), "20260426/20260427");
  assert.equal(url.searchParams.get("text"), "Giỗ A");

  const links = subscribeLinks("https://example.test/calendar/t.ics?lang=vn&birthdays=1");
  assert.equal(links.webcal, "webcal://example.test/calendar/t.ics?lang=vn&birthdays=1");
  assert.equal(new URL(links.google).searchParams.get("cid"), links.webcal);
});

test("a person's line is their ancestors, descendants and spouses only", () => {
  const parent = (sourceId: string, targetId: string): Link => ({
    sourceId,
    targetId,
    type: "PARENT_CHILD",
  });
  const links: Link[] = [
    parent("g", "dad"),
    parent("g", "uncle"),
    parent("dad", "me"),
    parent("me", "kid"),
    { sourceId: "me", targetId: "wife", type: "SPOUSE" },
  ];
  assert.deepEqual([...lineageOf("me", links)].sort(), ["dad", "g", "kid", "me", "wife"]);
});
