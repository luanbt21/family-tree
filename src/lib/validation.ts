// Input schemas for the remote functions. Kept free of server imports so they can be unit tested.
//
// For optional profile fields: `undefined` means "leave unchanged",
// while `null` or an empty string means "clear the value".
import * as v from "valibot";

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

const dateString = v.pipe(
  v.string(),
  v.check((value) => !Number.isNaN(Date.parse(value)), "Invalid date"),
  v.transform((value) => new Date(value)),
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
  deathDate: v.optional(v.nullable(dateString)),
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
  birthDate: dateString,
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
    birthDate: v.optional(dateString),
    ...optionalProfileFields,
  }),
});

export const createEdgeSchema = v.object({
  sourceId: id,
  targetId: id,
  type: edgeType,
  order: v.optional(v.pipe(v.number(), v.integer())),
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
    v.regex(/^(SPOUSE|PARENT|CHILD)(\.(SPOUSE|PARENT|CHILD))*$/, "Unknown relationship path"),
  ),
  term: requiredText("Term", 100),
});
