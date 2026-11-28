import { getEnv } from "$lib/server/auth";
import { sendMemorialReminders } from "$lib/server/reminders";
import { todayInVietnam } from "$lib/utils/dates";
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

const encoder = new TextEncoder();

/** Compares without leaking how much of the secret matched. */
async function sameSecret(a: string, b: string) {
  const [x, y] = await Promise.all(
    [a, b].map((v) => crypto.subtle.digest("SHA-256", encoder.encode(v))),
  );
  const left = new Uint8Array(x);
  const right = new Uint8Array(y);
  return left.reduce((diff, byte, i) => diff | (byte ^ right[i]), 0) === 0;
}

// Called once a day by the scheduled handler in `worker/index.js`.
export const POST: RequestHandler = async ({ request, locals, platform }) => {
  const env = platform?.env;
  const secret = getEnv(env, "CRON_SECRET");
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !(await sameSecret(given, `Bearer ${secret}`))) error(404, "Not Found");

  const apiKey = getEnv(env, "RESEND_API_KEY");
  if (!apiKey) return json({ sent: 0, failed: 0, skipped: "RESEND_API_KEY is not set" });

  return json(
    await sendMemorialReminders(locals.db, {
      today: todayInVietnam(),
      apiKey,
      from: getEnv(env, "EMAIL_FROM") || undefined,
      appUrl: getEnv(env, "ORIGIN") || undefined,
    }),
  );
};
