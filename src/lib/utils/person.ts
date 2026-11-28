import type { TreeLayoutNode } from "./tree-layout";

/** A person as the screens receive them. Optional fields are absent from shared views. */
export interface Person extends TreeLayoutNode {
  deceased: boolean;
  biography?: string | null;
  burialPlace?: string | null;
  photoVersion?: number | null;
  customValues?: any[];
}

export const fullName = (person: { firstName: string; lastName?: string | null }) =>
  `${person.lastName ?? ""} ${person.firstName}`.trim();

export const photoUrl = (
  person: { id: string; photoVersion?: number | null },
  shareToken?: string | null,
) => {
  const query = new URLSearchParams({ v: String(person.photoVersion ?? 0) });
  if (shareToken) query.set("share", shareToken);
  return `/api/photos/${person.id}?${query}`;
};

/** Spouse relationships of one person, with the other person's id. */
export function marriagesOf<
  E extends { sourceId: string; targetId: string; type: string; order?: number | null },
>(id: string, edges: E[]) {
  return edges
    .filter((e) => e.type === "SPOUSE" && (e.sourceId === id || e.targetId === id))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .map((edge) => ({ edge, spouseId: edge.sourceId === id ? edge.targetId : edge.sourceId }));
}

export function marriageDetails(metadata: string | null | undefined) {
  try {
    const parsed = JSON.parse(metadata || "{}");
    return {
      married: typeof parsed.married === "string" ? (parsed.married as string) : null,
      divorced: parsed.divorced === true,
    };
  } catch {
    return { married: null, divorced: false };
  }
}
