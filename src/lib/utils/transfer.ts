// Import and export of people and relationships as CSV (opens in Excel) and GEDCOM.
import { formatPartialDate, parsePartialDate } from "./dates";

export interface TransferPerson {
  /** Identifier used only to connect rows within one file. */
  ref: string;
  firstName: string;
  lastName: string | null;
  gender: "MALE" | "FEMALE";
  birthDate: string | null;
  deathDate: string | null;
  deceased: boolean;
  lunarDeathDate: string | null;
  burialPlace: string | null;
  biography: string | null;
}

export interface TransferLink {
  sourceRef: string;
  targetRef: string;
  type: "PARENT_CHILD" | "SPOUSE";
}

export interface TransferData {
  people: TransferPerson[];
  links: TransferLink[];
  /** Human-readable notes about rows that were skipped or changed. */
  warnings: string[];
}

const CSV_COLUMNS = [
  "id",
  "last_name",
  "first_name",
  "gender",
  "birth_date",
  "death_date",
  "deceased",
  "lunar_death_date",
  "burial_place",
  "biography",
  "parent_ids",
  "spouse_ids",
] as const;

function csvCell(value: string): string {
  // A leading = + - @ would be run as a formula by spreadsheet programs.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(data: Pick<TransferData, "people" | "links">): string {
  const rows = data.people.map((p) => {
    const parents = data.links
      .filter((l) => l.type === "PARENT_CHILD" && l.targetRef === p.ref)
      .map((l) => l.sourceRef);
    const spouses = data.links
      .filter((l) => l.type === "SPOUSE" && l.sourceRef === p.ref)
      .map((l) => l.targetRef);
    return [
      p.ref,
      p.lastName ?? "",
      p.firstName,
      p.gender,
      formatPartialDate(p.birthDate),
      formatPartialDate(p.deathDate),
      p.deceased ? "yes" : "",
      p.lunarDeathDate ?? "",
      p.burialPlace ?? "",
      p.biography ?? "",
      parents.join(";"),
      spouses.join(";"),
    ]
      .map(csvCell)
      .join(",");
  });
  // The BOM makes Excel read the file as UTF-8, so Vietnamese names survive.
  return `﻿${[CSV_COLUMNS.join(","), ...rows].join("\r\n")}\r\n`;
}

