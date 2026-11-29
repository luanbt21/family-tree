<script lang="ts">
  import { m } from "$lib/paraglide/messages.js";
  import type { RenderNode } from "$lib/utils/tree-layout";

  interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
  }

  interface Props {
    nodes: RenderNode[];
    bounds: Rect;
    /** The part of the tree currently on screen, in tree coordinates. */
    view: Rect;
    selectedId: string | null;
    onmove: (x: number, y: number) => void;
  }

  let { nodes, bounds, view, selectedId, onmove }: Props = $props();

  let dragging = false;

  function move(e: PointerEvent) {
    const matrix = (e.currentTarget as SVGSVGElement).getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    onmove(point.x, point.y);
  }
</script>

<!-- A pointer shortcut only: keyboard users move with the arrow keys on the tree itself. -->
<svg
  class="absolute bottom-4 right-4 z-10 hidden md:block h-28 w-44 rounded-xl border bg-card shadow-lg cursor-pointer touch-none"
  viewBox="{bounds.x} {bounds.y} {bounds.width} {bounds.height}"
  role="img"
  aria-label={m.minimap_label()}
  onpointerdown={(e) => {
    e.stopPropagation();
    dragging = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    move(e);
  }}
  onpointermove={(e) => {
    e.stopPropagation();
    if (dragging) move(e);
  }}
  onpointerup={(e) => {
    e.stopPropagation();
    dragging = false;
  }}
>
  {#each nodes as node (node.id)}
    <rect
      x={node.x}
      y={node.y}
      width={node.width}
      height={node.height}
      rx="20"
      class={node.id === selectedId ? "fill-sidebar-primary" : "fill-muted-foreground/50"}
    />
  {/each}
  <rect
    x={view.x}
    y={view.y}
    width={view.width}
    height={view.height}
    class="fill-sidebar-primary/10 stroke-sidebar-primary"
    stroke-width="2"
    vector-effect="non-scaling-stroke"
  />
</svg>
