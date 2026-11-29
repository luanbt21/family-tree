<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/state";
  import { createCalendarFeed, removeCalendarFeed } from "$lib/api.remote";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { m } from "$lib/paraglide/messages.js";
  import { getLocale } from "$lib/paraglide/runtime";
  import { subscribeLinks } from "$lib/utils/calendar";
  import { attempt } from "$lib/utils/toast-error";
  import { toast } from "svelte-sonner";

  let { treeId, token }: { treeId: string; token: string | null } = $props();

  let birthdays = $state(false);
  let anniversaries = $state(false);

  const feedUrl = $derived.by(() => {
    if (!token) return "";
    const query = new URLSearchParams({ lang: getLocale() });
    if (birthdays) query.set("birthdays", "1");
    if (anniversaries) query.set("anniversaries", "1");
    return `${page.url.origin}/calendar/${token}.ics?${query}`;
  });
  const links = $derived(subscribeLinks(feedUrl));
  const isLocal = $derived(["localhost", "127.0.0.1", "[::1]"].includes(page.url.hostname));

  async function change(action: () => Promise<unknown>) {
    if (await attempt(m.calendar_failed(), action)) await invalidateAll();
  }

  async function copy() {
    await navigator.clipboard.writeText(feedUrl);
    toast.success(m.link_copied());
  }
</script>

<Card class="p-5 space-y-3">
  <h3 class="font-serif text-xl font-bold">{m.calendar_title()}</h3>
  <p class="text-sm text-muted-foreground">{m.calendar_desc()}</p>

  {#if !token}
    <Button onclick={() => change(() => createCalendarFeed(treeId))}>{m.calendar_create()}</Button>
  {:else}
    <div class="space-y-2 text-sm">
      <label class="flex items-center gap-2">
        <input
          type="checkbox"
          class="h-4 w-4 rounded accent-primary text-primary"
          bind:checked={birthdays}
        />
        {m.calendar_include_birthdays()}
      </label>
      <label class="flex items-center gap-2">
        <input
          type="checkbox"
          class="h-4 w-4 rounded accent-primary text-primary"
          bind:checked={anniversaries}
        />
        {m.calendar_include_anniversaries()}
      </label>
    </div>

    <div class="flex flex-wrap gap-2">
      <Button href={links.google} target="_blank" rel="noopener noreferrer">
        {m.calendar_add_google()}
      </Button>
      <Button variant="outline" href={links.webcal}>{m.calendar_add_other()}</Button>
      <Button variant="outline" href={feedUrl} data-sveltekit-reload>{m.calendar_download()}</Button
      >
    </div>

    <div class="flex flex-wrap gap-2">
      <Input class="flex-1 min-w-56" readonly value={feedUrl} aria-label={m.calendar_title()} />
      <Button variant="secondary" onclick={copy}>{m.copy_link()}</Button>
    </div>

    <p class="text-xs text-muted-foreground">
      {isLocal ? m.calendar_local_note() : m.calendar_google_note()}
    </p>

    <div class="flex flex-wrap gap-2">
      <Button
        variant="ghost"
        size="sm"
        onclick={() =>
          confirm(m.calendar_replace_confirm()) && change(() => createCalendarFeed(treeId))}
      >
        {m.calendar_replace()}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        class="text-destructive"
        onclick={() => change(() => removeCalendarFeed(treeId))}
      >
        {m.calendar_stop()}
      </Button>
    </div>
  {/if}
</Card>
