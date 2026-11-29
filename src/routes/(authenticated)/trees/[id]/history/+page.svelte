<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { restoreNode } from "$lib/api.remote";
  import { Button } from "$lib/components/ui/button";
  import { m } from "$lib/paraglide/messages.js";
  import { getLocale } from "$lib/paraglide/runtime";
  import { fullName } from "$lib/utils/person";
  import { attempt } from "$lib/utils/toast-error";
  import { toast } from "svelte-sonner";

  let { data } = $props();

  const labels: Record<string, () => string> = {
    "node.create": m.activity_node_create,
    "node.update": m.activity_node_update,
    "node.delete": m.activity_node_delete,
    "node.restore": m.activity_node_restore,
    "edge.parent.create": m.activity_parent_link,
    "edge.parent.delete": m.activity_parent_unlink,
    "edge.spouse.create": m.activity_spouse_link,
    "edge.spouse.delete": m.activity_spouse_unlink,
    "edge.update": m.activity_edge_update,
    // Entries written before the kind of link was recorded.
    "edge.create": m.activity_edge_create,
    "edge.delete": m.activity_edge_delete,
    "member.add": m.activity_member_add,
    "member.role": m.activity_member_role,
    "member.remove": m.activity_member_remove,
    "tree.import": m.activity_import,
    "tree.share": m.activity_share,
    "tree.unshare": m.activity_unshare,
  };

  const when = (date: Date) =>
    new Date(date).toLocaleString(getLocale() === "vn" ? "vi-VN" : "en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "medium",
      timeStyle: "short",
    });

  async function restore(id: string) {
    if (!(await attempt(m.restore_failed(), () => restoreNode(id)))) return;
    toast.success(m.member_restored_toast());
    await invalidateAll();
  }
</script>

<div class="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex-1 min-h-0 w-full space-y-8 overflow-y-auto">
  <section class="space-y-3">
    <h3 class="font-serif text-2xl font-bold">{m.deleted_title()}</h3>
    {#if data.deleted.length === 0}
      <p class="text-sm text-muted-foreground">{m.deleted_empty()}</p>
    {:else}
      <ul class="border rounded-xl divide-y bg-background">
        {#each data.deleted as person (person.id)}
          <li class="flex items-center justify-between gap-2 p-3 text-sm">
            <span>
              <span class="font-semibold">{fullName(person)}</span>
              <span class="block text-xs text-muted-foreground">{when(person.deletedAt!)}</span>
            </span>
            {#if data.role !== "VIEWER"}
              <Button variant="outline" size="sm" onclick={() => restore(person.id)}>
                {m.restore_btn()}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="space-y-3">
    <h3 class="font-serif text-2xl font-bold">{m.history_title()}</h3>
    {#if data.activity.length === 0}
      <p class="text-sm text-muted-foreground">{m.history_empty()}</p>
    {:else}
      <ul class="border rounded-xl divide-y bg-background">
        {#each data.activity as entry (entry.id)}
          <li class="p-3 text-sm">
            <span class="font-semibold">{entry.userName}</span>
            {labels[entry.action]?.() ?? entry.action}
            {entry.subject}
            <span class="block text-xs text-muted-foreground">{when(entry.createdAt)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>
