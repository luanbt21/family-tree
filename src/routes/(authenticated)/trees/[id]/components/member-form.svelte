<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { createNode, removePhoto, setPhoto, updateNode } from "$lib/api.remote";
  import { Button } from "$lib/components/ui/button";
  import { DatePicker } from "$lib/components/ui/date-picker";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { Textarea } from "$lib/components/ui/textarea";
  import { m } from "$lib/paraglide/messages.js";
  import { formatPartialDate, parsePartialDate } from "$lib/utils/dates";
  import { resizeImage } from "$lib/utils/image";
  import { fullName, marriagesOf, photoUrl } from "$lib/utils/person";
  import { toastError } from "$lib/utils/toast-error";
  import { toast } from "svelte-sonner";
  import type { PendingRelation } from "./types";

  interface Props {
    tree: any;
    /** The person being edited, or null when adding one. */
    member: any;
    relation: PendingRelation | null;
    ondone: (savedId?: string) => void;
  }

  // The dialog creates a fresh form each time it opens, so these are read once.
  let { tree, member, relation, ondone }: Props = $props();

  const NONE = "";
  const selectClass =
    "h-9 w-full rounded-3xl border border-transparent bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-3";

  function initialForm() {
    const source = relation && tree.nodes.find((n: any) => n.id === relation.sourceId);
    let gender: "MALE" | "FEMALE" = member?.gender ?? "MALE";
    let lastName: string = member?.lastName ?? "";
    if (!member && source && relation) {
      lastName = source.lastName ?? "";
      if (relation.type === "SPOUSE") gender = source.gender === "MALE" ? "FEMALE" : "MALE";
      if (relation.type === "PARENT" && relation.gender) {
        gender = relation.gender;
        if (gender === "FEMALE") lastName = "";
      }
    }
    return {
      firstName: (member?.firstName ?? "") as string,
      lastName,
      gender,
      birthDate: formatPartialDate(member?.birthDate),
      deathDate: formatPartialDate(member?.deathDate),
      deceased: Boolean(member?.deceased),
      lunarBirthDate: (member?.lunarBirthDate ?? "") as string,
      lunarDeathDate: (member?.lunarDeathDate ?? "") as string,
      burialPlace: (member?.burialPlace ?? "") as string,
      biography: (member?.biography ?? "") as string,
      phone: (member?.phone ?? "") as string,
      email: (member?.email ?? "") as string,
      major: (member?.major ?? "") as string,
      jobPosition: (member?.jobPosition ?? "") as string,
      customFields: tree.fields.map((field: any) => ({
        fieldId: field.id as string,
        value: (member?.customValues?.find((v: any) => v.fieldId === field.id)?.value ?? "") as any,
      })),
    };
  }

  /** When adding a child: the person's spouses, as candidates for the other parent. */
  function spouseChoices() {
    if (member || relation?.type !== "CHILD") return [];
    const edges = tree.nodes.flatMap((n: any) => n.relationsAsSource);
    return marriagesOf(relation.sourceId, edges as any[]).flatMap(({ spouseId }) => {
      const spouse = tree.nodes.find((n: any) => n.id === spouseId);
      return spouse ? [{ id: spouse.id as string, label: fullName(spouse) }] : [];
    });
  }

  let form = $state(initialForm());
  const spouses = spouseChoices();
  // A single spouse is the likely other parent; with several, make them choose.
  let otherParentId = $state(spouses.length === 1 ? spouses[0].id : NONE);

  let photo = $state<{ contentType: "image/jpeg"; data: string } | null>(null);
  let photoRemoved = $state(false);
  let saving = $state(false);

  const preview = $derived(
    photo
      ? `data:${photo.contentType};base64,${photo.data}`
      : member?.photoVersion && !photoRemoved
        ? photoUrl(member)
        : null,
  );

  async function choosePhoto(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      photo = await resizeImage(file);
      photoRemoved = false;
    } catch (err) {
      toastError(m.photo_failed(), err);
    }
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!form.firstName.trim()) return void toast.error(m.firstname_required_error());
    for (const value of [form.birthDate, form.deathDate]) {
      if (value.trim() && !parsePartialDate(value)) {
        return void toast.error(m.date_format_error({ value }));
      }
    }

    saving = true;
    try {
      // `null` clears a stored value; leaving a key out would keep the old one.
      const profile = {
        firstName: form.firstName,
        lastName: form.lastName || null,
        gender: form.gender,
        birthDate: form.birthDate.trim() || null,
        deceased: form.deceased,
        deathDate: form.deceased ? form.deathDate.trim() || null : null,
        lunarBirthDate: form.lunarBirthDate || null,
        lunarDeathDate: form.deceased ? form.lunarDeathDate || null : null,
        burialPlace: form.burialPlace || null,
        biography: form.biography || null,
        phone: form.phone || null,
        email: form.email || null,
        major: form.major || null,
        jobPosition: form.jobPosition || null,
        customFields: $state.snapshot(form.customFields),
      };

      let id: string = member?.id;
      if (member) {
        await updateNode({ id, payload: profile });
      } else {
        // The relationship is saved with the person, so one cannot succeed without the other.
        const created = await createNode({
          ...profile,
          treeId: tree.id,
          relation: relation
            ? {
                type: relation.type,
                sourceId: relation.sourceId,
                otherParentId: otherParentId || undefined,
              }
            : undefined,
        });
        id = created!.id;
      }

      // The person is saved by now; a failed picture is reported on its own.
      try {
        if (photo) await setPhoto({ nodeId: id, ...photo });
        else if (photoRemoved && member?.photoVersion) await removePhoto(id);
      } catch (err) {
        toastError(m.photo_failed(), err);
      }

      toast.success(member ? m.member_update_success() : m.member_add_success());
      await invalidateAll();
      ondone(id);
    } catch (err) {
      toastError(m.member_save_failed(), err);
    } finally {
      saving = false;
    }
  }
