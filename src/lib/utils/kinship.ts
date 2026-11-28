import { isBornBefore } from "./dates";
import { type TreeLayoutNode, type TreeLayoutEdge } from "./tree-layout";

export interface KinshipResult {
  path: string[];
  termVi: string;
  termEn: string;
  /** True when the tree owner's own word is being used. */
  custom?: boolean;
}

export type Dialect = "north" | "south";

// Words that differ in the South. Everything else is shared.
const SOUTHERN: Record<string, string> = {
  Bố: "Ba",
  Mẹ: "Má",
  "Bố vợ": "Ba vợ",
  "Mẹ vợ": "Má vợ",
  "Bố chồng": "Ba chồng",
  "Mẹ chồng": "Má chồng",
  "Bố dượng / Bố kế": "Dượng / Ba kế",
  "Dì ghẻ / Mẹ kế": "Dì ghẻ / Má kế",
  "Cụ ông": "Ông cố",
  "Cụ bà": "Bà cố",
};

export function calculateKinship(
  sourceId: string,
  targetId: string,
  nodes: TreeLayoutNode[],
  edges: TreeLayoutEdge[],
  customTerms: { pathKey: string; term: string }[] = [],
  dialect: Dialect = "north",
): KinshipResult {
  const result = getStandardKinship(sourceId, targetId, nodes, edges);
  const pathKey = result.path.join(".");
  const gender = nodes.find((n) => n.id === targetId)?.gender;
  // A term written for one gender ("PARENT:FEMALE") beats the general one.
  const override =
    customTerms.find((ct) => ct.pathKey === `${pathKey}:${gender}`) ??
    customTerms.find((ct) => ct.pathKey === pathKey);
  if (override) {
    return { ...result, termVi: override.term, termEn: override.term, custom: true };
  }
  if (dialect === "south") {
    return { ...result, termVi: SOUTHERN[result.termVi] ?? result.termVi };
  }
  return result;
}

