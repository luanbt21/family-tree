<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import { m } from "$lib/paraglide/messages.js";
  import { yearOf } from "$lib/utils/dates";
  import { generationNumbers } from "$lib/utils/generations";
  import { fullName, photoUrl, type Person } from "$lib/utils/person";
  import { computeTreeLayout, type TreeLayoutEdge } from "$lib/utils/tree-layout";
  import { indexRelations, visibleNodeIds } from "$lib/utils/tree-visibility";
  import { ChevronDown, ChevronUp, EyeOff, Maximize2, ZoomIn, ZoomOut } from "@lucide/svelte";
  import { tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  interface Props {
    nodes: Person[];
    edges: TreeLayoutEdge[];
    selectedId?: string | null;
    focusedRootId?: string | null;
    cognatesRootId?: string | null;
    hidden?: SvelteSet<string>;
    /** Present when viewing through a public link, so photos can be fetched. */
    shareToken?: string | null;
    onselect: (id: string) => void;
    onhide?: (id: string) => void;
  }

  let {
    nodes,
    edges,
    selectedId = null,
    focusedRootId = null,
    cognatesRootId = null,
    hidden = new SvelteSet<string>(),
    shareToken = null,
    onselect,
    onhide,
  }: Props = $props();

  const collapsedDescendants = new SvelteSet<string>();
  const collapsedAncestors = new SvelteSet<string>();

  let scale = $state(1);
  let panX = $state(50);
  let panY = $state(50);
  let container: HTMLDivElement | undefined = $state();
  // Fingers or mouse buttons currently down on the canvas, by pointer id.
  const pointers = new Map<number, { x: number; y: number }>();

  const relations = $derived(indexRelations(edges));
  // Numbered over the whole tree, so filtering the view does not renumber anyone.
  const generations = $derived(
    generationNumbers(
      nodes.map((n) => n.id),
      edges,
    ),
  );

  export function currentLayout() {
    return layout;
  }

  const layout = $derived.by(() => {
    const visible = visibleNodeIds(
      nodes.map((n) => n.id),
      edges,
      { collapsedDescendants, collapsedAncestors, hidden, focusedRootId, cognatesRootId },
    );
    return computeTreeLayout(
      nodes.filter((n) => visible.has(n.id)),
      edges.filter((e) => visible.has(e.sourceId) && visible.has(e.targetId)),
    );
  });

  function zoomAt(clientX: number, clientY: number, wanted: number) {
    const next = Math.max(0.1, Math.min(wanted, 2.5));
    if (container) {
      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      panX = x - (x - panX) * (next / scale);
      panY = y - (y - panY) * (next / scale);
    }
    scale = next;
  }

  function zoomFromCentre(factor: number) {
    const rect = container?.getBoundingClientRect();
    if (rect) zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, scale * factor);
  }

  export function fitView() {
    if (!container || layout.renderNodes.length === 0) return;
    const minX = Math.min(...layout.renderNodes.map((n) => n.x));
    const maxX = Math.max(...layout.renderNodes.map((n) => n.x + n.width));
    const minY = Math.min(...layout.renderNodes.map((n) => n.y));
    const maxY = Math.max(...layout.renderNodes.map((n) => n.y + n.height));
    const rect = container.getBoundingClientRect();

    scale = Math.max(
      0.3,
      Math.min(rect.width / (maxX - minX + 100), rect.height / (maxY - minY + 100), 1.2),
    );
    panX = (rect.width - (maxX - minX) * scale) / 2 - minX * scale;
    // Centre vertically, but never slide under the toolbar.
    panY = Math.max(64, (rect.height - (maxY - minY) * scale) / 2) - minY * scale;
  }

  /** Brings a person into view, opening whatever is hiding them first. */
  export async function centerOn(id: string) {
    if (!layout.renderNodes.some((n) => n.id === id)) {
      collapsedDescendants.clear();
      collapsedAncestors.clear();
      hidden.delete(id);
      await tick();
    }
    const node = layout.renderNodes.find((n) => n.id === id);
    if (!node || !container) return;

    const rect = container.getBoundingClientRect();
    if (scale < 0.5 || scale > 1.5) scale = 0.9;
    panX = rect.width / 2 - (node.x + node.width / 2) * scale;
    panY = rect.height / 2 - (node.y + node.height / 2) * scale;
  }

  function handlePointerDown(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    // A mouse drag on a card is left alone; a finger may pan from anywhere.
    if (e.pointerType === "mouse" && target.closest(".node-card")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function handlePointerMove(e: PointerEvent) {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const current = { x: e.clientX, y: e.clientY };

    if (pointers.size === 1) {
      panX += current.x - previous.x;
      panY += current.y - previous.y;
    } else {
      // Pinch: zoom around the midpoint between this finger and the other.
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(current.x - other.x, current.y - other.y);
      if (before > 0) {
        zoomAt((current.x + other.x) / 2, (current.y + other.y) / 2, scale * (after / before));
      }
    }
    pointers.set(e.pointerId, current);
  }

  const handlePointerEnd = (e: PointerEvent) => pointers.delete(e.pointerId);

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? scale * 1.1 : scale / 1.1);
  }

  function toggle(set: SvelteSet<string>, id: string) {
    if (!set.delete(id)) set.add(id);
  }

  $effect(() => {
    // Fit once when first shown; later edits must not move the view.
    const timer = setTimeout(() => untrack(fitView), 100);
    return () => clearTimeout(timer);
  });

  const roundButton =
    "absolute w-6 h-6 rounded-full bg-background border shadow-md flex items-center justify-center cursor-pointer hover:bg-muted z-20 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity";
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={container}
  class="flex-1 min-h-0 bg-muted/30 select-none touch-none outline-none relative overflow-hidden cursor-grab active:cursor-grabbing"
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerEnd}
  onpointercancel={handlePointerEnd}
  onpointerleave={handlePointerEnd}
  onwheel={handleWheel}
