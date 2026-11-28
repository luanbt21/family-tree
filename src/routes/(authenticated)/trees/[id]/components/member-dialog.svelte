<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { m } from "$lib/paraglide/messages.js";
  import MemberForm from "./member-form.svelte";
  import type { PendingRelation } from "./types";

  interface Props {
    open: boolean;
    tree: any;
    member: any;
    relation: PendingRelation | null;
    onsaved?: (id: string) => void;
  }

  let { open = $bindable(), tree, member, relation, onsaved }: Props = $props();
</script>

<Dialog.Root bind:open>
  <!-- bits-ui traps focus inside and closes on Escape. -->
  <Dialog.Content class="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title class="font-serif text-2xl font-bold">
        {member ? m.edit_profile_title() : m.add_member_title()}
      </Dialog.Title>
      <Dialog.Description>{m.member_modal_desc()}</Dialog.Description>
    </Dialog.Header>
    <MemberForm
      {tree}
      {member}
      {relation}
      ondone={(id) => {
        open = false;
        if (id) onsaved?.(id);
      }}
    />
  </Dialog.Content>
</Dialog.Root>
