<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { deleteEdge, deleteNode } from "$lib/api.remote";
  import PersonPanel from "$lib/components/tree/person-panel.svelte";
  import TreeCanvas from "$lib/components/tree/tree-canvas.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Combobox } from "$lib/components/ui/combobox";
  import { m } from "$lib/paraglide/messages.js";
  import { formatPartialDate } from "$lib/utils/dates";
  import { fullName, marriageDetails } from "$lib/utils/person";
  import { blockedTargets } from "$lib/utils/relations";
  import { downloadFile, printSvg, treeToSvg } from "$lib/utils/svg-export";
  import { attempt } from "$lib/utils/toast-error";
  import type { TreeLayoutEdge } from "$lib/utils/tree-layout";
  import { indexRelations } from "$lib/utils/tree-visibility";
  import { Download, Eye, EyeOff, Info, Plus, Printer, X } from "@lucide/svelte";
  import { tick } from "svelte";
  import { toast } from "svelte-sonner";
  import { SvelteSet } from "svelte/reactivity";
  import { linkErrorLabels } from "./components/link-labels";
  import MemberDialog from "./components/member-dialog.svelte";
  import RelationshipDialog from "./components/relationship-dialog.svelte";
  import type { LinkDraft, PendingRelation } from "./components/types";

  let { data } = $props();

  let canvas: TreeCanvas | undefined = $state();
  let selectedId = $state<string | null>(null);
  let focusedRootId = $state<string | null>(null);
  let cognatesRootId = $state<string | null>(null);
  const hidden = new SvelteSet<string>();
  // On small screens the sidebar is a sheet, so the hidden-people list needs a toggle.
  let showHiddenPanel = $state(false);
  let searchId = $state("");

  let memberOpen = $state(false);
  let editingId = $state<string | null>(null);
  let pendingRelation = $state<PendingRelation | null>(null);

  let relationOpen = $state(false);
  let relationSourceId = $state("");
  let relationEdge = $state<TreeLayoutEdge | null>(null);
  let linkDraft = $state<LinkDraft>({
    kind: "CHILD",
    targetId: "",
    married: "",
    divorced: false,
    order: "",
  });
  /** The link dialog is set aside while the other person is clicked on the tree. */
  let picking = $state(false);

  const canEdit = $derived(data.role !== "VIEWER");
  const edges = $derived<TreeLayoutEdge[]>(
    data.tree.nodes.flatMap((n: any) => n.relationsAsSource),
  );
  const selected = $derived(data.tree.nodes.find((n: any) => n.id === selectedId));
  const editing = $derived(data.tree.nodes.find((n: any) => n.id === editingId) ?? null);
  const nameOf = (id: string | null) => {
    const node = data.tree.nodes.find((n: any) => n.id === id);
    return node ? fullName(node) : "";
  };

  const pick = $derived.by(() => {
    if (!picking) return null;
    const people = new Map<string, unknown>(data.tree.nodes.map((n: any) => [n.id, n]));
    const problems = blockedTargets(people, edges, relationSourceId, linkDraft.kind);
    return {
      blocked: new Map([...problems].map(([id, problem]) => [id, linkErrorLabels[problem]()])),
      onpick: (id: string) => endPick(id),
    };
  });
  const pickPrompts = {
    PARENT: m.pick_parent_prompt,
    CHILD: m.pick_child_prompt,
    SPOUSE: m.pick_spouse_prompt,
  };

  function startPick() {
    relationOpen = false;
    picking = true;
  }

  /** Back to the dialog, with the person if one was clicked. */
  function endPick(targetId?: string) {
    picking = false;
    if (targetId) linkDraft.targetId = targetId;
    relationOpen = true;
  }

  async function reveal(id: string) {
    selectedId = id;
    await tick();
    canvas?.centerOn(id);
  }

  async function search(id: string) {
    if (!id) return;
    focusedRootId = null;
    cognatesRootId = null;
    // While picking, search only brings the person into view; clicking them picks.
    if (picking) {
      await tick();
      await canvas?.centerOn(id);
    } else {
      await reveal(id);
    }
    searchId = "";
  }

  function hide(id: string) {
    hidden.add(id);
    if (selectedId === id) selectedId = null;
    toast.success(m.member_hidden_toast());
  }

  function unhide(id: string) {
    hidden.delete(id);
    toast.success(m.member_restored_toast());
  }

  function openMember(id: string | null, relation: PendingRelation | null = null) {
    editingId = id;
    pendingRelation = relation;
    memberOpen = true;
  }

  function quickAdd(type: PendingRelation["type"], gender?: "MALE" | "FEMALE") {
    if (!selectedId) return;
    if (type === "SIBLING" && !indexRelations(edges).parents.has(selectedId)) {
      toast.error(m.cannot_add_sibling_error());
      return;
    }
    if (type === "PARENT" && (indexRelations(edges).parents.get(selectedId)?.length ?? 0) >= 2) {
      toast.error(m.two_parents_error({ name: nameOf(selectedId) }));
      return;
    }
    openMember(null, { type, sourceId: selectedId, gender });
  }

  function openRelation(edge: TreeLayoutEdge | null) {
    if (!selectedId) return;
    relationSourceId = selectedId;
    relationEdge = edge;
    const details = marriageDetails(edge?.metadata);
    linkDraft = {
      kind: edge ? "SPOUSE" : "CHILD",
      targetId: "",
      married: formatPartialDate(details.married),
      divorced: details.divorced,
      order: edge?.order ? String(edge.order) : "",
    };
    relationOpen = true;
  }

  async function removeMember(id: string) {
    if (!confirm(m.delete_member_confirm())) return;
    const ok = await attempt(m.delete_member_failed(), () => deleteNode(id));
    if (!ok) return;
    toast.success(m.delete_member_success());
    selectedId = null;
    await invalidateAll();
  }

  /** Names both people, so the wrong link is not removed by accident. */
  function unlinkQuestion({ sourceId, targetId, type, order, metadata }: TreeLayoutEdge) {
    const [source, target] = [nameOf(sourceId), nameOf(targetId)];
    if (type === "PARENT_CHILD") return m.unlink_parent_confirm({ parent: source, child: target });

    const question = m.unlink_spouse_confirm({ name: source, other: target });
    const { married, divorced } = marriageDetails(metadata);
    return order || married || divorced ? `${question}\n\n${m.unlink_details_warning()}` : question;
  }

  async function removeRelation(id: string) {
    const edge = edges.find((e) => e.id === id);
    if (!edge || !confirm(unlinkQuestion(edge))) return;
    const ok = await attempt(m.delete_relationship_failed(), () => deleteEdge(id));
    if (!ok) return;
    toast.success(m.delete_relationship_success());
    await invalidateAll();
  }

  const svg = () => treeToSvg(canvas!.currentLayout(), data.tree.name);
