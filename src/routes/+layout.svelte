<script lang="ts">
  import { page } from "$app/state";
  import favicon from "$lib/assets/favicon.svg";
  import { Toaster } from "$lib/components/ui/sonner";
  import { locales, localizeHref } from "$lib/paraglide/runtime";
  import { ModeWatcher } from "mode-watcher";
  import "./layout.css";

  let { children } = $props();
</script>

<ModeWatcher />
<!-- Without this, no toast anywhere in the app is shown. -->
<Toaster position="top-center" />

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
{@render children()}

<div style="display:none">
  {#each locales as locale (locale)}
    <a href={localizeHref(page.url.pathname, { locale })}> {locale}</a>
  {/each}
</div>
