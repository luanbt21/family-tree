// Giỗ: the death anniversary, observed on the lunar day and month.
import { fullDate, yearOf } from "./dates";
import { lunarToSolar, solarToLunar } from "./lunar";

export interface MemorialPerson {
  id: string;
  firstName: string;
  lastName?: string | null;
  deceased: boolean;
  deathDate: string | null;
  lunarDeathDate?: string | null;
}

export interface Memorial {
  person: MemorialPerson;
  lunarDay: number;
  lunarMonth: number;
  /** Solar date of this occurrence, "YYYY-MM-DD". */
  date: string;
  daysAway: number;
  /** How many years since the death, when the year is known. */
  anniversary: number | null;
}

/** The lunar day to observe: the one written down, else derived from the solar date. */
export function memorialDay(person: MemorialPerson): { day: number; month: number } | null {
  if (!person.deceased) return null;
  const written = person.lunarDeathDate?.match(/^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})(?!\d)/);
  if (written) {
    const day = Number(written[1]);
    const month = Number(written[2]);
    if (day >= 1 && day <= 30 && month >= 1 && month <= 12) return { day, month };
  }
  const solar = fullDate(person.deathDate);
  if (!solar) return null;
  const lunar = solarToLunar(solar.year, solar.month, solar.day);
  return { day: lunar.day, month: lunar.month };
}

const iso = (d: { year: number; month: number; day: number }) =>
  `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function occurrence(lunarYear: number, day: number, month: number): string {
  const solar = lunarToSolar(lunarYear, month, day);
  // Some months have only 29 days; a death on the 30th is then observed on the 29th.
  if (day === 30 && solarToLunar(solar.year, solar.month, solar.day).month !== month) {
    return iso(lunarToSolar(lunarYear, month, 29));
  }
  return iso(solar);
}

/** Every giỗ in the lunar years given: the solar date differs from year to year. */
export function memorialsInYears(people: MemorialPerson[], from: number, to: number) {
  return people.flatMap((person) => {
    const memorial = memorialDay(person);
    if (!memorial) return [];
    const died = yearOf(person.deathDate);
    const result = [];
    for (let lunarYear = from; lunarYear <= to; lunarYear++) {
      // No giỗ before the death itself.
      if (died && lunarYear <= died) continue;
      result.push({
        person,
        lunarYear,
        lunarDay: memorial.day,
        lunarMonth: memorial.month,
        date: occurrence(lunarYear, memorial.day, memorial.month),
      });
    }
    return result;
  });
}

/** The next giỗ of each person falling within `withinDays` of `today`, soonest first. */
export function upcomingMemorials(
  people: MemorialPerson[],
  today: string,
  withinDays = 400,
): Memorial[] {
  const year = Number(today.slice(0, 4));
  const result: Memorial[] = [];

  for (const person of people) {
    const memorial = memorialDay(person);
    if (!memorial) continue;
    // The lunar year can lag the solar one by up to two months.
    for (let lunarYear = year - 1; lunarYear <= year + 1; lunarYear++) {
      const date = occurrence(lunarYear, memorial.day, memorial.month);
      const daysAway = daysBetween(today, date);
      if (daysAway < 0) continue;
      if (daysAway <= withinDays) {
        const died = yearOf(person.deathDate);
        result.push({
          person,
          lunarDay: memorial.day,
          lunarMonth: memorial.month,
          date,
          daysAway,
          anniversary: died && lunarYear > died ? lunarYear - died : null,
        });
      }
      break;
    }
  }
  return result.sort((a, b) => a.daysAway - b.daysAway);
}