function getStandardKinship(
  sourceId: string,
  targetId: string,
  nodes: TreeLayoutNode[],
  edges: TreeLayoutEdge[],
): KinshipResult {
  if (sourceId === targetId) {
    return { path: [], termVi: "Bản thân", termEn: "Self" };
  }

  const nodeMap = new Map<string, TreeLayoutNode>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  // Build adjacency graph: key: node ID, value: array of { targetId, type, label }
  // We treat relationships as bidirectional but track direction
  const graph = new Map<string, { to: string; type: "PARENT" | "CHILD" | "SPOUSE" }[]>();

  for (const n of nodes) {
    graph.set(n.id, []);
  }

  for (const edge of edges) {
    const src = edge.sourceId;
    const tgt = edge.targetId;
    if (!graph.has(src) || !graph.has(tgt)) continue;

    if (edge.type === "SPOUSE") {
      graph.get(src)!.push({ to: tgt, type: "SPOUSE" });
      graph.get(tgt)!.push({ to: src, type: "SPOUSE" });
    } else if (edge.type === "PARENT_CHILD") {
      // Source is parent, target is child
      graph.get(src)!.push({ to: tgt, type: "CHILD" });
      graph.get(tgt)!.push({ to: src, type: "PARENT" });
    }
  }

  // BFS to find the shortest path
  const queue: { current: string; path: { to: string; type: "PARENT" | "CHILD" | "SPOUSE" }[] }[] =
    [];
  const visited = new Set<string>();

  queue.push({ current: sourceId, path: [] });
  visited.add(sourceId);

  let foundPath: { to: string; type: "PARENT" | "CHILD" | "SPOUSE" }[] | null = null;

  while (queue.length > 0) {
    const { current, path } = queue.shift()!;

    if (current === targetId) {
      foundPath = path;
      break;
    }

    // Blood links first, so they win over an equally short path through a marriage.
    const neighbors = [...(graph.get(current) || [])].sort(
      (a, b) => Number(a.type === "SPOUSE") - Number(b.type === "SPOUSE"),
    );
    for (const edge of neighbors) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push({
          current: edge.to,
          path: [...path, edge],
        });
      }
    }
  }

  if (!foundPath) {
    return { path: [], termVi: "Họ hàng xa / Chưa xác định", termEn: "Distant relative / Unknown" };
  }

  const pathStr = foundPath.map((p) => p.type);
  const targetNode = nodeMap.get(targetId)!;
  const targetGender = targetNode.gender;

  // Let's analyze common paths
  // 1. Direct spouse
  if (pathStr.length === 1 && pathStr[0] === "SPOUSE") {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Chồng" : "Vợ",
      termEn: targetGender === "MALE" ? "Husband" : "Wife",
    };
  }

  // 2. Direct parent
  if (pathStr.length === 1 && pathStr[0] === "PARENT") {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Bố" : "Mẹ",
      termEn: targetGender === "MALE" ? "Father" : "Mother",
    };
  }

  // 3. Direct child
  if (pathStr.length === 1 && pathStr[0] === "CHILD") {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Con trai" : "Con gái",
      termEn: targetGender === "MALE" ? "Son" : "Daughter",
    };
  }

  // 4. Sibling (Parent -> Child)
  if (pathStr.length === 2 && pathStr[0] === "PARENT" && pathStr[1] === "CHILD") {
    const sourceNode = nodeMap.get(sourceId)!;
    const older = isBornBefore(targetNode.birthDate, sourceNode.birthDate);
    const male = targetGender === "MALE";
    const rank =
      older === null ? (male ? "Anh/Em" : "Chị/Em") : older ? (male ? "Anh" : "Chị") : "Em";
    const english = male ? "Brother" : "Sister";
    return {
      path: pathStr,
      termVi: `${rank} ${male ? "trai" : "gái"}`,
      termEn: older === null ? english : `${older ? "Older" : "Younger"} ${english}`,
    };
  }

  // 5. Grandparent (Parent -> Parent)
  if (pathStr.length === 2 && pathStr[0] === "PARENT" && pathStr[1] === "PARENT") {
    const parentNode = nodeMap.get(foundPath[0].to)!;
    const isPaternal = parentNode.gender === "MALE";
    if (targetGender === "MALE") {
      return {
        path: pathStr,
        termVi: isPaternal ? "Ông nội" : "Ông ngoại",
        termEn: isPaternal ? "Paternal Grandfather" : "Maternal Grandfather",
      };
    } else {
      return {
        path: pathStr,
        termVi: isPaternal ? "Bà nội" : "Bà ngoại",
        termEn: isPaternal ? "Paternal Grandmother" : "Maternal Grandmother",
      };
    }
  }

  // 6. Grandchild (Child -> Child)
  if (pathStr.length === 2 && pathStr[0] === "CHILD" && pathStr[1] === "CHILD") {
    const childNode = nodeMap.get(foundPath[0].to)!;
    const isPaternal = childNode.gender === "MALE";
    if (targetGender === "MALE") {
      return {
        path: pathStr,
        termVi: isPaternal ? "Cháu nội (Trai)" : "Cháu ngoại (Trai)",
        termEn: isPaternal ? "Paternal Grandson" : "Maternal Grandson",
      };
    } else {
      return {
        path: pathStr,
        termVi: isPaternal ? "Cháu nội (Gái)" : "Cháu ngoại (Gái)",
        termEn: isPaternal ? "Paternal Granddaughter" : "Maternal Granddaughter",
      };
    }
  }

  // 7. Aunt/Uncle (Parent -> Parent -> Child)
  if (
    pathStr.length === 3 &&
    pathStr[0] === "PARENT" &&
    pathStr[1] === "PARENT" &&
    pathStr[2] === "CHILD"
  ) {
    const parentNode = nodeMap.get(foundPath[0].to)!;
    const isPaternal = parentNode.gender === "MALE";

    const olderThanParent = isBornBefore(targetNode.birthDate, parentNode.birthDate);

    if (isPaternal) {
      if (targetGender === "MALE") {
        return {
          path: pathStr,
          termVi:
            olderThanParent === null
              ? "Bác/Chú (Bên nội)"
              : olderThanParent
                ? "Bác (Bên nội)"
                : "Chú (Bên nội)",
          termEn:
            olderThanParent === null
              ? "Paternal Uncle"
              : `Paternal Uncle (${olderThanParent ? "Older" : "Younger"})`,
        };
      } else {
        return {
          path: pathStr,
          termVi: "Cô (Bên nội)",
          termEn: "Paternal Aunt",
        };
      }
    } else {
      if (targetGender === "MALE") {
        return {
          path: pathStr,
          termVi: "Cậu (Bên ngoại)",
          termEn: "Maternal Uncle",
        };
      } else {
        return {
          path: pathStr,
          termVi: "Dì (Bên ngoại)",
          termEn: "Maternal Aunt",
        };
      }
    }
  }

  // 8. Cousin (Parent -> Parent -> Child -> Child)
  if (
    pathStr.length === 4 &&
    pathStr[0] === "PARENT" &&
    pathStr[1] === "PARENT" &&
    pathStr[2] === "CHILD" &&
    pathStr[3] === "CHILD"
  ) {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Anh/Em họ" : "Chị/Em họ",
      termEn: "Cousin",
    };
  }

  // 9. Step-Parent (Parent -> Spouse)
  if (pathStr.length === 2 && pathStr[0] === "PARENT" && pathStr[1] === "SPOUSE") {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Bố dượng / Bố kế" : "Dì ghẻ / Mẹ kế",
      termEn: targetGender === "MALE" ? "Stepfather" : "Stepmother",
    };
  }

  // 10. Nephew / Niece (Parent -> Child -> Child)
  if (
    pathStr.length === 3 &&
    pathStr[0] === "PARENT" &&
    pathStr[1] === "CHILD" &&
    pathStr[2] === "CHILD"
  ) {
    return {
      path: pathStr,
      termVi:
        targetGender === "MALE"
          ? "Cháu (Gọi bằng Bác/Cô/Chú/Cậu)"
          : "Cháu gái (Gọi bằng Bác/Cô/Chú/Cậu)",
      termEn: targetGender === "MALE" ? "Nephew" : "Niece",
    };
  }

  // 11. In-laws and step-children
  const step = pathStr.join(".");
  const male = targetGender === "MALE";
  const rankFor = (older: boolean | null) =>
    older === null ? (male ? "Anh/Em" : "Chị/Em") : older ? (male ? "Anh" : "Chị") : "Em";

  if (step === "CHILD.SPOUSE") {
    return {
      path: pathStr,
      termVi: male ? "Con rể" : "Con dâu",
      termEn: male ? "Son-in-law" : "Daughter-in-law",
    };
  }

  if (step === "SPOUSE.CHILD") {
    return {
      path: pathStr,
      termVi: male ? "Con trai riêng của vợ/chồng" : "Con gái riêng của vợ/chồng",
      termEn: male ? "Stepson" : "Stepdaughter",
    };
  }

  if (step === "SPOUSE.PARENT") {
    const side = nodeMap.get(foundPath[0].to)!.gender === "MALE" ? "chồng" : "vợ";
    return {
      path: pathStr,
      termVi: `${male ? "Bố" : "Mẹ"} ${side}`,
      termEn: male ? "Father-in-law" : "Mother-in-law",
    };
  }

  const termEnSibling = male ? "Brother-in-law" : "Sister-in-law";

  // A sibling's spouse: seniority follows the sibling, not the spouse.
  if (step === "PARENT.CHILD.SPOUSE") {
    const sibling = nodeMap.get(foundPath[1].to)!;
    const rank = rankFor(isBornBefore(sibling.birthDate, nodeMap.get(sourceId)!.birthDate));
    return { path: pathStr, termVi: `${rank} ${male ? "rể" : "dâu"}`, termEn: termEnSibling };
  }

  // A spouse's sibling: seniority is relative to the spouse.
  if (step === "SPOUSE.PARENT.CHILD") {
    const spouseId = foundPath[0].to;
    const side = nodeMap.get(spouseId)!.gender === "MALE" ? "chồng" : "vợ";
    const rank = rankFor(isBornBefore(targetNode.birthDate, nodeMap.get(spouseId)!.birthDate));
    return { path: pathStr, termVi: `${rank} ${side}`, termEn: termEnSibling };
  }

  // Default fallback for longer paths
  // Count parents and children in path
  const parentsCount = pathStr.filter((p) => p === "PARENT").length;
  const childrenCount = pathStr.filter((p) => p === "CHILD").length;

  if (pathStr.length === 3 && parentsCount === 3) {
    return {
      path: pathStr,
      termVi: targetGender === "MALE" ? "Cụ ông" : "Cụ bà",
      termEn: "Great-Grandparent",
    };
  }
  if (pathStr.length === 3 && childrenCount === 3) {
    return {
      path: pathStr,
      termVi: "Chắt",
      termEn: "Great-Grandchild",
    };
  }

  return {
    path: pathStr,
    termVi: `Họ hàng (${parentsCount} đời lên, ${childrenCount} đời xuống)`,
    termEn: `Relative (${parentsCount} gen up, ${childrenCount} gen down)`,
  };
}
