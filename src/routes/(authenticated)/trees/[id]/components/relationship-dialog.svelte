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
  import { formatPartialDate, parsePartialDate } from "$lib/utils/dates";
  import { fullName, marriageDetails } from "$lib/utils/person";
  import { attempt } from "$lib/utils/toast-error";
  import { toast } from "svelte-sonner";

  interface Props {
    open: boolean;
    tree: any;
    sourceId: string;
    /** An existing marriage to edit; null to link two people. */
    edge: any;
  }

  let { open = $bindable(), tree, sourceId, edge }: Props = $props();

  const selectClass =
    "h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-3";

  const source = $derived(tree.nodes.find((n: any) => n.id === sourceId));

  let type = $state<"PARENT_CHILD" | "SPOUSE">("PARENT_CHILD");
  let targetId = $state("");
  let married = $state("");
  let divorced = $state(false);
  let order = $state("");

  // Reset each time the dialog opens.
  $effect(() => {
    if (!open) return;
    const details = marriageDetails(edge?.metadata);
    type = edge ? "SPOUSE" : "PARENT_CHILD";
    targetId = "";
    married = formatPartialDate(details.married);
    divorced = details.divorced;
    order = edge?.order ? String(edge.order) : "";
  });

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!edge && !targetId) return void toast.error(m.target_member_required_error());
    if (married.trim() && !parsePartialDate(married)) {
      return void toast.error(m.date_format_error({ value: married }));
    }

    const ok = await attempt(m.relationship_failed(), async () => {
      const id = edge?.id ?? (await createEdge({ sourceId, targetId, type })).id;
      if (type === "SPOUSE") {
        await updateEdge({
          id,
          married: married.trim() || null,
          divorced,
          order: order ? Number(order) : null,
        });
      }
    });
    // A link may have been created even if its details failed, so always reload.
    await invalidateAll();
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
        <RichName message={m.establish_relation_desc} name={source ? fullName(source) : ""} />
      </Dialog.Description>
    </Dialog.Header>

    <form onsubmit={save} class="space-y-4">
      {#if !edge}
        <div class="space-y-2">
          <Label for="rel-type">{m.relationship_type_label()}</Label>
          <select id="rel-type" class={selectClass} bind:value={type}>
            <option value="PARENT_CHILD">{m.parent_child_option()}</option>
            <option value="SPOUSE">{m.spouse_option()}</option>
          </select>
        </div>
        <div class="space-y-2">
          <Label for="rel-target">{m.select_target_member_label()}</Label>
          <Combobox
            id="rel-target"
            bind:value={targetId}
            options={tree.nodes
              .filter((n: any) => n.id !== sourceId)
              .map((n: any) => ({ value: n.id, label: fullName(n) }))}
            placeholder={m.choose_target_placeholder()}
            searchPlaceholder={m.search_target_placeholder()}
          />
        </div>
      {/if}

      {#if type === "SPOUSE"}
        <div class="grid grid-cols-2 gap-4">
          <div class="space-y-2">
            <Label for="rel-married">{m.married_date_label()}</Label>
            <Input id="rel-married" placeholder={m.partial_date_hint()} bind:value={married} />
          </div>
          <div class="space-y-2">
            <Label for="rel-order">{m.marriage_order_label()}</Label>
            <select id="rel-order" class={selectClass} bind:value={order}>
              <option value="">{m.marriage_order_unset()}</option>
              {#each [1, 2, 3, 4, 5, 6] as number (number)}
                <option value={String(number)}>{m.marriage_order_value({ number })}</option>
              {/each}
            </select>
          </div>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="h-4 w-4 rounded accent-primary text-primary"
            bind:checked={divorced}
          />
          {m.divorced_label()}
        </label>
      {/if}

      <div class="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" onclick={() => (open = false)}>{m.cancel()}</Button>
        <Button type="submit">{edge ? m.save_changes() : m.establish_connection_btn()}</Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>