function parseCsvRows(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  // Excel uses ";" in locales where "," is the decimal mark.
  const header = source.slice(0, source.indexOf("\n") + 1 || source.length);
  const delimiter = header.split(";").length > header.split(",").length ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const FEMALE = new Set(["female", "f", "nữ", "nu"]);
const MALE = new Set(["male", "m", "nam"]);

export function fromCsv(text: string): TransferData {
  const [header, ...rows] = parseCsvRows(text);
  const warnings: string[] = [];
  const columns = (header ?? []).map((c) => c.trim().toLowerCase());
  if (!columns.includes("first_name")) {
    return { people: [], links: [], warnings: ['The first row must contain "first_name".'] };
  }

  const people: TransferPerson[] = [];
  const pending: { ref: string; parents: string[]; spouses: string[] }[] = [];
  const refs = new Set<string>();

  rows.forEach((row, index) => {
    const line = index + 2;
    const get = (name: (typeof CSV_COLUMNS)[number]) =>
      (row[columns.indexOf(name)] ?? "").trim().replace(/^'(?=[=+\-@])/, "");
    const firstName = get("first_name");
    if (!firstName) return void warnings.push(`Row ${line}: no first name, skipped.`);

    const ref = get("id") || `row${line}`;
    if (refs.has(ref)) return void warnings.push(`Row ${line}: repeated id "${ref}", skipped.`);
    refs.add(ref);

    const gender = get("gender").toLowerCase();
    if (!FEMALE.has(gender) && !MALE.has(gender)) {
      warnings.push(`Row ${line}: unknown gender, set to male.`);
    }
    const date = (name: "birth_date" | "death_date") => {
      const raw = get(name);
      if (!raw) return null;
      const parsed = parsePartialDate(raw);
      if (!parsed) warnings.push(`Row ${line}: could not read the date "${raw}".`);
      return parsed;
    };
    const deathDate = date("death_date");
    const lunarDeathDate = get("lunar_death_date") || null;

    people.push({
      ref,
      firstName,
      lastName: get("last_name") || null,
      gender: FEMALE.has(gender) ? "FEMALE" : "MALE",
      birthDate: date("birth_date"),
      deathDate,
      deceased: Boolean(
        deathDate || lunarDeathDate || /^(yes|true|1|x|có)$/i.test(get("deceased")),
      ),
      lunarDeathDate,
      burialPlace: get("burial_place") || null,
      biography: get("biography") || null,
    });
    const list = (value: string) =>
      value
        .split(/[;|]/)
        .map((v) => v.trim())
        .filter(Boolean);
    pending.push({ ref, parents: list(get("parent_ids")), spouses: list(get("spouse_ids")) });
  });

  const links: TransferLink[] = [];
  const married = new Set<string>();
  for (const { ref, parents, spouses } of pending) {
    for (const parent of parents) {
      if (!refs.has(parent) || parent === ref) {
        warnings.push(`"${ref}": unknown parent id "${parent}".`);
      } else links.push({ sourceRef: parent, targetRef: ref, type: "PARENT_CHILD" });
    }
    for (const spouse of spouses) {
      const key = [ref, spouse].sort().join("\u0000");
      if (!refs.has(spouse) || spouse === ref) {
        warnings.push(`"${ref}": unknown spouse id "${spouse}".`);
      } else if (!married.has(key)) {
        married.add(key);
        links.push({ sourceRef: ref, targetRef: spouse, type: "SPOUSE" });
      }
    }
  }
  return { people, links, warnings };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function gedcomDate(value: string): string {
  const [year, month, day] = value.split("-");
  return [day && Number(day), month && MONTHS[Number(month) - 1], year].filter(Boolean).join(" ");
}

function fromGedcomDate(value: string): string | null {
  // Qualifiers such as ABT (about) or BEF (before) are dropped.
  const match = value
    .toUpperCase()
    .replace(/^(ABT|BEF|AFT|EST|CAL)\.?\s+/, "")
    .match(/^(?:(?:(\d{1,2})\s+)?([A-Z]{3})\s+)?(\d{3,4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const number = month ? MONTHS.indexOf(month) + 1 : 0;
  if (month && !number) return null;
  return parsePartialDate(
    [year.padStart(4, "0"), month && String(number).padStart(2, "0"), day?.padStart(2, "0")]
      .filter(Boolean)
      .join("-"),
  );
}

export function toGedcom(data: Pick<TransferData, "people" | "links">): string {
  const id = new Map(data.people.map((p, i) => [p.ref, `@I${i + 1}@`]));
  const parentsOf = new Map<string, string[]>();
  for (const link of data.links) {
    if (link.type !== "PARENT_CHILD") continue;
    parentsOf.set(link.targetRef, [...(parentsOf.get(link.targetRef) ?? []), link.sourceRef]);
  }

  // A family is a set of parents (or a married couple) plus their children.
  const families = new Map<string, { parents: string[]; children: string[] }>();
  const family = (parents: string[]) => {
    const key = [...parents].sort().join("\u0000");
    let found = families.get(key);
    if (!found) families.set(key, (found = { parents, children: [] }));
    return found;
  };
  for (const link of data.links) {
    if (link.type === "SPOUSE") family([link.sourceRef, link.targetRef]);
  }
  for (const [child, parents] of parentsOf) family(parents.slice(0, 2)).children.push(child);

  const lines = ["0 HEAD", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8"];
  const text = (level: number, tag: string, value: string) => {
    value.split(/\r?\n/).forEach((part, i) => {
      lines.push(`${i === 0 ? level : level + 1} ${i === 0 ? tag : "CONT"} ${part}`);
    });
  };
  const familyList = [...families.values()];
  for (const person of data.people) {
    lines.push(`0 ${id.get(person.ref)} INDI`);
    lines.push(`1 NAME ${person.firstName} /${person.lastName ?? ""}/`);
    lines.push(`1 SEX ${person.gender === "MALE" ? "M" : "F"}`);
    if (person.birthDate) lines.push("1 BIRT", `2 DATE ${gedcomDate(person.birthDate)}`);
    if (person.deceased) {
      lines.push("1 DEAT Y");
      if (person.deathDate) lines.push(`2 DATE ${gedcomDate(person.deathDate)}`);
    }
    if (person.burialPlace) {
      lines.push("1 BURI");
      text(2, "PLAC", person.burialPlace);
    }
    if (person.biography) text(1, "NOTE", person.biography);
    familyList.forEach((f, i) => {
      if (f.parents.includes(person.ref)) lines.push(`1 FAMS @F${i + 1}@`);
      if (f.children.includes(person.ref)) lines.push(`1 FAMC @F${i + 1}@`);
    });
  }
  familyList.forEach((f, i) => {
    lines.push(`0 @F${i + 1}@ FAM`);
    const sex = (ref: string) => data.people.find((p) => p.ref === ref)?.gender;
    for (const parent of f.parents) {
      lines.push(`1 ${sex(parent) === "FEMALE" ? "WIFE" : "HUSB"} ${id.get(parent)}`);
    }
    for (const child of f.children) lines.push(`1 CHIL ${id.get(child)}`);
  });
  lines.push("0 TRLR");
  return `${lines.join("\n")}\n`;
}

export function fromGedcom(source: string): TransferData {
  const warnings: string[] = [];
  const people = new Map<string, TransferPerson>();
  const families: { husband?: string; wife?: string; children: string[] }[] = [];
  let person: TransferPerson | null = null;
  let family: (typeof families)[number] | null = null;
  let event = "";
  let note = false;

  for (const raw of source.replace(/^﻿/, "").split(/\r?\n/)) {
    const match = raw.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?: (.*))?$/);
    if (!match) continue;
    const [, level, xref, tag, value = ""] = match;

    if (level === "0") {
      person = null;
      family = null;
      if (tag === "INDI" && xref) {
        person = {
          ref: xref,
          firstName: "",
          lastName: null,
          gender: "MALE",
          birthDate: null,
          deathDate: null,
          deceased: false,
          lunarDeathDate: null,
          burialPlace: null,
          biography: null,
        };
        people.set(xref, person);
      } else if (tag === "FAM") families.push((family = { children: [] }));
      continue;
    }

    if (person) {
      if (level === "1") {
        event = tag;
        note = tag === "NOTE";
        if (tag === "NAME") {
          const [given, surname] = value.split("/");
          person.firstName = given.trim();
          person.lastName = surname?.trim() || null;
        } else if (tag === "SEX") person.gender = value.trim() === "F" ? "FEMALE" : "MALE";
        else if (tag === "DEAT") person.deceased = true;
        else if (tag === "NOTE" && !value.startsWith("@")) person.biography = value;
      } else if (tag === "DATE" && (event === "BIRT" || event === "DEAT")) {
        const date = fromGedcomDate(value.trim());
        if (!date) warnings.push(`${person.ref}: could not read the date "${value}".`);
        else if (event === "BIRT") person.birthDate = date;
        else person.deathDate = date;
      } else if (tag === "PLAC" && event === "BURI") person.burialPlace = value;
      else if (note && (tag === "CONT" || tag === "CONC")) {
        person.biography = `${person.biography ?? ""}${tag === "CONT" ? "\n" : ""}${value}`;
      }
    } else if (family) {
      if (tag === "HUSB") family.husband = value.trim();
      else if (tag === "WIFE") family.wife = value.trim();
      else if (tag === "CHIL") family.children.push(value.trim());
    }
  }

  for (const p of people.values()) {
    if (!p.firstName) {
      p.firstName = p.lastName || "?";
      warnings.push(`${p.ref}: no given name.`);
    }
  }

  const links: TransferLink[] = [];
  for (const f of families) {
    const parents = [f.husband, f.wife].filter((ref): ref is string => !!ref && people.has(ref));
    if (parents.length === 2) {
      links.push({ sourceRef: parents[0], targetRef: parents[1], type: "SPOUSE" });
    }
    for (const child of f.children) {
      if (!people.has(child)) continue;
      for (const parent of parents) {
        links.push({ sourceRef: parent, targetRef: child, type: "PARENT_CHILD" });
      }
    }
  }
  return { people: [...people.values()], links, warnings };
}
