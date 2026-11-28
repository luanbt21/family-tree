<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { authClient } from "$lib/auth-client";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { m } from "$lib/paraglide/messages.js";
  import { attempt } from "$lib/utils/toast-error";
  import { untrack } from "svelte";
  import { toast } from "svelte-sonner";

  let { data } = $props();

  // The form starts from the stored values and is then the user's to edit.
  let name = $state(untrack(() => data.user.name));
  let username = $state(untrack(() => data.user.username ?? ""));
  let currentPassword = $state("");
  let newPassword = $state("");
  let deletePassword = $state("");
  let busy = $state(false);

  /** Better Auth reports failures in the result rather than throwing. */
  async function call(failure: string, action: () => Promise<{ error: unknown }>) {
    busy = true;
    const ok = await attempt(failure, async () => {
      const { error } = await action();
      if (error) throw error;
    });
    busy = false;
    return ok;
  }

  async function saveProfile(e: SubmitEvent) {
    e.preventDefault();
    const changes = { name, ...(username && username !== data.user.username ? { username } : {}) };
    if (!(await call(m.profile_failed(), () => authClient.updateUser(changes)))) return;
    toast.success(m.profile_saved());
    await invalidateAll();
  }

  async function changePassword(e: SubmitEvent) {
    e.preventDefault();
    const ok = await call(m.password_change_failed(), () =>
      authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true }),
    );
    if (!ok) return;
    currentPassword = "";
    newPassword = "";
    toast.success(m.password_changed());
  }

  async function deleteAccount(e: SubmitEvent) {
    e.preventDefault();
    if (!confirm(m.delete_account_confirm())) return;
    const ok = await call(m.delete_account_failed(), () =>
      authClient.deleteUser(data.hasPassword ? { password: deletePassword } : {}),
    );
    // A full load, so nothing from the deleted account stays in memory.
    if (ok) location.assign("/");
  }
</script>

<div class="max-w-xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
  <h1 class="font-serif text-3xl font-bold">{m.account_title()}</h1>

  <Card class="p-6">
    <form onsubmit={saveProfile} class="space-y-4">
      <p class="text-sm text-muted-foreground">
        {data.user.email}
        {#if !data.user.emailVerified}
          · <a
            class="underline"
            href="/verify-email?{new URLSearchParams({
              email: data.user.email,
              redirect: '/account',
            })}">{m.verify_banner_link()}</a
          >
        {/if}
      </p>
      <div class="space-y-2">
        <Label for="name">{m.full_name()}</Label>
        <Input id="name" bind:value={name} required />
      </div>
      <div class="space-y-2">
        <Label for="username">{m.username()}</Label>
        <Input id="username" bind:value={username} />
      </div>
      <Button type="submit" disabled={busy}>{m.save_changes()}</Button>
    </form>
  </Card>

  {#if data.hasPassword}
    <Card class="p-6">
      <form onsubmit={changePassword} class="space-y-4">
        <h2 class="font-serif text-xl font-bold">{m.change_password_title()}</h2>
        <div class="space-y-2">
          <Label for="current-password">{m.current_password()}</Label>
          <Input
            type="password"
            id="current-password"
            autocomplete="current-password"
            bind:value={currentPassword}
            required
          />
        </div>
        <div class="space-y-2">
          <Label for="new-password">{m.new_password()}</Label>
          <Input
            type="password"
            id="new-password"
            autocomplete="new-password"
            minlength={8}
            bind:value={newPassword}
            required
          />
        </div>
        <Button type="submit" disabled={busy}>{m.change_password_title()}</Button>
      </form>
    </Card>
  {/if}

  <Card class="p-6 border-destructive/40">
    <form onsubmit={deleteAccount} class="space-y-4">
      <h2 class="font-serif text-xl font-bold text-destructive">{m.delete_account_title()}</h2>
      <p class="text-sm text-muted-foreground">
        {m.delete_account_desc()}
        {#if data.ownedTrees.length > 0}
          <strong class="block">{data.ownedTrees.join(", ")}</strong>
        {/if}
      </p>
      {#if data.hasPassword}
        <div class="space-y-2">
          <Label for="delete-password">{m.password()}</Label>
          <Input
            type="password"
            id="delete-password"
            autocomplete="current-password"
            bind:value={deletePassword}
            required
          />
        </div>
      {/if}
      <Button type="submit" variant="destructive" disabled={busy}>{m.delete_account_title()}</Button
      >
    </form>
  </Card>
</div>
