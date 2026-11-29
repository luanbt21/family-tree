<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { createEdge, updateEdge } from "$lib/api.remote";
  import RichName from "$lib/components/rich-name.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Combobox } from "$lib/components/ui/combobox";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { m } from "$lib/paraglide/messages.js";
  import { parsePartialDate, yearOf } from "$lib/utils/dates";
  import { generationNumbers } from "$lib/utils/generations";
  import { fullName, type Person } from "$lib/utils/person";
  import { blockedTargets, linkWarnings, toEdge, type LinkKind } from "$lib/utils/relations";
  import { attempt } from "$lib/utils/toast-error";
  import type { TreeLayoutEdge } from "$lib/utils/tree-layout";
  import { MousePointerClick, TriangleAlert } from "@lucide/svelte";
  import { toast } from "svelte-sonner";
  import { linkErrorLabels, linkKindLabels, linkPreviews, linkWarningLabels } from "./link-labels";
  import type { LinkDraft } from "./types";

  interface Props {
    open: boolean;
    draft: LinkDraft;
    nodes: Person[];
    edges: TreeLayoutEdge[];
    sourceId: string;
    /** An existing marriage to edit; null to link two people. */
    edge: TreeLayoutEdge | null;
    /** Close the dialog and let the person be clicked on the tree. */
    onpick: () => void;
  }

  let {
    open = $bindable(),
    draft = $bindable(),
    nodes,
    edges,
    sourceId,
    edge,
    onpick,
  }: Props = $props();

  const selectClass =
    "h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-3";
  const kinds: LinkKind[] = ["PARENT", "CHILD", "SPOUSE"];

  const people = $derived(new Map(nodes.map((n) => [n.id, n])));
  const nameOf = (id: string) => {
    const person = people.get(id);
    return person ? fullName(person) : "";
  };
  const sourceName = $derived(nameOf(sourceId));
  const spouseName = $derived(
    edge ? nameOf(edge.sourceId === sourceId ? edge.targetId : edge.sourceId) : "",
  );

  const isSpouse = $derived(Boolean(edge) || draft.kind === "SPOUSE");
  // Only worked out while someone is choosing, as it looks at the whole tree.
  const linking = $derived(open && !edge);
  const blocked = $derived(
    linking ? blockedTargets(people, edges, sourceId, draft.kind) : new Map<string, never>(),
  );
  const generations = $derived(
    generationNumbers(
      nodes.map((n) => n.id),
      edges,
    ),
  );

  /** Tells apart people who share a name, or says why one cannot be chosen. */
  function describe(person: Person) {
    const problem = blocked.get(person.id);
    if (problem) return linkErrorLabels[problem]();
    const born = yearOf(person.birthDate);
    return [
      born ? m.born_year({ year: born }) : "",
      m.generation_label({ number: generations.get(person.id) ?? 1 }),
      person.gender === "MALE" ? m.gender_male() : m.gender_female(),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  const options = $derived(
    linking
      ? nodes
          .filter((n) => n.id !== sourceId)
          .map((n) => ({
            value: n.id,
            label: fullName(n),
            description: describe(n),
            disabled: blocked.has(n.id),
          }))
          // People who can be linked come first.
          .sort((a, b) => Number(a.disabled) - Number(b.disabled))
      : [],
  );

  const target = $derived(linking ? people.get(draft.targetId) : undefined);
  const problem = $derived(target ? blocked.get(target.id) : undefined);
  const warnings = $derived(
    target && !problem ? linkWarnings(people, edges, toEdge(draft.kind, sourceId, target.id)) : [],
  );

  let saving = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving || problem) return;
    if (!edge && !draft.targetId) return void toast.error(m.target_member_required_error());
    if (isSpouse && draft.married.trim() && !parsePartialDate(draft.married)) {
      return void toast.error(m.date_format_error({ value: draft.married }));
    }

    const marriage = {
      married: draft.married.trim() || null,
      divorced: draft.divorced,
      order: draft.order ? Number(draft.order) : null,
    };

    saving = true;
    // One request, so a link is never left behind without its details.
    const ok = await attempt(m.relationship_failed(), () =>
      edge
        ? updateEdge({ id: edge.id, ...marriage })
        : createEdge({
            ...toEdge(draft.kind, sourceId, draft.targetId),
            ...(isSpouse ? marriage : {}),
          }),
    );
    // Reload even after a failure: it may be because someone else changed the tree.
    await invalidateAll();
    saving = false;
    if (ok) {
      toast.success(m.relationship_success());
      open = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90dvh] overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title class="font-serif text-2xl font-bold">
        {edge ? m.marriage_details_title() : m.establish_relation_title()}
      </Dialog.Title>
      <Dialog.Description>
        {#if edge}
          {m.marriage_of({ name: sourceName, other: spouseName })}
        {:else}
          <RichName message={m.establish_relation_desc} name={sourceName} />
        {/if}
      </Dialog.Description>
    </Dialog.Header>

    <form onsubmit={save} class="space-y-4">
      {#if !edge}
        <fieldset class="space-y-2">
          <legend class="text-sm font-medium mb-2">
            {m.link_kind_label({ name: sourceName })}
          </legend>
          <div class="grid grid-cols-3 gap-1 rounded-3xl bg-input/50 p-1">
            {#each kinds as kind (kind)}
              <label
                class="cursor-pointer rounded-3xl py-1.5 text-center text-sm has-checked:bg-background has-checked:font-semibold has-checked:shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/30"
              >
                <input
                  type="radio"
                  name="link-kind"
                  class="sr-only"
                  value={kind}
                  bind:group={draft.kind}
                />
                {linkKindLabels[kind]()}
              </label>
            {/each}
          </div>
        </fieldset>

        <div class="space-y-2">
          <Label for="rel-target">{m.link_target_label()}</Label>
          <div class="flex gap-2">
            <div class="flex-1 min-w-0">
              <Combobox
                id="rel-target"
                bind:value={draft.targetId}
                {options}
                placeholder={m.choose_target_placeholder()}
                searchPlaceholder={m.search_target_placeholder()}
              />
            </div>
            <Button type="button" variant="outline" class="gap-1" onclick={onpick}>
              <MousePointerClick class="h-4 w-4" />
              <span>{m.pick_on_tree()}</span>
            </Button>
          </div>
        </div>

        <div class="space-y-2 text-sm empty:hidden" aria-live="polite">
          {#if problem}
            <p class="text-destructive">{linkErrorLabels[problem]()}</p>
          {:else if target}
            <p class="font-medium">
              {linkPreviews[draft.kind][target.gender]({
                name: sourceName,
                other: fullName(target),
              })}
            </p>
            {#each warnings as warning (warning)}
              <p class="flex items-start gap-2 text-amber-700 dark:text-amber-400">
                <TriangleAlert class="h-4 w-4 shrink-0 mt-0.5" />
                <span>{linkWarningLabels[warning]()}</span>
              </p>
            {/each}
          {/if}
        </div>
      {/if}

      {#if isSpouse}
        <div class="grid grid-cols-2 gap-4">
          <div class="space-y-2">
            <Label for="rel-married">{m.married_date_label()}</Label>
            <Input
              id="rel-married"
              placeholder={m.partial_date_hint()}
              bind:value={draft.married}
            />
          </div>
          <div class="space-y-2">
            <Label for="rel-order">{m.marriage_order_label()}</Label>
            <select id="rel-order" class={selectClass} bind:value={draft.order}>
              <option value="">{m.marriage_order_unset()}</option>
              <!-- Six choices, or more if this marriage already has a higher number. -->
              {#each { length: Math.max(6, Number(draft.order)) }, index (index)}
                <option value={String(index + 1)}>
                  {m.marriage_order_value({ number: index + 1 })}
                </option>
              {/each}
            </select>
          </div>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="h-4 w-4 rounded accent-primary text-primary"
            bind:checked={draft.divorced}
          />
          {m.divorced_label()}
        </label>
      {/if}

      <div class="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" onclick={() => (open = false)}>{m.cancel()}</Button>
        <Button type="submit" disabled={saving || Boolean(problem)}>
          {edge ? m.save_changes() : m.establish_connection_btn()}
        </Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
