// Calendar dates that may be incomplete: "YYYY", "YYYY-MM" or "YYYY-MM-DD".
// They are plain strings on purpose: no time zone can move them to another day.

const ISO = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function build(year: number, month?: number, day?: number): string | null {
  if (year < 1 || year > 9999) return null;
  if (month === undefined) return pad(year, 4);
  if (month < 1 || month > 12) return null;
  if (day === undefined) return `${pad(year, 4)}-${pad(month)}`;
  const check = new Date(Date.UTC(2000, month - 1, day));
  check.setUTCFullYear(year);
  if (check.getUTCDate() !== day || check.getUTCMonth() !== month - 1) return null;
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Accepts ISO forms and the local "dd/mm/yyyy", "mm/yyyy", "yyyy". Null if invalid. */
export function parsePartialDate(input: string): string | null {
  const text = input.trim();
  const iso = text.match(ISO);
  if (iso) {
    return build(Number(iso[1]), iso[2] ? Number(iso[2]) : undefined, iso[3] ? +iso[3] : undefined);
  }
  const local = text.match(/^(?:(?:(\d{1,2})[/.-])?(\d{1,2})[/.-])?(\d{4})$/);
  if (!local) return null;
  const [, first, second, year] = local;
  if (second === undefined) return build(Number(year));
  if (first === undefined) return build(Number(year), Number(second));
  return build(Number(year), Number(second), Number(first));
}

/** "1960-05-02" -> "02/05/1960", "1960-05" -> "05/1960". Empty when unknown. */
export function formatPartialDate(value: string | null | undefined): string {
  const match = value?.match(ISO);
  if (!match) return value ?? "";
  const [, year, month, day] = match;
  return [day, month, year].filter(Boolean).join("/");
}

export function yearOf(value: string | null | undefined): number | null {
  const match = value?.match(ISO);
  return match ? Number(match[1]) : null;
}

export function fullDate(value: string | null | undefined) {
  const match = value?.match(ISO);
  if (!match?.[3]) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Sorts oldest first, with unknown dates last. */
export function compareDates(a: string | null | undefined, b: string | null | undefined) {
  return (a || "9999-99").localeCompare(b || "9999-99");
}

/** True/false when the order is certain, null when the dates cannot tell. */
export function isBornBefore(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return null;
  const length = Math.min(a.length, b.length);
  const [left, right] = [a.slice(0, length), b.slice(0, length)];
  return left === right ? null : left < right;
}

/** Today in Vietnam, which is the calendar the memorial days follow. */
export function todayInVietnam(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}
