<script lang="ts">
  import { browser } from "$app/environment";
  import { Button } from "$lib/components/ui/button";
  import { m } from "$lib/paraglide/messages.js";
  import { generationNumbers } from "$lib/utils/generations";
  import type { Person } from "$lib/utils/person";
  import { computeTreeLayout, type Orientation, type TreeLayoutEdge } from "$lib/utils/tree-layout";
  import {
    countRelated,
    indexRelations,
    lineageOf,
    visibleNodeIds,
  } from "$lib/utils/tree-visibility";
  import {
    ArrowDownFromLine,
    ArrowRightFromLine,
    ChevronDown,
    ChevronUp,
    EyeOff,
    Maximize2,
    ZoomIn,
    ZoomOut,
  } from "@lucide/svelte";
  import { tick, untrack } from "svelte";
  import { toast } from "svelte-sonner";
  import { SvelteSet } from "svelte/reactivity";
  import TreeCard from "./tree-card.svelte";
  import TreeMinimap from "./tree-minimap.svelte";

  interface Props {
    nodes: Person[];
    edges: TreeLayoutEdge[];
    selectedId?: string | null;
    focusedRootId?: string | null;
    cognatesRootId?: string | null;
    hidden?: SvelteSet<string>;
    /** Present when viewing through a public link, so photos can be fetched. */
    shareToken?: string | null;
    /** While set, clicking a card picks that person instead of selecting them. */
    pick?: { blocked: Map<string, string>; onpick: (id: string) => void } | null;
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
    pick = null,
    onselect,
    onhide,
  }: Props = $props();

  const MIN_SCALE = 0.1;
  const MAX_SCALE = 2.5;

  const collapsedDescendants = new SvelteSet<string>();
  const collapsedAncestors = new SvelteSet<string>();

  let orientation = $state<Orientation>(
    browser && localStorage.getItem("treeOrientation") === "right" ? "right" : "down",
  );
  let scale = $state(1);
  let panX = $state(50);
  let panY = $state(50);
  let width = $state(0);
  let height = $state(0);
  // Only moves made by the app glide; dragging and pinching must track the hand exactly.
  let gliding = $state(false);
  let glideTimer: ReturnType<typeof setTimeout>;
  let container: HTMLDivElement | undefined = $state();

  // Fingers or mouse buttons currently down on the canvas, by pointer id.
  const pointers = new Map<number, { x: number; y: number }>();
  let travelled = 0;

  const relations = $derived(indexRelations(edges));
  // Numbered over the whole tree, so filtering the view does not renumber anyone.
  const generations = $derived(
    generationNumbers(
      nodes.map((n) => n.id),
      edges,
    ),
  );

  const layout = $derived.by(() => {
    const visible = visibleNodeIds(
      nodes.map((n) => n.id),
      edges,
      { collapsedDescendants, collapsedAncestors, hidden, focusedRootId, cognatesRootId },
    );
    return computeTreeLayout(
      nodes.filter((n) => visible.has(n.id)),
      edges.filter((e) => visible.has(e.sourceId) && visible.has(e.targetId)),
      orientation,
    );
  });

  // Not shown while picking, when dimming means "cannot be picked".
  const lineage = $derived(selectedId && !pick ? lineageOf(selectedId, edges) : null);
  const dimmed = (id: string) =>
    pick ? id !== selectedId && pick.blocked.has(id) : Boolean(lineage && !lineage.has(id));
  const onLine = (edge: (typeof layout.renderEdges)[number]) =>
    Boolean(lineage?.has(edge.to) && edge.from.some((id) => lineage.has(id)));
  // Highlighted lines are drawn last, on top of the ones they share a route with.
  const lines = $derived(
    [...layout.renderEdges].sort((a, b) => Number(onLine(a)) - Number(onLine(b))),
  );

  const bounds = $derived.by(() => {
    const boxes = layout.renderNodes;
    const pad = 60;
    const x = Math.min(...boxes.map((n) => n.x), 0) - pad;
    const y = Math.min(...boxes.map((n) => n.y), 0) - pad;
    return {
      x,
      y,
      width: Math.max(...boxes.map((n) => n.x + n.width), 0) - x + pad,
      height: Math.max(...boxes.map((n) => n.y + n.height), 0) - y + pad,
    };
  });
  const view = $derived({
    x: -panX / scale,
    y: -panY / scale,
    width: width / scale,
    height: height / scale,
  });
  const overflows = $derived(
    layout.renderNodes.some(
      (n) =>
        n.x + n.width < view.x ||
        n.y + n.height < view.y ||
        n.x > view.x + view.width ||
        n.y > view.y + view.height,
    ),
  );

  export function currentLayout() {
    return layout;
  }

  function glide() {
    gliding = true;
    clearTimeout(glideTimer);
    glideTimer = setTimeout(() => (gliding = false), 300);
  }

  function zoomAt(x: number, y: number, wanted: number) {
    const next = Math.max(MIN_SCALE, Math.min(wanted, MAX_SCALE));
    panX = x - (x - panX) * (next / scale);
    panY = y - (y - panY) * (next / scale);
    scale = next;
  }

  const local = (clientX: number, clientY: number) => {
    const rect = container!.getBoundingClientRect();
    return [clientX - rect.left, clientY - rect.top] as const;
  };

  function zoomTo(wanted: number) {
    glide();
    zoomAt(width / 2, height / 2, wanted);
  }

  function centreOnPoint(x: number, y: number) {
    panX = width / 2 - x * scale;
    panY = height / 2 - y * scale;
  }

  export function fitView() {
    if (!container || layout.renderNodes.length === 0) return;
    glide();
    scale = Math.max(MIN_SCALE, Math.min(width / bounds.width, height / bounds.height, 1.1));
    panX = (width - bounds.width * scale) / 2 - bounds.x * scale;
    // Centre vertically, but never slide under the toolbar.
    panY = Math.max(64, (height - bounds.height * scale) / 2) - bounds.y * scale;
  }

  /** The opening view: everything if it stays readable, else the eldest at a usable size. */
  function openingView() {
    fitView();
    if (scale >= 0.55 || layout.renderNodes.length === 0) return;
    const eldest = layout.renderNodes.reduce((a, b) =>
      b.generation < a.generation || (b.generation === a.generation && b.x < a.x) ? b : a,
    );
    scale = 0.8;
    if (orientation === "down") {
      panX = width / 2 - (eldest.x + eldest.width / 2) * scale;
      panY = 90 - eldest.y * scale;
    } else {
      panX = 40 - eldest.x * scale;
      panY = height / 2 - (eldest.y + eldest.height / 2) * scale;
    }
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

    glide();
    if (scale < 0.6 || scale > 1.5) scale = 0.9;
    centreOnPoint(node.x + node.width / 2, node.y + node.height / 2);
  }

  function choose(id: string) {
    if (!pick) return onselect(id);
    const reason = pick.blocked.get(id);
    if (reason) toast.error(reason);
    else pick.onpick(id);
  }

  async function turn() {
    orientation = orientation === "down" ? "right" : "down";
    localStorage.setItem("treeOrientation", orientation);
    await tick();
    openingView();
  }

  function handlePointerDown(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-control]")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) travelled = 0;
  }

  function handlePointerMove(e: PointerEvent) {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const current = { x: e.clientX, y: e.clientY };
    travelled += Math.hypot(current.x - previous.x, current.y - previous.y);

    if (pointers.size === 1) {
      panX += current.x - previous.x;
      panY += current.y - previous.y;
    } else {
      // Pinch: zoom around the midpoint between this finger and the other.
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(current.x - other.x, current.y - other.y);
      if (before > 0) {
        const [x, y] = local((current.x + other.x) / 2, (current.y + other.y) / 2);
        zoomAt(x, y, scale * (after / before));
      }
    }
    pointers.set(e.pointerId, current);
  }

  const handlePointerEnd = (e: PointerEvent) => pointers.delete(e.pointerId);

  /** A drag that began on a card must not also open that card. */
  function swallowDragClick(e: MouseEvent) {
    if (travelled > 6 && e.detail > 0) e.stopPropagation();
    travelled = 0;
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const [x, y] = local(e.clientX, e.clientY);
    if (e.ctrlKey || e.metaKey) {
      // Trackpad pinch arrives as ctrl+wheel with small deltas.
      zoomAt(x, y, scale * Math.exp(-Math.max(-50, Math.min(e.deltaY, 50)) * 0.01));
    } else if (e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 50)) {
      // Two-finger scroll on a trackpad moves the tree.
      panX -= e.deltaX;
      panY -= e.deltaY;
    } else {
      zoomAt(x, y, e.deltaY < 0 ? scale * 1.15 : scale / 1.15);
    }
  }

  /** The person an arrow key leads to: along the generations, or across one. */
  function neighbour(id: string, key: string): string | undefined {
    const [back, forward, previous, next] =
      orientation === "down"
        ? ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
        : ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    const shown = new Map(layout.renderNodes.map((n) => [n.id, n]));
    const first = (ids: string[] | undefined) => ids?.find((other) => shown.has(other));

    if (key === back) return first(relations.parents.get(id));
    if (key === forward) return first(relations.children.get(id));
    if (key !== previous && key !== next) return;

    const node = shown.get(id)!;
    const along = orientation === "down" ? "x" : "y";
    const row = layout.renderNodes
      .filter((n) => n.generation === node.generation)
      .sort((a, b) => a[along] - b[along]);
    return row[row.findIndex((n) => n.id === id) + (key === next ? 1 : -1)]?.id;
  }

  async function handleKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") return zoomTo(scale * 1.2);
    if (e.key === "-") return zoomTo(scale / 1.2);
    if (e.key === "0") return fitView();

    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-node]")?.dataset.node;
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const target = from ? neighbour(from, e.key) : (selectedId ?? layout.renderNodes[0]?.id);
    if (!target) return;
    // While picking, arrows only move the focus; Enter picks.
    if (!pick) onselect(target);
    await centerOn(target);
    container
      ?.querySelector<HTMLElement>(`[data-node="${target}"]`)
      ?.focus({ preventScroll: true });
  }

  function toggle(set: SvelteSet<string>, id: string) {
    if (!set.delete(id)) set.add(id);
  }

  $effect(() => {
    // Frame once when first shown; later edits must not move the view.
    const timer = setTimeout(() => untrack(openingView), 100);
    return () => clearTimeout(timer);
  });

  const round =
    "absolute min-w-6 h-6 px-1 rounded-full bg-popover border shadow-md flex items-center justify-center gap-0.5 text-xs font-semibold cursor-pointer hover:bg-muted z-20 transition-opacity";
  const onHover =
    "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100";
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
<div
  bind:this={container}
  bind:clientWidth={width}
  bind:clientHeight={height}
  class="flex-1 min-h-0 bg-muted/30 select-none touch-none relative overflow-hidden cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-primary"
  role="application"
  aria-label={m.tree_canvas_label()}
  tabindex="0"
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerEnd}
  onpointercancel={handlePointerEnd}
  onpointerleave={handlePointerEnd}
  onclickcapture={swallowDragClick}
  onwheel={handleWheel}
  onkeydown={handleKeyDown}
  onscroll={(e) => {
    // Focusing an off-screen card must not scroll the box; panning is how it moves.
    e.currentTarget.scrollTo(0, 0);
  }}
