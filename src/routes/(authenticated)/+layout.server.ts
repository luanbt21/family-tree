import { redirect } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals, url }) => {
  if (!locals.session || !locals.user) {
    const fromUrl = url.pathname + url.search;
    throw redirect(302, `/login?redirect=${encodeURIComponent(fromUrl)}`);
  }

  // Everything returned here is serialized into the page, so pick fields one by one.
  // The session (and its token) stays on the server.
  const { id, name, email, emailVerified, image } = locals.user;
  const { username } = locals.user as { username?: string | null };

  return {
    user: { id, name, email, emailVerified, image, username },
  };
};
