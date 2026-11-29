import type { LinkKind } from "$lib/utils/relations";

export interface PendingRelation {
  type: "SPOUSE" | "CHILD" | "SIBLING" | "PARENT";
  sourceId: string;
  gender?: "MALE" | "FEMALE";
}

/** What has been filled in for a link, kept while the person is being picked on the tree. */
export interface LinkDraft {
  kind: LinkKind;
  targetId: string;
  married: string;
  divorced: boolean;
  order: string;
}