>
  <div
    class="absolute inset-0 origin-top-left {gliding
      ? 'transition-transform duration-200 ease-out motion-reduce:transition-none'
      : ''}"
    style="transform: translate({panX}px, {panY}px) scale({scale});"
  >
    <svg class="absolute overflow-visible w-full h-full pointer-events-none" aria-hidden="true">
      {#each lines as edge (edge.id)}
        {@const highlighted = onLine(edge)}
        <path
          d={edge.path}
          fill="none"
          class="{highlighted
            ? 'stroke-sidebar-primary'
            : edge.type === 'SPOUSE'
              ? 'stroke-rose-500'
              : 'stroke-muted-foreground'} {lineage && !highlighted ? 'opacity-30' : 'opacity-80'}"
          stroke-width={highlighted ? 3 : 2}
          stroke-dasharray={edge.type === "SPOUSE" ? "6,5" : undefined}
        />
      {/each}
    </svg>

    {#each layout.renderNodes as node (node.id)}
      {@const person = node.data as Person}
      {@const parentsCollapsed = collapsedAncestors.has(node.id)}
      {@const childrenCollapsed = collapsedDescendants.has(node.id)}
      <div
        style="left: {node.x}px; top: {node.y}px; width: {node.width}px; height: {node.height}px;"
        class="absolute group transition-opacity duration-150 {dimmed(node.id) ? 'opacity-45' : ''}"
      >
        <TreeCard
          {person}
          {orientation}
          {shareToken}
          generation={generations.get(node.id) ?? 1}
          selected={selectedId === node.id}
          compact={scale < 0.5}
          blockedReason={pick?.blocked.get(node.id)}
          onselect={() => choose(node.id)}
        />

        {#if relations.parents.has(node.id)}
          <button
            type="button"
            data-control
            class="{round} {parentsCollapsed ? '' : onHover} {orientation === 'down'
              ? '-top-3 left-1/2 -translate-x-1/2'
              : '-left-3 top-1/2 -translate-y-1/2'}"
            onclick={() => {
              toggle(collapsedAncestors, node.id);
              centerOn(node.id);
            }}
            title={parentsCollapsed ? m.expand_ancestors() : m.collapse_ancestors()}
            aria-label={parentsCollapsed ? m.expand_ancestors() : m.collapse_ancestors()}
          >
            {#if parentsCollapsed}
              <ChevronDown class="h-3.5 w-3.5" />
              {countRelated(node.id, relations.parents)}
            {:else}
              <ChevronUp class="h-3.5 w-3.5 {orientation === 'right' ? '-rotate-90' : ''}" />
            {/if}
          </button>
        {/if}

        {#if relations.children.has(node.id)}
          <button
            type="button"
            data-control
            class="{round} {childrenCollapsed ? '' : onHover} {orientation === 'down'
              ? '-bottom-3 left-1/2 -translate-x-1/2'
              : '-right-3 top-1/2 -translate-y-1/2'}"
            onclick={() => toggle(collapsedDescendants, node.id)}
            title={childrenCollapsed ? m.expand_branch() : m.collapse_branch()}
            aria-label={childrenCollapsed ? m.expand_branch() : m.collapse_branch()}
          >
            {#if childrenCollapsed}
              <ChevronDown class="h-3.5 w-3.5" />
              {countRelated(node.id, relations.children)}
            {:else}
              <ChevronUp class="h-3.5 w-3.5 {orientation === 'right' ? '-rotate-90' : ''}" />
            {/if}
          </button>
        {/if}

        {#if onhide}
          <button
            type="button"
            data-control
            class="{round} {onHover} -top-3 -right-3"
            onclick={() => onhide(node.id)}
            title={m.hide_member_subtree()}
            aria-label={m.hide_member_subtree()}
          >
            <EyeOff class="h-3 w-3" />
          </button>
        {/if}
      </div>
    {/each}
  </div>

  <div
    data-control
    class="absolute bottom-4 left-4 z-10 flex items-center gap-0.5 rounded-full border bg-popover p-1 shadow-lg cursor-default"
  >
    <Button
      variant="ghost"
      size="icon-sm"
      onclick={() => zoomTo(scale / 1.2)}
      title={m.zoom_out()}
      aria-label={m.zoom_out()}
    >
      <ZoomOut class="h-4 w-4" />
    </Button>
    <Button
      variant="ghost"
      size="sm"
      class="w-14 tabular-nums"
      onclick={() => zoomTo(1)}
      title={m.zoom_reset()}
    >
      {Math.round(scale * 100)}%
    </Button>
    <Button
      variant="ghost"
      size="icon-sm"
      onclick={() => zoomTo(scale * 1.2)}
      title={m.zoom_in()}
      aria-label={m.zoom_in()}
    >
      <ZoomIn class="h-4 w-4" />
    </Button>
    <Button
      variant="ghost"
      size="icon-sm"
      onclick={fitView}
      title={m.fit_view()}
      aria-label={m.fit_view()}
    >
      <Maximize2 class="h-4 w-4" />
    </Button>
    <Button
      variant="ghost"
      size="icon-sm"
      onclick={turn}
      title={orientation === "down" ? m.layout_left_to_right() : m.layout_top_down()}
      aria-label={orientation === "down" ? m.layout_left_to_right() : m.layout_top_down()}
    >
      {#if orientation === "down"}
        <ArrowRightFromLine class="h-4 w-4" />
      {:else}
        <ArrowDownFromLine class="h-4 w-4" />
      {/if}
    </Button>
  </div>

  {#if overflows}
    <div data-control class="contents">
      <TreeMinimap nodes={layout.renderNodes} {bounds} {view} {selectedId} onmove={centreOnPoint} />
    </div>
  {/if}
</div>
