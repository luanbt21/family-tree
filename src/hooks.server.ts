import { building } from "$app/environment";
import { getTextDirection } from "$lib/paraglide/runtime";
import { paraglideMiddleware } from "$lib/paraglide/server";
import { createAuth } from "$lib/server/auth";
import { getDb } from "$lib/server/db";
import type { Handle, HandleServerError, HandleValidationError } from "@sveltejs/kit";
import { sequence } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";

const handleParaglide: Handle = ({ event, resolve }) =>
  paraglideMiddleware(event.request, ({ request, locale }: any) => {
    event.request = request;

    return resolve(event, {
      transformPageChunk: ({ html }) =>
        html
          // "vn" is the app's locale id; the HTML language code for Vietnamese is "vi".
          .replace("%paraglide.lang%", locale === "vn" ? "vi" : locale)
          .replace("%paraglide.dir%", getTextDirection(locale)),
    });
  });

const handleBetterAuth: Handle = async ({ event, resolve }) => {
  try {
    if (!event.platform?.env?.DB)
      throw new Error('D1 binding "DB" not found - are you running with wrangler?');

    const db = getDb(event.platform.env.DB);
    event.locals.db = db;
    event.locals.auth = createAuth(event.platform.env, event.platform.env.DB, event.url.origin);

    const { auth } = event.locals;
    const session = await auth.api.getSession({ headers: event.request.headers });

    if (session) {
      event.locals.session = session.session;
      event.locals.user = session.user;
    }

    return svelteKitHandler({ event, resolve, auth, building });
  } catch (err) {
    console.error("ERROR IN handleBetterAuth:", err);
    throw err;
  }
};

export const handle: Handle = sequence(handleParaglide, handleBetterAuth);

// Unexpected errors are logged, never echoed: their messages can contain SQL and internals.
// Errors meant for users are thrown with `error()` and do not pass through here.
export const handleError: HandleServerError = ({ error, message }) => {
  console.error("SVELTEKIT SERVER ERROR:", error);
  return { message };
};

export const handleValidationError: HandleValidationError = ({ issues }) => ({
  message: issues[0]?.message ?? "Invalid request",
});