>
  <div
    class="absolute inset-0 origin-top-left"
    style="transform: translate({panX}px, {panY}px) scale({scale});"
  >
    <svg class="absolute overflow-visible w-full h-full pointer-events-none">
      {#each layout.renderEdges as edge (edge.id)}
        <path
          d={edge.path}
          fill="none"
          stroke={edge.type === "SPOUSE" ? "#f43f5e" : "#94a3b8"}
          stroke-width={edge.type === "SPOUSE" ? 3 : 2}
          stroke-dasharray={edge.type === "SPOUSE" ? "5,5" : "none"}
        >
          <title
            >{edge.type === "SPOUSE" ? m.arrow_spouse_link() : m.arrow_parent_child_link()}</title
          >
        </path>
      {/each}
    </svg>

    {#each layout.renderNodes as node (node.id)}
      {@const person = node.data as Person}
      {@const born = yearOf(person.birthDate)}
      <div
        style="left: {node.x}px; top: {node.y}px; width: {node.width}px; height: {node.height}px;"
        class="absolute node-card group"
      >
        {#if relations.parents.has(node.id)}
          <button
            type="button"
            class="{roundButton} -top-3 left-1/2 -translate-x-1/2"
            onclick={() => {
              toggle(collapsedAncestors, node.id);
              centerOn(node.id);
            }}
            title={collapsedAncestors.has(node.id) ? m.expand_ancestors() : m.collapse_ancestors()}
          >
            {#if collapsedAncestors.has(node.id)}
              <ChevronUp class="h-3.5 w-3.5 text-emerald-600" />
            {:else}
              <ChevronDown class="h-3.5 w-3.5 text-rose-600" />
            {/if}
          </button>
        {/if}

        {#if onhide}
          <button
            type="button"
            class="{roundButton} -top-3 -right-3"
            onclick={() => onhide(node.id)}
            title={m.hide_member_subtree()}
          >
            <EyeOff class="h-3 w-3 text-rose-500" />
          </button>
        {/if}

        <button
          type="button"
          class="w-full h-full rounded-2xl border-2 border-t-4 p-2.5 flex items-center gap-2 text-left cursor-pointer shadow-sm hover:shadow-lg transition-shadow focus-visible:ring-2 focus-visible:ring-ring {selectedId ===
          node.id
            ? 'border-primary/90 bg-primary/5'
            : 'bg-background'} {person.gender === 'MALE'
            ? 'border-t-blue-500'
            : 'border-t-rose-500'} {person.deceased ? 'opacity-85' : ''}"
          onclick={() => onselect(node.id)}
        >
          {#if person.photoVersion}
            <img
              src={photoUrl(person, shareToken)}
              alt=""
              class="h-12 w-12 shrink-0 rounded-full object-cover"
              draggable="false"
            />
          {/if}
          <span class="min-w-0 flex-1">
            <span class="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
              <span>{m.generation_label({ number: generations.get(node.id) ?? 1 })}</span>
              {#if person.deceased}
                <span class="font-semibold border border-zinc-400/30 px-1 rounded uppercase">
                  {m.deceased()}
                </span>
              {/if}
            </span>
            <span class="block font-serif font-bold text-sm line-clamp-2">{fullName(person)}</span>
            <span class="block text-xs text-muted-foreground">
              {born ?? "?"}{#if person.deceased}
                {" "}- {yearOf(person.deathDate) ?? "?"}{/if}
            </span>
          </span>
        </button>

        {#if relations.children.has(node.id)}
          <button
            type="button"
            class="{roundButton} -bottom-3 left-1/2 -translate-x-1/2"
            onclick={() => toggle(collapsedDescendants, node.id)}
            title={collapsedDescendants.has(node.id) ? m.expand_branch() : m.collapse_branch()}
          >
            {#if collapsedDescendants.has(node.id)}
              <ChevronDown class="h-3.5 w-3.5 text-emerald-600" />
            {:else}
              <ChevronUp class="h-3.5 w-3.5 text-rose-600" />
            {/if}
          </button>
        {/if}
      </div>
    {/each}
  </div>

  <div
    class="absolute bottom-6 left-6 flex flex-col gap-2 z-10 bg-background/80 backdrop-blur-md p-2 rounded-xl shadow-lg border"
  >
    <Button variant="ghost" size="icon" onclick={() => zoomFromCentre(1.2)} title={m.zoom_in()}>
      <ZoomIn class="h-4 w-4" />
    </Button>
    <Button
      variant="ghost"
      size="icon"
      onclick={() => zoomFromCentre(1 / 1.2)}
      title={m.zoom_out()}
    >
      <ZoomOut class="h-4 w-4" />
    </Button>
    <Button variant="ghost" size="icon" onclick={fitView} title={m.fit_view()}>
      <Maximize2 class="h-4 w-4" />
    </Button>
  </div>
</div>