</script>

<form onsubmit={save} class="space-y-6">
  <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
    <div class="space-y-2">
      <Label for="node-lastname">{m.lastname_label()}</Label>
      <Input id="node-lastname" placeholder={m.lastname_placeholder()} bind:value={form.lastName} />
    </div>
    <div class="space-y-2">
      <Label for="node-firstname">{m.firstname_label()}</Label>
      <Input
        id="node-firstname"
        placeholder={m.firstname_placeholder()}
        bind:value={form.firstName}
        required
      />
    </div>
    <div class="space-y-2">
      <Label for="node-gender">{m.gender_label()}</Label>
      <select id="node-gender" class={selectClass} bind:value={form.gender}>
        <option value="MALE">{m.gender_male()}</option>
        <option value="FEMALE">{m.gender_female()}</option>
      </select>
    </div>
  </div>

  {#if spouses.length > 0}
    <div class="space-y-2">
      <Label for="node-other-parent">{m.other_parent_label()}</Label>
      <select id="node-other-parent" class={selectClass} bind:value={otherParentId}>
        <option value={NONE}>{m.other_parent_none()}</option>
        {#each spouses as spouse (spouse.id)}
          <option value={spouse.id}>{spouse.label}</option>
        {/each}
      </select>
    </div>
  {/if}

  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
    <div class="space-y-2">
      <Label for="node-birth">{m.gregorian_birth_label()}</Label>
      <Input id="node-birth" placeholder={m.partial_date_hint()} bind:value={form.birthDate} />
    </div>
    <div class="space-y-2">
      <Label for="node-lunar-birth">{m.lunar_birth_label()}</Label>
      <Input
        id="node-lunar-birth"
        placeholder={m.lunar_birth_placeholder()}
        bind:value={form.lunarBirthDate}
      />
    </div>
    <label class="sm:col-span-2 flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        class="h-4 w-4 rounded accent-primary text-primary"
        bind:checked={form.deceased}
      />
      {m.has_passed_away()}
    </label>
    {#if form.deceased}
      <div class="space-y-2">
        <Label for="node-death">{m.gregorian_death_label()}</Label>
        <Input id="node-death" placeholder={m.partial_date_hint()} bind:value={form.deathDate} />
      </div>
      <div class="space-y-2">
        <Label for="node-lunar-death">{m.lunar_death_label()}</Label>
        <Input
          id="node-lunar-death"
          placeholder={m.lunar_death_placeholder()}
          bind:value={form.lunarDeathDate}
        />
      </div>
      <div class="space-y-2 sm:col-span-2">
        <Label for="node-burial">{m.burial_place_label()}</Label>
        <Input id="node-burial" bind:value={form.burialPlace} />
      </div>
    {/if}
  </div>

  <div class="space-y-4 border-t pt-4">
    <div class="flex items-center gap-4">
      {#if preview}
        <img src={preview} alt="" class="h-20 w-20 rounded-full object-cover" />
      {/if}
      <div class="space-y-2">
        <Label for="node-photo">{m.photo_label()}</Label>
        <input
          id="node-photo"
          type="file"
          accept="image/*"
          class="block text-xs"
          onchange={choosePhoto}
        />
        {#if preview}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onclick={() => {
              photo = null;
              photoRemoved = true;
            }}
          >
            {m.remove_photo()}
          </Button>
        {/if}
      </div>
    </div>
    <div class="space-y-2">
      <Label for="node-biography">{m.biography_label()}</Label>
      <Textarea id="node-biography" rows={4} maxlength={5000} bind:value={form.biography} />
    </div>
  </div>

  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
    <div class="space-y-2">
      <Label for="node-phone">{m.phone_number_label()}</Label>
      <Input id="node-phone" placeholder={m.phone_placeholder()} bind:value={form.phone} />
    </div>
    <div class="space-y-2">
      <Label for="node-email">{m.email_address_label()}</Label>
      <Input
        type="email"
        id="node-email"
        placeholder={m.email_placeholder()}
        bind:value={form.email}
      />
    </div>
    <div class="space-y-2">
      <Label for="node-major">{m.field_of_study_label()}</Label>
      <Input id="node-major" placeholder={m.major_placeholder()} bind:value={form.major} />
    </div>
    <div class="space-y-2">
      <Label for="node-job">{m.job_label()}</Label>
      <Input id="node-job" placeholder={m.job_placeholder()} bind:value={form.jobPosition} />
    </div>
  </div>

  {#if tree.fields.length > 0}
    <div class="border-t pt-4 space-y-4">
      <h4 class="font-serif font-bold text-sm uppercase tracking-wider text-muted-foreground">
        {m.bespoke_fields_title()}
      </h4>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {#each tree.fields as field, i (field.id)}
          <div class="space-y-2">
            <Label for="cf-{field.id}">{field.name}</Label>
            {#if field.type === "BOOLEAN"}
              <select
                id="cf-{field.id}"
                class={selectClass}
                bind:value={form.customFields[i].value}
              >
                <option value="">{m.choose_placeholder()}</option>
                <option value="true">{m.yes()}</option>
                <option value="false">{m.no()}</option>
              </select>
            {:else if field.type === "DATE"}
              <DatePicker
                id="cf-{field.id}"
                bind:value={form.customFields[i].value}
                placeholder={m.select_date_placeholder()}
              />
            {:else if field.type === "NUMBER"}
              <Input type="number" id="cf-{field.id}" bind:value={form.customFields[i].value} />
            {:else}
              <Input
                id="cf-{field.id}"
                bind:value={form.customFields[i].value}
                placeholder={m.enter_value_placeholder()}
              />
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <div class="flex justify-end gap-3 border-t pt-4">
    <Button type="button" variant="ghost" onclick={() => ondone()}>{m.cancel()}</Button>
    <Button type="submit" disabled={saving}>{m.save_details()}</Button>
  </div>
</form>
