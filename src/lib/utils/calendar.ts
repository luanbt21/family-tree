// Family events as an iCalendar (RFC 5545) feed and as Google Calendar links.
import { fullDate } from "./dates";
import { memorialsInYears, type MemorialPerson } from "./memorials";
import { fullName, marriageDetails } from "./person";

export interface CalendarPerson extends MemorialPerson {
  birthDate: string | null;
}

export interface CalendarMarriage {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  metadata?: string | null;
}

export interface CalendarEvent {
  uid: string;
  /** All-day event on this date, "YYYY-MM-DD". */
  date: string;
  title: string;
  description: string;
  yearly: boolean;
}

export interface EventWording {
  memorial: (name: string, lunarDay: number, lunarMonth: number) => string;
  birthday: (name: string) => string;
  anniversary: (names: string) => string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function familyEvents(
  people: CalendarPerson[],
  marriages: CalendarMarriage[],
  options: {
    /** The solar year it is now; giỗ are listed from the year before to five ahead. */
    year: number;
    wording: EventWording;
    treeName: string;
    birthdays?: boolean;
    anniversaries?: boolean;
  },
): CalendarEvent[] {
  const { year, wording, treeName } = options;
  const byId = new Map(people.map((p) => [p.id, p]));
  // A yearly event starts last year, so this year's occurrence is always included.
  const yearly = (month: number, day: number) => `${year - 1}-${pad(month)}-${pad(day)}`;

  const events: CalendarEvent[] = memorialsInYears(people, year - 1, year + 5).map((m) => ({
    uid: `memorial-${m.person.id}-${m.lunarYear}@giaphaviet`,
    date: m.date,
    title: wording.memorial(fullName(m.person), m.lunarDay, m.lunarMonth),
    description: treeName,
    yearly: false,
  }));

  if (options.birthdays) {
    for (const person of people) {
      const born = !person.deceased && fullDate(person.birthDate);
      if (!born) continue;
      events.push({
        uid: `birthday-${person.id}@giaphaviet`,
        date: yearly(born.month, born.day),
        title: wording.birthday(fullName(person)),
        description: treeName,
        yearly: true,
      });
    }
  }

  if (options.anniversaries) {
    for (const edge of marriages) {
      if (edge.type !== "SPOUSE") continue;
      const details = marriageDetails(edge.metadata);
      const married = !details.divorced && fullDate(details.married);
      const couple = [byId.get(edge.sourceId), byId.get(edge.targetId)];
      if (!married || !couple[0] || !couple[1] || couple.some((p) => p!.deceased)) continue;
      events.push({
        uid: `anniversary-${edge.id}@giaphaviet`,
        date: yearly(married.month, married.day),
        title: wording.anniversary(couple.map((p) => fullName(p!)).join(" & ")),
        description: treeName,
        yearly: true,
      });
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid));
}

const compact = (date: string) => date.replaceAll("-", "");

function dayAfter(date: string) {
  return new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
}

const escapeText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const encoder = new TextEncoder();

/** Lines may be at most 75 bytes; longer ones continue after a space. */
function fold(line: string) {
  let out = "";
  let size = 0;
  // Iterating by character keeps multi-byte Vietnamese letters whole.
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

export function toIcs(events: CalendarEvent[], name: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GiaPhaViet//Family events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:P1D",
    "X-PUBLISHED-TTL:P1D",
  ];
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(dayAfter(event.date))}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      "TRANSP:TRANSPARENT",
      ...(event.yearly ? ["RRULE:FREQ=YEARLY"] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(event.title)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** Opens Google Calendar with one event filled in, ready to save. */
export function googleEventUrl(event: Pick<CalendarEvent, "date" | "title" | "description">) {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${compact(event.date)}/${compact(dayAfter(event.date))}`,
    details: event.description,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** Links that subscribe a calendar app to the feed, so later changes arrive by themselves. */
export function subscribeLinks(feedUrl: string) {
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  return {
    webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
  };
}
