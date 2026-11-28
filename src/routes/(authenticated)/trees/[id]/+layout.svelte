<script lang="ts">
  import { page } from "$app/state";
  import { Button } from "$lib/components/ui/button";
  import { m } from "$lib/paraglide/messages.js";

  let { data, children } = $props();

  const activeTab = $derived.by(() => {
    const path = page.url.pathname;
    if (path.endsWith("/collaborators")) return "members";
    if (path.endsWith("/custom-fields")) return "fields";
    return "tree";
  });
</script>

<div class="flex-1 flex flex-col min-h-0 relative overflow-hidden">
  <!-- Workspaces sub-navigation bar -->
  <div
    class="bg-background border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2 z-10 shrink-0"
  >
    <div class="flex items-center gap-4 min-w-0">
      <a href="/trees" class="text-sm font-medium text-muted-foreground hover:text-foreground">
        {m.nav_dashboard()}
      </a>
      <span class="text-muted-foreground text-sm">/</span>
      <h2 class="font-serif text-lg font-bold tracking-tight line-clamp-1">
        {data.tree.name}
      </h2>
    </div>

    <nav class="flex flex-wrap items-center gap-1.5 bg-muted p-1 rounded-lg">
      {#each [{ key: "tree", path: "", label: m.nav_visual_tree() }, { key: "members", path: "/collaborators", label: m.nav_collaborators() }, { key: "fields", path: "/custom-fields", label: m.nav_custom_fields() }] as tab (tab.key)}
        <Button
          href="/trees/{data.tree.id}{tab.path}"
          variant={activeTab === tab.key ? "default" : "ghost"}
          size="sm"
          class="h-7 text-xs px-3"
        >
          {tab.label}
        </Button>
      {/each}
    </nav>
  </div>

  {@render children()}
</div>
