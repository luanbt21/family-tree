import type { DbClient } from "$lib/server/db";
import { sendEmail } from "$lib/server/email";
import { formatPartialDate } from "$lib/utils/dates";
import { upcomingMemorials } from "$lib/utils/memorials";

/** Members are told a week before, and again the day before. */
const NOTICE_DAYS = [7, 1];

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Meant to run once a day: each giỗ matches each notice day exactly once. */
export async function sendMemorialReminders(
  db: DbClient,
  options: { today: string; apiKey: string; from?: string; appUrl?: string },
) {
  const subscriptions = await db.query.TreeMember.findMany({
    where: (tm, { eq }) => eq(tm.remindMemorials, true),
    with: { tree: true, user: { columns: { email: true, emailVerified: true, lang: true } } },
  });

  const due = new Map<string, ReturnType<typeof upcomingMemorials>>();
  let sent = 0;
  let failed = 0;

  for (const { treeId, tree, user } of subscriptions) {
    // Never mail an address nobody has proved they own.
    if (!user.emailVerified) continue;

    let memorials = due.get(treeId);
    if (!memorials) {
      const people = await db.query.Node.findMany({
        where: (n, { and, eq, isNull }) =>
          and(eq(n.treeId, treeId), eq(n.deceased, true), isNull(n.deletedAt)),
      });
      memorials = upcomingMemorials(people, options.today, Math.max(...NOTICE_DAYS)).filter((m) =>
        NOTICE_DAYS.includes(m.daysAway),
      );
      due.set(treeId, memorials);
    }
    if (memorials.length === 0) continue;

    const items = memorials
      .map((m) => {
        const name = escapeHtml(`${m.person.lastName ?? ""} ${m.person.firstName}`.trim());
        return `<li><strong>${name}</strong>: ${formatPartialDate(m.date)} (âm lịch ${m.lunarDay}/${m.lunarMonth})</li>`;
      })
      .join("");
    const link = options.appUrl ? `${options.appUrl}/trees/${treeId}/memorials` : "";

    try {
      await sendEmail(options.apiKey, options.from, {
        to: user.email,
        subject: `Nhắc ngày giỗ · ${tree.name}`,
        html: `<p>Ngày giỗ sắp tới trong gia phả <strong>${escapeHtml(tree.name)}</strong>:</p><ul>${items}</ul>${
          link ? `<p><a href="${escapeHtml(link)}">Xem lịch giỗ</a></p>` : ""
        }`,
      });
      sent++;
    } catch (err) {
      // One bad address must not stop the others.
      console.error("Failed to send a memorial reminder:", err);
      failed++;
    }
  }
  return { sent, failed };
}
