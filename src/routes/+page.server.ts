import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  // The landing page only needs to know whether someone is signed in.
  return { signedIn: Boolean(locals.user) };
};
