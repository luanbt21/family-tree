// Input schemas for the remote functions. Kept free of server imports so they can be unit tested.
//
// For optional profile fields: `undefined` means "leave unchanged",
// while `null` or an empty string means "clear the value".
import * as v from "valibot";
import { parsePartialDate } from "./utils/dates";

export const id = v.pipe(v.string(), v.minLength(1), v.maxLength(64));

const requiredText = (label: string, max: number) =>
  v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, `${label} is required`),
    v.maxLength(max, `${label} is too long`),
  );

const optionalText = (label: string, max: number) =>
  v.optional(
    v.nullable(
      v.pipe(
        v.string(),
        v.trim(),
        v.maxLength(max, `${label} is too long`),
        v.transform((value) => value || null),
      ),
    ),
  );

/** "YYYY", "MM/YYYY", "DD/MM/YYYY" or ISO; empty means unknown. */
const partialDate = v.optional(
  v.nullable(
    v.pipe(
      v.string(),
      v.trim(),
      v.check(
        (value) => !value || parsePartialDate(value) !== null,
        "Enter a date as dd/mm/yyyy, mm/yyyy or yyyy",
      ),
      v.transform((value) => (value ? parsePartialDate(value) : null)),
    ),
  ),
);

export const memberRole = v.picklist(["EDITOR", "VIEWER"], "Role must be EDITOR or VIEWER");
export const gender = v.picklist(["MALE", "FEMALE"], "Gender must be MALE or FEMALE");
export const edgeType = v.picklist(["PARENT_CHILD", "SPOUSE"], "Unknown relationship type");

const treeFields = {
  name: requiredText("Tree name", 200),
  description: optionalText("Description", 2000),
};

export const createTreeSchema = v.object(treeFields);
export const updateTreeSchema = v.object({ id, ...treeFields });

export const addTreeMemberSchema = v.object({
  id,
  emailOrUsername: requiredText("Username or email", 254),
  role: memberRole,
});
export const updateTreeMemberSchema = v.object({ id, memberId: id, role: memberRole });
export const deleteTreeMemberSchema = v.object({ id, memberId: id });

const optionalProfileFields = {
  lastName: optionalText("Last name", 100),
  birthDate: partialDate,
  deathDate: partialDate,
  deceased: v.optional(v.boolean()),
  biography: optionalText("Biography", 5000),
  burialPlace: optionalText("Burial place", 300),
  lunarBirthDate: optionalText("Lunar birth date", 50),
  lunarDeathDate: optionalText("Lunar death date", 50),
  phone: optionalText("Phone", 50),
  email: optionalText("Email", 254),
  major: optionalText("Field of study", 200),
  jobPosition: optionalText("Job", 200),
  customFields: v.optional(
    v.pipe(
      v.array(
        v.object({
          fieldId: id,
          value: v.nullish(
            v.union([v.pipe(v.string(), v.maxLength(2000)), v.number(), v.boolean()]),
          ),
        }),
      ),
      v.maxLength(100),
    ),
  ),
};

export const createNodeSchema = v.object({
  treeId: id,
  firstName: requiredText("First name", 100),
  gender,
  ...optionalProfileFields,
  // Links the new person to an existing one in the same atomic write.
  relation: v.optional(
    v.object({
      type: v.picklist(["SPOUSE", "CHILD", "SIBLING", "PARENT"]),
      sourceId: id,
      otherParentId: v.optional(id),
    }),
  ),
});

export const updateNodeSchema = v.object({
  id,
  payload: v.object({
    firstName: v.optional(requiredText("First name", 100)),
    gender: v.optional(gender),
    ...optionalProfileFields,
  }),
});

/** Which marriage this is: 1 for vợ cả / first, 2 for the second, and so on. */
const marriageOrder = v.optional(
  v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(20))),
);

export const createEdgeSchema = v.object({
  sourceId: id,
  targetId: id,
  type: edgeType,
  // Marriage details, ignored for a parent-child link.
  married: partialDate,
  divorced: v.optional(v.boolean()),
  order: marriageOrder,
});

export const createCustomFieldSchema = v.object({
  treeId: id,
  name: requiredText("Field name", 100),
  type: v.picklist(["STRING", "NUMBER", "DATE", "BOOLEAN"], "Unknown field type"),
});

export const saveKinshipTermSchema = v.object({
  treeId: id,
  pathKey: v.pipe(
    v.string(),
    v.maxLength(100),
    // An optional ":MALE" / ":FEMALE" limits the term to relatives of that gender.
    v.regex(
      /^(SPOUSE|PARENT|CHILD)(\.(SPOUSE|PARENT|CHILD))*(:(MALE|FEMALE))?$/,
      "Unknown relationship path",
    ),
  ),
  term: requiredText("Term", 100),
});

export const updateEdgeSchema = v.object({
  id,
  married: partialDate,
  divorced: v.optional(v.boolean()),
  order: marriageOrder,
});

export const setPhotoSchema = v.object({
  nodeId: id,
  contentType: v.picklist(["image/jpeg", "image/png", "image/webp"], "Unsupported image type"),
  data: v.pipe(
    v.string(),
    v.maxLength(300_000, "The image is too large"),
    v.regex(/^[A-Za-z0-9+/]+={0,2}$/, "Invalid image data"),
  ),
});

export const setReminderSchema = v.object({ treeId: id, enabled: v.boolean() });

export const importSchema = v.object({
  treeId: id,
  people: v.pipe(
    v.array(
      v.object({
        ref: v.pipe(v.string(), v.minLength(1), v.maxLength(100)),
        firstName: requiredText("First name", 100),
        gender,
        ...v.pick(v.object(optionalProfileFields), [
          "lastName",
          "birthDate",
          "deathDate",
          "deceased",
          "biography",
          "burialPlace",
          "lunarDeathDate",
        ]).entries,
      }),
    ),
    v.minLength(1, "The file has no people"),
    v.maxLength(1000, "Import at most 1000 people at a time"),
  ),
  links: v.pipe(
    v.array(v.object({ sourceRef: v.string(), targetRef: v.string(), type: edgeType })),
    v.maxLength(4000, "Too many relationships"),
  ),
});
