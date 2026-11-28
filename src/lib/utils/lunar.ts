// Vietnamese lunar calendar (UTC+7), after Ho Ngoc Duc's published algorithm.
const TIME_ZONE = 7;
const int = Math.floor;
const RAD = Math.PI / 180;
const SYNODIC = 29.530588853;
const EPOCH = 2415021.076998695;

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  leap: boolean;
}

function julianDay(day: number, month: number, year: number): number {
  const a = int((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + int((153 * m + 2) / 5) + 365 * y + int(y / 4) - int(y / 100) + int(y / 400) - 32045;
}

function fromJulianDay(jd: number) {
  const a = jd + 32044;
  const b = int((4 * a + 3) / 146097);
  const c = a - int((b * 146097) / 4);
  const d = int((4 * c + 3) / 1461);
  const e = c - int((1461 * d) / 4);
  const m = int((5 * e + 2) / 153);
  return {
    day: e - int((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * int(m / 10),
    year: b * 100 + d - 4800 + int(m / 10),
  };
}

/** Julian day on which the k-th new moon since 1900 falls. */
function newMoonDay(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const mean =
    2415020.75933 +
    29.53058868 * k +
    0.0001178 * T2 -
    0.000000155 * T3 +
    0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * RAD);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  const sin = (degrees: number) => Math.sin(degrees * RAD);
  const correction =
    (0.1734 - 0.000393 * T) * sin(M) +
    0.0021 * sin(2 * M) -
    0.4068 * sin(Mp) +
    0.0161 * sin(2 * Mp) -
    0.0004 * sin(3 * Mp) +
    0.0104 * sin(2 * F) -
    0.0051 * sin(M + Mp) -
    0.0074 * sin(M - Mp) +
    0.0004 * sin(2 * F + M) -
    0.0004 * sin(2 * F - M) -
    0.0006 * sin(2 * F + Mp) +
    0.001 * sin(2 * F - Mp) +
    0.0005 * sin(2 * Mp + M);
  const deltaT =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return int(mean + correction - deltaT + 0.5 + TIME_ZONE / 24);
}

/** Which of the twelve 30° sectors the sun is in at the start of that day. */
function sunSector(jd: number): number {
  const T = (jd - 2451545.5 - TIME_ZONE / 24) / 36525;
  const T2 = T * T;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  const delta =
    (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(RAD * M) +
    (0.019993 - 0.000101 * T) * Math.sin(RAD * 2 * M) +
    0.00029 * Math.sin(RAD * 3 * M);
  let longitude = (L0 + delta) * RAD;
  longitude -= Math.PI * 2 * int(longitude / (Math.PI * 2));
  return int((longitude / Math.PI) * 6);
}

/** First day of the eleventh lunar month (the one with the winter solstice). */
function month11(year: number): number {
  const k = int((julianDay(31, 12, year) - 2415021) / SYNODIC);
  const start = newMoonDay(k);
  return sunSector(start) >= 9 ? newMoonDay(k - 1) : start;
}

function leapMonthOffset(a11: number): number {
  const k = int((a11 - EPOCH) / SYNODIC + 0.5);
  let previous: number;
  let i = 1;
  let sector = sunSector(newMoonDay(k + i));
  do {
    previous = sector;
    i++;
    sector = sunSector(newMoonDay(k + i));
  } while (sector !== previous && i < 14);
  return i - 1;
}

export function solarToLunar(year: number, month: number, day: number): LunarDate {
  const jd = julianDay(day, month, year);
  const k = int((jd - EPOCH) / SYNODIC);
  let monthStart = newMoonDay(k + 1);
  if (monthStart > jd) monthStart = newMoonDay(k);

  let a11 = month11(year);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = year;
    a11 = month11(year - 1);
  } else {
    lunarYear = year + 1;
    b11 = month11(year + 1);
  }

  const diff = int((monthStart - a11) / 29);
  let leap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const offset = leapMonthOffset(a11);
    if (diff >= offset) {
      lunarMonth = diff + 10;
      leap = diff === offset;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
  return { day: jd - monthStart + 1, month: lunarMonth, year: lunarYear, leap };
}

/** Solar date of a day in the ordinary (non-leap) lunar month. */
export function lunarToSolar(year: number, month: number, day: number) {
  const a11 = month11(month < 11 ? year - 1 : year);
  const b11 = month11(month < 11 ? year : year + 1);
  const k = int(0.5 + (a11 - EPOCH) / SYNODIC);
  let offset = month - 11;
  if (offset < 0) offset += 12;
  if (b11 - a11 > 365 && offset >= leapMonthOffset(a11)) offset += 1;
  return fromJulianDay(newMoonDay(k + offset) + day - 1);
}
