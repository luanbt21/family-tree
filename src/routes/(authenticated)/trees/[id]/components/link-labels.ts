import { m } from "$lib/paraglide/messages.js";
import type { LinkError, LinkKind, LinkWarning } from "$lib/utils/relations";

export const linkKindLabels: Record<LinkKind, () => string> = {
  PARENT: m.link_kind_parent,
  CHILD: m.link_kind_child,
  SPOUSE: m.link_kind_spouse,
};

export const linkErrorLabels: Record<LinkError, () => string> = {
  self: m.link_error_self,
  duplicate: m.link_error_duplicate,
  reversed: m.link_error_reversed,
  "parent-and-spouse": m.link_error_parent_and_spouse,
  cycle: m.link_error_cycle,
  "two-parents": m.link_error_two_parents,
};

export const linkWarningLabels: Record<LinkWarning, () => string> = {
  "age-gap": m.link_warning_age_gap,
  "same-gender-parent": m.link_warning_same_gender_parent,
  generation: m.link_warning_generation,
};

/** "B will be the mother of A": the sentence depends on B's gender. */
export const linkPreviews: Record<
  LinkKind,
  Record<"MALE" | "FEMALE", (names: { name: string; other: string }) => string>
> = {
  PARENT: { MALE: m.link_preview_father, FEMALE: m.link_preview_mother },
  CHILD: { MALE: m.link_preview_son, FEMALE: m.link_preview_daughter },
  SPOUSE: { MALE: m.link_preview_husband, FEMALE: m.link_preview_wife },
};
