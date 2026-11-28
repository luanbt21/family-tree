export interface PendingRelation {
  type: "SPOUSE" | "CHILD" | "SIBLING" | "PARENT";
  sourceId: string;
  gender?: "MALE" | "FEMALE";
}
