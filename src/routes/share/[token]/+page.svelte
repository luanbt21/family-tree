<script lang="ts">
  import LanguageSwitcher from "$lib/components/language-switcher.svelte";
  import PersonPanel from "$lib/components/tree/person-panel.svelte";
  import TreeCanvas from "$lib/components/tree/tree-canvas.svelte";
  import { m } from "$lib/paraglide/messages.js";
  import type { TreeLayoutEdge } from "$lib/utils/tree-layout";

  let { data } = $props();

  let selectedId = $state<string | null>(null);

  const edges = $derived<TreeLayoutEdge[]>(data.tree.nodes.flatMap((n) => n.relationsAsSource));
  const selected = $derived(data.tree.nodes.find((n) => n.id === selectedId));
</script>

<svelte:head>
  <title>{data.tree.name}</title>
</svelte:head>

<div class="h-dvh flex flex-col">
  <header class="border-b px-4 py-3 flex items-center justify-between gap-3">
    <div class="min-w-0">
      <h1 class="font-serif text-xl font-bold truncate">{data.tree.name}</h1>
      <p class="text-xs text-muted-foreground">{m.shared_read_only()}</p>
    </div>
    <LanguageSwitcher />
  </header>

  <div class="flex-1 flex flex-col md:flex-row min-h-0 relative overflow-hidden">
    <TreeCanvas
      nodes={data.tree.nodes}
      {edges}
      {selectedId}
      shareToken={data.token}
      onselect={(id) => (selectedId = id)}
    />
    {#if selected}
      <aside
        class="absolute inset-x-0 bottom-0 max-h-[65%] border-t shadow-2xl z-20 bg-background flex flex-col min-h-0 md:static md:w-96 md:max-h-none md:border-t-0 md:border-l md:shadow-none"
      >
        {#key selected.id}
          <PersonPanel
            tree={data.tree}
            person={selected}
            {edges}
            shareToken={data.token}
            onclose={() => (selectedId = null)}
          />
        {/key}
      </aside>
    {/if}
  </div>
</div>
