<script lang="ts">
  import { browser } from "$app/environment";
  import RichName from "$lib/components/rich-name.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Combobox } from "$lib/components/ui/combobox";
  import { Label } from "$lib/components/ui/label";
  import { m } from "$lib/paraglide/messages.js";
  import { getLocale } from "$lib/paraglide/runtime";
  import { compareDates, formatPartialDate, yearOf } from "$lib/utils/dates";
  import { calculateKinship, type Dialect } from "$lib/utils/kinship";
  import { fullName, marriageDetails, marriagesOf, photoUrl } from "$lib/utils/person";
  import type { TreeLayoutEdge } from "$lib/utils/tree-layout";
  import { Pencil, Plus, UserPlus, X } from "@lucide/svelte";

  interface Props {
    tree: any;
    person: any;
    edges: TreeLayoutEdge[];
    canEdit?: boolean;
    shareToken?: string | null;
    focused?: boolean;
    cognatesOnly?: boolean;
    onclose: () => void;
    onfocus?: () => void;
    oncognates?: () => void;
    onhide?: () => void;
    onedit?: () => void;
    ondelete?: () => void;
    onquickadd?: (
      type: "SPOUSE" | "CHILD" | "SIBLING" | "PARENT",
      gender?: "MALE" | "FEMALE",
    ) => void;
    onlink?: () => void;
    oneditmarriage?: (edge: TreeLayoutEdge) => void;
    onunlink?: (edgeId: string) => void;
  }

  let {
    tree,
    person,
    edges,
    canEdit = false,
    shareToken = null,
    focused = false,
    cognatesOnly = false,
    onclose,
    onfocus,
    oncognates,
    onhide,
    onedit,
    ondelete,
    onquickadd,
    onlink,
    oneditmarriage,
    onunlink,
  }: Props = $props();

  const byId = $derived(new Map<string, any>(tree.nodes.map((n: any) => [n.id, n])));
  const marriages = $derived(
    marriagesOf(person.id, edges).filter(({ spouseId }) => byId.has(spouseId)),
  );
  const parentLinks = $derived(
    edges.filter((e) => e.type === "PARENT_CHILD" && e.targetId === person.id),
  );
  const childLinks = $derived(
    edges
      .filter((e) => e.type === "PARENT_CHILD" && e.sourceId === person.id)
      .sort((a, b) =>
        compareDates(byId.get(a.targetId)?.birthDate, byId.get(b.targetId)?.birthDate),
      ),
  );

  // Regional wording is the reader's own preference, kept in their browser.
  let dialect = $state<Dialect>(
    browser && localStorage.getItem("kinshipDialect") === "south" ? "south" : "north",
  );
  let compareId = $state("");

  const kinship = $derived(
    compareId && byId.has(compareId)
      ? calculateKinship(person.id, compareId, tree.nodes, edges, tree.customTerms, dialect)
      : null,
  );

  function chooseDialect(value: Dialect) {
    dialect = value;
    localStorage.setItem("kinshipDialect", value);
  }

  const timeline = $derived.by(() => {
    const events: { year: number | null; text: string }[] = [];
    const lunar = (label: string, value?: string | null) => (value ? ` (${label}: ${value})` : "");

    if (person.birthDate) {
      events.push({
        year: yearOf(person.birthDate),
        text: m.timeline_event_born() + lunar(m.lunar_birth_date(), person.lunarBirthDate),
      });
    }
    for (const { edge, spouseId } of marriages) {
      events.push({
        year: yearOf(marriageDetails(edge.metadata).married),
        text: m.timeline_event_married({ name: fullName(byId.get(spouseId)) }),
      });
    }
    for (const link of childLinks) {
      const child = byId.get(link.targetId);
      if (!child) continue;
      events.push({
        year: yearOf(child.birthDate),
        text: m.timeline_event_had_child({ name: fullName(child) }),
      });
    }
    // Undated events sit right after the birth.
    const birth = yearOf(person.birthDate) ?? 0;
    events.sort((a, b) => (a.year ?? birth) - (b.year ?? birth));

    if (person.deceased) {
      events.push({
        year: yearOf(person.deathDate),
        text: m.timeline_event_passed_away() + lunar(m.lunar_death_date(), person.lunarDeathDate),
      });
    }
    return events;
  });

  const pill = "h-7 text-xs flex items-center gap-1 px-3 rounded-full";
  const quick =
    "h-8 text-xs flex items-center justify-start gap-1.5 px-3 border border-dashed border-primary/40";