</script>

<svelte:window
  onkeydown={(e) => {
    if (picking && e.key === "Escape" && !e.defaultPrevented) endPick();
  }}
/>

<div class="flex-1 flex flex-col md:flex-row min-h-0 relative overflow-hidden">
  <TreeCanvas
    bind:this={canvas}
    nodes={data.tree.nodes}
    {edges}
    selectedId={picking ? relationSourceId : selectedId}
    {focusedRootId}
    {cognatesRootId}
    {hidden}
    {pick}
    onselect={(id) => (selectedId = id)}
    onhide={picking ? undefined : hide}
  />

  <div
    class="absolute top-3 left-3 right-3 md:top-4 md:left-4 md:right-auto z-10 flex flex-wrap items-center gap-2"
  >
    {#if picking}
      <div
        role="status"
        class="flex w-full md:w-auto items-center justify-between gap-2 rounded-3xl border-2 border-sidebar-primary bg-popover py-1 pl-4 pr-1 text-sm font-medium shadow-lg"
      >
        <span>{pickPrompts[linkDraft.kind]({ name: nameOf(relationSourceId) })}</span>
        <Button variant="ghost" size="sm" class="shrink-0" onclick={() => endPick()}>
          {m.cancel()}
        </Button>
      </div>
    {:else if canEdit}
      <Button onclick={() => openMember(null)} class="shadow-lg gap-2">
        <Plus class="h-4 w-4" />
        <span>{m.add_member()}</span>
      </Button>
    {/if}

    <div class="w-52 bg-background rounded-3xl shadow-lg">
      <Combobox
        id="tree-search"
        bind:value={() => searchId, search}
        options={data.tree.nodes.map((n: any) => ({ value: n.id, label: fullName(n) }))}
        placeholder={m.find_person()}
        searchPlaceholder={m.search_family_member_placeholder()}
      />
    </div>

    <Button
      variant="outline"
      size="icon"
      class="shadow-lg bg-background"
      title={m.print_tree()}
      aria-label={m.print_tree()}
      onclick={() => printSvg(svg())}
    >
      <Printer class="h-4 w-4" />
    </Button>
    <Button
      variant="outline"
      size="icon"
      class="shadow-lg bg-background"
      title={m.download_image()}
      aria-label={m.download_image()}
      onclick={() => downloadFile("family-tree.svg", svg(), "image/svg+xml")}
    >
      <Download class="h-4 w-4" />
    </Button>

    {#if focusedRootId}
      <Button
        variant="outline"
        class="shadow-lg gap-2 bg-background"
        onclick={() => (focusedRootId = null)}
      >
        <span>{m.root_focused({ name: nameOf(focusedRootId) })}</span>
        <X class="h-3.5 w-3.5" />
      </Button>
    {/if}
    {#if cognatesRootId}
      <Button
        variant="outline"
        class="shadow-lg gap-2 bg-background"
        onclick={() => (cognatesRootId = null)}
      >
        <span>{m.relatives_focused({ name: nameOf(cognatesRootId) })}</span>
        <X class="h-3.5 w-3.5" />
      </Button>
    {/if}
    {#if hidden.size > 0}
      <Button
        variant="outline"
        class="shadow-lg gap-2 border-dashed bg-background"
        onclick={() => {
          selectedId = null;
          showHiddenPanel = !showHiddenPanel;
        }}
      >
        <EyeOff class="h-4 w-4 text-rose-500" />
        <span>{m.hidden_members_btn({ count: hidden.size })}</span>
      </Button>
    {/if}
  </div>

  <!-- Set aside while picking: it would cover the tree on a phone, and its buttons act elsewhere. -->
  <aside
    class={picking
      ? "hidden"
      : `absolute inset-x-0 bottom-0 max-h-[65%] border-t shadow-2xl z-20 bg-background flex-col min-h-0 md:static md:flex md:w-96 md:max-h-none md:border-t-0 md:border-l md:shadow-none md:z-10 ${
          selected || (showHiddenPanel && hidden.size > 0) ? "flex" : "hidden"
        }`}
  >
    {#if selected}
      <!-- A new panel per person, so one person's comparison does not carry over. -->
      {#key selected.id}
        <PersonPanel
          tree={data.tree}
          person={selected}
          {edges}
          {canEdit}
          focused={focusedRootId === selected.id}
          cognatesOnly={cognatesRootId === selected.id}
          onclose={() => (selectedId = null)}
          onfocus={() => {
            focusedRootId = focusedRootId === selected.id ? null : selected.id;
            reveal(selected.id);
          }}
          oncognates={() => {
            cognatesRootId = cognatesRootId === selected.id ? null : selected.id;
            reveal(selected.id);
          }}
          onhide={() => hide(selected.id)}
          onedit={() => openMember(selected.id)}
          ondelete={() => removeMember(selected.id)}
          onquickadd={quickAdd}
          onlink={() => openRelation(null)}
          oneditmarriage={openRelation}
          onunlink={removeRelation}
        />
      {/key}
    {:else}
      <div
        class="flex-1 hidden md:flex flex-col items-center justify-center p-8 text-center text-muted-foreground"
      >
        <Info class="h-8 w-8 text-muted-foreground/50 mb-3" />
        <h4 class="font-semibold text-sm">{m.select_member_prompt_title()}</h4>
        <p class="text-xs max-w-xs mt-1">{m.select_member_prompt_desc()}</p>
      </div>
      {#if hidden.size > 0}
        <div class="border-t p-6 max-h-[350px] flex flex-col min-h-0 bg-muted/20">
          <h4 class="font-semibold text-sm mb-3">
            {m.hidden_members_sidebar_title({ count: hidden.size })}
          </h4>
          <ul class="overflow-y-auto space-y-2 flex-1 pr-1">
            {#each [...hidden] as id (id)}
              <li
                class="flex items-center justify-between bg-background p-2 rounded-lg border text-xs"
              >
                <span class="font-medium truncate">{nameOf(id)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  class="h-6 w-6 rounded-full"
                  onclick={() => unhide(id)}
                  title={m.unhide_member_tooltip()}
                >
                  <Eye class="h-3.5 w-3.5 text-emerald-600" />
                </Button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    {/if}
  </aside>
</div>

<MemberDialog
  bind:open={memberOpen}
  tree={data.tree}
  member={editing}
  relation={pendingRelation}
  onsaved={(id) => {
    if (!editingId) selectedId = id;
  }}
/>

<RelationshipDialog
  bind:open={relationOpen}
  bind:draft={linkDraft}
  nodes={data.tree.nodes}
  {edges}
  sourceId={relationSourceId}
  edge={relationEdge}
  onpick={startPick}
/>
