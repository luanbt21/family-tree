import { m } from "$lib/paraglide/messages.js";
import { loadTree } from "$lib/server/tree-data";
import { familyEvents, toIcs } from "$lib/utils/calendar";
import { todayInVietnam } from "$lib/utils/dates";
import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

// Calendar apps cannot sign in, so the unguessable address is the permission.
// It belongs to one member and dies with their membership.
export const GET: RequestHandler = async ({ params, url, locals }) => {
  const membership = await locals.db.query.TreeMember.findFirst({
    where: (tm, { eq }) => eq(tm.calendarToken, params.token),
    columns: { treeId: true },
  });
  const tree = membership && (await loadTree(locals.db, membership.treeId));
  if (!tree) error(404, "Not Found");

  const locale = url.searchParams.get("lang") === "vn" ? "vn" : "en";
  const events = familyEvents(
    tree.nodes,
    tree.nodes.flatMap((n) => n.relationsAsSource),
    {
      year: Number(todayInVietnam().slice(0, 4)),
      treeName: tree.name,
      birthdays: url.searchParams.get("birthdays") === "1",
      anniversaries: url.searchParams.get("anniversaries") === "1",
      wording: {
        memorial: (name, day, month) => m.ics_memorial_title({ name, day, month }, { locale }),
        birthday: (name) => m.ics_birthday_title({ name }, { locale }),
        anniversary: (names) => m.ics_anniversary_title({ names }, { locale }),
      },
    },
  );

  return new Response(toIcs(events, m.ics_calendar_name({ tree: tree.name }, { locale })), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="family-events.ics"',
      // Never reuse a copy: turning the link off must take effect at once.
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
};
