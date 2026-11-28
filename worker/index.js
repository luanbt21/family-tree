// The deployed Worker: the SvelteKit app plus the daily giỗ reminder trigger.
import app from "../.svelte-kit/cloudflare/_worker.js";

export default {
  fetch: app.fetch,

  async scheduled(_controller, env, ctx) {
    if (!env.CRON_SECRET) return;
    const request = new Request("https://cron.internal/api/cron/reminders", {
      method: "POST",
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    ctx.waitUntil(app.fetch(request, env, ctx));
  },
};
