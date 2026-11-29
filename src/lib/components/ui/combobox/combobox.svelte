<script lang="ts">
  import { browser } from "$app/environment";
  import { Button } from "$lib/components/ui/button/index.js";
  import * as Command from "$lib/components/ui/command/index.js";
  import * as Drawer from "$lib/components/ui/drawer/index.js";
  import * as Popover from "$lib/components/ui/popover/index.js";
  import { m } from "$lib/paraglide/messages.js";
  import { matchesSearch } from "$lib/utils/search";
  import { cn } from "$lib/utils.js";
  import { onMount } from "svelte";

  interface Option {
    value: string;
    label: string;
    /** A second line, e.g. to tell two people with the same name apart. */
    description?: string;
    disabled?: boolean;
  }

  let {
    value = $bindable(""),
    options = [] as Option[],
    placeholder = "Select option...",
    searchPlaceholder = "Search options...",
    emptyText = m.no_options_found(),
    disabled = false,
    id,
  } = $props();

  let open = $state(false);
  let isDesktop = $state(false);

  function checkScreenSize() {
    isDesktop = window.innerWidth >= 768;
  }

  onMount(() => {
    if (browser) {
      checkScreenSize();
      window.addEventListener("resize", checkScreenSize);
      return () => window.removeEventListener("resize", checkScreenSize);
    }
  });

  const selectedLabel = $derived(
    options.find((opt) => String(opt.value) === String(value))?.label || placeholder,
  );

  let search = $state("");
  // Filtered here so the given order is kept, and only labels are searched: values are often IDs.
  const matches = $derived(options.filter((opt) => matchesSearch(opt.label, search)));

  function handleSelect(val: string) {
    value = val;
    open = false;
    search = "";
  }

  function handleOpenChange(next: boolean) {
    if (!next) search = "";
  }
</script>

{#snippet trigger({ props }: { props: any })}
  <Button
    {...props}
    {id}
    variant="outline"
    class={cn("w-full justify-start text-left font-normal", props.class)}
    {disabled}
  >
    <span class="truncate">{selectedLabel}</span>
  </Button>
{/snippet}

{#snippet content()}
  <Command.Root shouldFilter={false}>
    <Command.Input placeholder={searchPlaceholder} bind:value={search} />
    <Command.List>
      <Command.Empty>{emptyText}</Command.Empty>
      <Command.Group>
        {#each matches as opt (opt.value)}
          <Command.Item
            value={opt.value}
            disabled={opt.disabled}
            class="data-disabled:opacity-60"
            onSelect={() => handleSelect(opt.value)}
          >
            {#if opt.description}
              <span class="min-w-0">
                <span class="block truncate">{opt.label}</span>
                <span class="block text-xs text-muted-foreground">{opt.description}</span>
              </span>
            {:else}
              {opt.label}
            {/if}
          </Command.Item>
        {/each}
      </Command.Group>
    </Command.List>
  </Command.Root>
{/snippet}

{#if isDesktop}
  <Popover.Root bind:open onOpenChange={handleOpenChange}>
    <Popover.Trigger class="w-full">
      {#snippet child({ props })}
        {@render trigger({ props })}
      {/snippet}
    </Popover.Trigger>
    <Popover.Content
      class="w-(--bits-popover-anchor-width) min-w-(--bits-popover-anchor-width) p-0"
      align="start"
    >
      {@render content()}
    </Popover.Content>
  </Popover.Root>
{:else}
  <Drawer.Root bind:open onOpenChange={handleOpenChange}>
    <Drawer.Trigger class="w-full">
      {#snippet child({ props })}
        {@render trigger({ props })}
      {/snippet}
    </Drawer.Trigger>
    <Drawer.Content>
      <div class="mt-4 border-t">
        {@render content()}
      </div>
    </Drawer.Content>
  </Drawer.Root>
{/if}
