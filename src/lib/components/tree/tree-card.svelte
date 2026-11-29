<script lang="ts">
  import { m } from "$lib/paraglide/messages.js";
  import { yearOf } from "$lib/utils/dates";
  import { fullName, photoUrl, type Person } from "$lib/utils/person";
  import type { Orientation } from "$lib/utils/tree-layout";

  interface Props {
    person: Person;
    generation: number;
    orientation: Orientation;
    selected: boolean;
    /** Zoomed far out: only the name, large enough to read. */
    compact: boolean;
    shareToken?: string | null;
    /** Why this person cannot be picked, while one is being picked. */
    blockedReason?: string;
    onselect: () => void;
  }

  let {
    person,
    generation,
    orientation,
    selected,
    compact,
    shareToken,
    blockedReason,
    onselect,
  }: Props = $props();

  const born = $derived(yearOf(person.birthDate));
  const years = $derived(
    person.deceased ? `${born ?? "?"} – ${yearOf(person.deathDate) ?? "?"}` : (born ?? ""),
  );
  const tint = $derived(
    person.gender === "MALE"
      ? "bg-blue-500/15 text-blue-800 ring-blue-500/50 dark:text-blue-200"
      : "bg-rose-500/15 text-rose-800 ring-rose-500/50 dark:text-rose-200",
  );
</script>

<button
  type="button"
  data-node={person.id}
  class="w-full h-full rounded-2xl border {blockedReason
    ? 'cursor-not-allowed'
    : 'cursor-pointer'} shadow-sm hover:shadow-md transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary
    {selected ? 'border-sidebar-primary ring-2 ring-sidebar-primary' : ''}
    {person.deceased ? 'bg-muted' : 'bg-card'}
    {orientation === 'down'
    ? 'flex flex-col items-center justify-center gap-1.5 px-2 text-center'
    : 'flex items-center gap-3 px-3 text-left'}"
  aria-label="{fullName(person)}{years ? `, ${years}` : ''}{person.deceased
    ? `, ${m.deceased()}`
    : ''}{blockedReason ? `, ${blockedReason}` : ''}"
  aria-pressed={selected}
  aria-disabled={blockedReason ? true : undefined}
  title={blockedReason}
  onclick={onselect}
>
  {#if compact}
    <span class="font-bold text-3xl leading-tight line-clamp-3 w-full text-center"
      >{person.firstName}</span
    >
  {:else}
    {#if person.photoVersion}
      <img
        src={photoUrl(person, shareToken)}
        alt=""
        class="h-14 w-14 shrink-0 rounded-full object-cover ring-2 {tint}"
        draggable="false"
      />
    {:else}
      <span
        aria-hidden="true"
        class="h-14 w-14 shrink-0 rounded-full ring-2 flex items-center justify-center text-xl font-semibold {tint}"
      >
        {person.firstName.slice(0, 1).toUpperCase()}
      </span>
    {/if}
    <span class="min-w-0 {orientation === 'down' ? 'w-full' : 'flex-1'}">
      <span class="block text-sm font-semibold leading-snug line-clamp-2">{fullName(person)}</span>
      <span
        class="flex gap-2 text-xs text-muted-foreground tabular-nums {orientation === 'down'
          ? 'justify-center'
          : ''}"
      >
        <span>{m.generation_label({ number: generation })}</span>
        {#if years}<span>{years}</span>{/if}
      </span>
    </span>
  {/if}
</button>
