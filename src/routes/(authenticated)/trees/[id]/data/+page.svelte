<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/state";
  import { createShareLink, importPeople, removeShareLink } from "$lib/api.remote";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { m } from "$lib/paraglide/messages.js";
  import { downloadFile } from "$lib/utils/svg-export";
  import { attempt } from "$lib/utils/toast-error";
  import { fromCsv, fromGedcom, toCsv, toGedcom, type TransferData } from "$lib/utils/transfer";
  import { toast } from "svelte-sonner";

  let { data } = $props();

  let preview = $state<TransferData | null>(null);
  let busy = $state(false);
  let fileInput: HTMLInputElement | undefined = $state();

  const shareUrl = $derived(data.shareToken ? `${page.url.origin}/share/${data.shareToken}` : "");

  async function share(action: () => Promise<unknown>) {
    if (await attempt(m.share_failed(), action)) await invalidateAll();
  }

  async function copy() {
    await navigator.clipboard.writeText(shareUrl);
    toast.success(m.link_copied());
  }

  function exportData() {
    return {
      people: data.tree.nodes.map((n: any) => ({ ...n, ref: n.id })),
      links: data.tree.nodes
        .flatMap((n: any) => n.relationsAsSource)
        .map((e: any) => ({ sourceRef: e.sourceId, targetRef: e.targetId, type: e.type })),
    };
  }

  async function chooseFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    preview = null;
    if (!file) return;
    if (file.size > 2_000_000) return void toast.error(m.import_too_large());
    const text = await file.text();
    preview = /\.ged(com)?$/i.test(file.name) ? fromGedcom(text) : fromCsv(text);
  }

  async function runImport() {
    if (!preview) return;
    busy = true;
    const { people, links } = preview;
    const ok = await attempt(m.import_failed(), async () => {
      const result = await importPeople({ treeId: data.tree.id, people, links });
      toast.success(m.import_success({ count: result.people }));
    });
    busy = false;
    if (!ok) return;
    preview = null;
    if (fileInput) fileInput.value = "";
    await invalidateAll();
  }
</script>

<div class="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex-1 min-h-0 w-full space-y-6 overflow-y-auto">
  {#if data.role === "OWNER"}
    <Card class="p-6 space-y-3">
      <h3 class="font-serif text-xl font-bold">{m.share_title()}</h3>
      <p class="text-sm text-muted-foreground">{m.share_desc()}</p>
      {#if data.shareToken}
        <div class="flex flex-wrap gap-2">
          <Input class="flex-1 min-w-56" readonly value={shareUrl} aria-label={m.share_title()} />
          <Button onclick={copy}>{m.copy_link()}</Button>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onclick={() =>
              confirm(m.share_replace_confirm()) && share(() => createShareLink(data.tree.id))}
          >
            {m.share_replace()}
          </Button>
          <Button
            variant="ghost"
            class="text-destructive"
            onclick={() => share(() => removeShareLink(data.tree.id))}
          >
            {m.share_stop()}
          </Button>
        </div>
      {:else}
        <Button onclick={() => share(() => createShareLink(data.tree.id))}>
          {m.share_create()}
        </Button>
      {/if}
    </Card>
  {/if}

  <Card class="p-6 space-y-3">
    <h3 class="font-serif text-xl font-bold">{m.export_title()}</h3>
    <p class="text-sm text-muted-foreground">{m.export_desc()}</p>
    <div class="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onclick={() => downloadFile("family-tree.csv", toCsv(exportData()), "text/csv")}
      >
        {m.export_csv()}
      </Button>
      <Button
        variant="outline"
        onclick={() => downloadFile("family-tree.ged", toGedcom(exportData()), "text/plain")}
      >
        {m.export_gedcom()}
      </Button>
    </div>
  </Card>

  {#if data.role !== "VIEWER"}
    <Card class="p-6 space-y-3">
      <h3 class="font-serif text-xl font-bold">{m.import_title()}</h3>
      <p class="text-sm text-muted-foreground">{m.import_desc()}</p>
      <pre
        class="text-xs bg-muted/50 rounded-lg p-3 overflow-x-auto">id,last_name,first_name,gender,birth_date,parent_ids,spouse_ids
1,Nguyễn,An,male,1930,,2
2,Trần,Bình,female,1932,,
3,Nguyễn,Cường,male,12/05/1955,1;2,</pre>
      <input
        bind:this={fileInput}
        type="file"
        accept=".csv,.ged,.gedcom,text/csv"
        class="block text-sm"
        aria-label={m.import_title()}
        onchange={chooseFile}
      />
      {#if preview}
        <p class="text-sm font-semibold">
          {m.import_preview({ people: preview.people.length, links: preview.links.length })}
        </p>
        {#if preview.warnings.length > 0}
          <ul class="text-xs text-amber-600 max-h-40 overflow-y-auto list-disc pl-4">
            {#each preview.warnings as warning, i (i)}
              <li>{warning}</li>
            {/each}
          </ul>
        {/if}
        <Button onclick={runImport} disabled={busy || preview.people.length === 0}>
          {m.import_btn()}
        </Button>
      {/if}
    </Card>
  {/if}
</div>