</script>

<div class="p-6 border-b flex items-start justify-between gap-4">
  <div class="flex gap-4 min-w-0">
    {#if person.photoVersion}
      <img
        src={photoUrl(person, shareToken)}
        alt={fullName(person)}
        class="h-16 w-16 shrink-0 rounded-full object-cover"
      />
    {/if}
    <div class="min-w-0">
      <span class="text-xs uppercase tracking-wider font-semibold text-primary">
        {m.gender_profile({
          gender: person.gender === "MALE" ? m.gender_male() : m.gender_female(),
        })}
      </span>
      <h3 class="font-serif text-2xl font-bold mt-1">{fullName(person)}</h3>
      {#if person.jobPosition || person.major}
        <p class="text-xs text-muted-foreground mt-1">
          {[person.jobPosition, person.major].filter(Boolean).join(" • ")}
        </p>
      {/if}
      <div class="mt-3 flex flex-wrap gap-2">
        {#if oncognates}
          <Button
            variant={cognatesOnly ? "secondary" : "outline"}
            size="xs"
            class={pill}
            onclick={oncognates}
          >
            {cognatesOnly ? m.show_all_btn() : m.blood_relatives_btn()}
          </Button>
        {/if}
        {#if onfocus}
          <Button
            variant={focused ? "secondary" : "outline"}
            size="xs"
            class={pill}
            onclick={onfocus}
          >
            {focused ? m.full_tree_btn() : m.make_root_btn()}
          </Button>
        {/if}
        {#if onhide}
          <Button variant="outline" size="xs" class={pill} onclick={onhide}>
            {m.hide_member_btn()}
          </Button>
        {/if}
      </div>
    </div>
  </div>
  <button
    type="button"
    onclick={onclose}
    class="text-muted-foreground hover:text-foreground"
    aria-label={m.close()}
  >
    <X class="h-5 w-5" />
  </button>
</div>

<div class="flex-1 overflow-y-auto p-6 space-y-8">
  <section class="space-y-4">
    <div class="flex justify-between items-center">
      <h4 class="font-serif font-bold text-lg">{m.personal_information()}</h4>
      {#if canEdit}
        <div class="flex gap-2">
          <Button variant="outline" size="sm" class="h-7 text-xs" onclick={onedit}>
            {m.edit()}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 text-xs text-destructive hover:bg-destructive/10"
            onclick={ondelete}
          >
            {m.delete()}
          </Button>
        </div>
      {/if}
    </div>

    <dl class="grid grid-cols-2 gap-4 bg-muted/40 p-4 rounded-xl text-xs">
      <div>
        <dt class="text-muted-foreground">{m.birth_date()}</dt>
        <dd class="font-medium">{formatPartialDate(person.birthDate) || m.unknown()}</dd>
      </div>
      {#if person.lunarBirthDate}
        <div>
          <dt class="text-muted-foreground">{m.lunar_birth_date()}</dt>
          <dd class="font-medium">{person.lunarBirthDate}</dd>
        </div>
      {/if}
      {#if person.deceased}
        <div>
          <dt class="text-muted-foreground">{m.deceased_date()}</dt>
          <dd class="font-medium text-rose-600">
            {formatPartialDate(person.deathDate) || m.unknown()}
          </dd>
        </div>
      {/if}
      {#if person.lunarDeathDate}
        <div>
          <dt class="text-muted-foreground">{m.lunar_death_date()}</dt>
          <dd class="font-medium text-rose-600">{person.lunarDeathDate}</dd>
        </div>
      {/if}
      {#if person.burialPlace}
        <div class="col-span-2">
          <dt class="text-muted-foreground">{m.burial_place_label()}</dt>
          <dd class="font-medium">{person.burialPlace}</dd>
        </div>
      {/if}
      {#if person.phone}
        <div class="col-span-2">
          <dt class="text-muted-foreground">{m.phone_number_label()}</dt>
          <dd>{person.phone}</dd>
        </div>
      {/if}
      {#if person.email}
        <div class="col-span-2">
          <dt class="text-muted-foreground">{m.email_address_label()}</dt>
          <dd class="truncate">{person.email}</dd>
        </div>
      {/if}
    </dl>
    {#if person.biography}
      <p class="text-sm whitespace-pre-line">{person.biography}</p>
    {/if}
  </section>

  {#if canEdit && onquickadd}
    <section class="space-y-3 pt-4 border-t">
      <h4 class="font-serif font-bold text-xs uppercase tracking-wider text-muted-foreground">
        {m.quick_add_relative()}
      </h4>
      <div class="grid grid-cols-2 gap-2">
        {#each [{ type: "SPOUSE", gender: undefined, label: m.spouse_relation() }, { type: "CHILD", gender: undefined, label: m.child_relation() }, { type: "SIBLING", gender: undefined, label: m.sibling_relation() }, { type: "PARENT", gender: "MALE", label: m.parent_father() }, { type: "PARENT", gender: "FEMALE", label: m.parent_mother() }] as const as option (option.label)}
          <Button
            variant="outline"
            size="sm"
            class={quick}
            onclick={() => onquickadd(option.type, option.gender)}
          >
            <Plus class="h-3.5 w-3.5" />
            <span>{option.label}</span>
          </Button>
        {/each}
      </div>
    </section>
  {/if}

  {#if person.customValues?.length}
    <section class="space-y-2">
      <h4 class="font-serif font-bold text-sm uppercase tracking-wider text-muted-foreground">
        {m.custom_field_attributes()}
      </h4>
      {#each person.customValues as value (value.id)}
        {@const field = tree.fields.find((f: any) => f.id === value.fieldId)}
        {#if field}
          <div class="flex justify-between gap-2 text-xs py-1.5 border-b border-muted">
            <span class="text-muted-foreground">{field.name}</span>
            <span class="font-medium">{value.value}</span>
          </div>
        {/if}
      {/each}
    </section>
  {/if}

  <section class="space-y-3">
    <div class="flex justify-between items-center">
      <h4 class="font-serif font-bold text-lg">{m.relationships()}</h4>
      {#if canEdit}
        <Button variant="outline" size="sm" class="h-7 text-xs gap-1" onclick={onlink}>
          <UserPlus class="h-3 w-3" />
          <span>{m.link_relation()}</span>
        </Button>
      {/if}
    </div>

    {#if canEdit && marriages.length + parentLinks.length + childLinks.length === 0}
      <p class="text-xs text-muted-foreground italic">{m.no_relations_mapped()}</p>
    {/if}

    {#snippet unlink(edgeId: string)}
      {#if canEdit && onunlink}
        <Button
          variant="ghost"
          size="icon-sm"
          class="shrink-0 text-destructive hover:text-destructive"
          onclick={() => onunlink(edgeId)}
          aria-label={m.remove_relationship()}
          title={m.remove_relationship()}
        >
          <X class="h-4 w-4" />
        </Button>
      {/if}
    {/snippet}

    <ul class="space-y-2 text-xs">
      {#each marriages as { edge, spouseId } (edge.id)}
        {@const details = marriageDetails(edge.metadata)}
        <li class="flex items-center justify-between gap-2 p-2 rounded bg-muted/30">
          <span>
            <RichName message={m.relation_label_spouse} name={fullName(byId.get(spouseId))} />
            <span class="block text-muted-foreground">
              {[
                edge.order ? m.marriage_order_value({ number: edge.order }) : "",
                details.married ? m.married_on({ date: formatPartialDate(details.married) }) : "",
                details.divorced ? m.divorced_label() : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          <span class="flex items-center gap-1">
            {#if canEdit && oneditmarriage}
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground"
                onclick={() => oneditmarriage(edge as TreeLayoutEdge)}
                aria-label={m.marriage_details_title()}
                title={m.marriage_details_title()}
              >
                <Pencil class="h-4 w-4" />
              </Button>
            {/if}
            {@render unlink(edge.id)}
          </span>
        </li>
      {/each}
      {#each parentLinks as link (link.id)}
        {#if byId.has(link.sourceId)}
          <li class="flex items-center justify-between p-2 rounded bg-muted/30">
            <span>
              <RichName
                message={m.relation_label_parent}
                name={fullName(byId.get(link.sourceId))}
              />
            </span>
            {@render unlink(link.id)}
          </li>
        {/if}
      {/each}
      {#each childLinks as link (link.id)}
        {#if byId.has(link.targetId)}
          <li class="flex items-center justify-between p-2 rounded bg-muted/30">
            <span>
              <RichName message={m.relation_label_child} name={fullName(byId.get(link.targetId))} />
            </span>
            {@render unlink(link.id)}
          </li>
        {/if}
      {/each}
    </ul>
  </section>

  <section class="space-y-3 pt-6 border-t">
    <h4 class="font-serif font-bold text-lg">{m.kinship_calculator()}</h4>
    <div class="space-y-2">
      <Label for="kinship-target" class="text-xs">{m.compare_relationship_to()}</Label>
      <Combobox
        id="kinship-target"
        bind:value={compareId}
        options={tree.nodes
          .filter((n: any) => n.id !== person.id)
          .map((n: any) => ({ value: n.id, label: fullName(n) }))}
        placeholder={m.choose_family_member_placeholder()}
        searchPlaceholder={m.search_family_member_placeholder()}
      />
    </div>
    {#if getLocale() === "vn"}
      <div class="flex gap-2" role="group" aria-label={m.dialect_label()}>
        {#each [{ value: "north", label: m.dialect_north() }, { value: "south", label: m.dialect_south() }] as const as option (option.value)}
          <Button
            variant={dialect === option.value ? "secondary" : "outline"}
            size="xs"
            class={pill}
            aria-pressed={dialect === option.value}
            onclick={() => chooseDialect(option.value)}
          >
            {option.label}
          </Button>
        {/each}
      </div>
    {/if}
    {#if kinship}
      <div class="bg-primary/5 border border-primary/20 p-4 rounded-xl">
        <p class="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
          {m.calculated_relation()}
        </p>
        <p class="text-base font-bold text-primary mt-1">
          {getLocale() === "vn" ? kinship.termVi : kinship.termEn}
        </p>
      </div>
    {/if}
  </section>

  <section class="space-y-4 pt-6 border-t">
    <h4 class="font-serif font-bold text-lg">{m.life_timeline()}</h4>
    {#if timeline.length === 0}
      <p class="text-xs text-muted-foreground italic">{m.no_timeline_events()}</p>
    {:else}
      <ol class="relative border-l border-muted pl-4 ml-2 space-y-4 text-xs">
        {#each timeline as event, i (i)}
          <li class="relative">
            <span
              class="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border border-primary bg-background"
            ></span>
            <span class="font-bold text-primary block">{event.year ?? "—"}</span>
            <span class="text-muted-foreground">{event.text}</span>
          </li>
        {/each}
      </ol>
    {/if}
  </section>
</div>
