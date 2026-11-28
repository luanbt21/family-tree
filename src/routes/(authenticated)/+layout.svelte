<script lang="ts">
  import { authClient } from "$lib/auth-client";
  import { Button } from "$lib/components/ui/button";
  import ModeToggle from "$lib/components/mode-toggle.svelte";
  import { LogOut, FolderTree, User } from "@lucide/svelte";
  import { toast } from "svelte-sonner";
  import { goto } from "$app/navigation";
  import { m } from "$lib/paraglide/messages.js";
  import LanguageSwitcher from "$lib/components/language-switcher.svelte";

  let { data, children } = $props();

  async function handleSignOut() {
    try {
      await authClient.signOut();
      toast.success(m.sign_out_success());
      goto("/login");
    } catch (error) {
      toast.error(m.sign_out_failed());
      console.error(error);
    }
  }
</script>

<div class="h-dvh bg-muted/20 text-foreground flex flex-col">
  <!-- Navbar -->
  <header
    class="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/60"
  >
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
      <!-- Brand Logo -->
      <a
        href="/trees"
        aria-label="GiaPhảViệt"
        class="flex items-center gap-2 font-serif text-xl font-bold tracking-tight text-primary"
      >
        <FolderTree class="h-6 w-6 stroke-[2]" />
        <span class="hidden sm:inline">GiaPhảViệt</span>
      </a>

      <!-- Navbar Right -->
      <div class="flex items-center gap-2 sm:gap-4">
        <!-- User Badge -->
        <a
          href="/account"
          title={m.account_title()}
          aria-label={m.account_title()}
          class="flex items-center gap-2 px-3 py-1.5 rounded-full border bg-muted/50 hover:bg-muted max-w-[200px] sm:max-w-xs"
        >
          {#if data.user.image}
            <img
              src={data.user.image}
              alt={data.user.name}
              class="h-6 w-6 rounded-full object-cover"
            />
          {:else}
            <div class="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center">
              <User class="h-3 w-3 text-primary" />
            </div>
          {/if}
          <span class="text-sm font-medium truncate max-w-[100px] hidden sm:inline-block">
            {data.user.name || data.user.username || data.user.email}
          </span>
        </a>

        <!-- Language Switcher -->
        <LanguageSwitcher />

        <!-- Mode Watcher (Theme Toggle) -->
        <ModeToggle />

        <!-- Sign Out Button -->
        <Button variant="ghost" size="icon" onclick={handleSignOut} title={m.sign_out()}>
          <LogOut class="h-4 w-4" />
        </Button>
      </div>
    </div>
  </header>

  {#if !data.user.emailVerified}
    <div class="border-b bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <p class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 text-xs">
        {m.verify_banner()}
        <a
          class="font-semibold underline"
          href="/verify-email?{new URLSearchParams({ email: data.user.email })}"
        >
          {m.verify_banner_link()}
        </a>
      </p>
    </div>
  {/if}

  <!-- Page Content -->
  <main class="flex-1 flex flex-col min-h-0 overflow-y-auto">
    {@render children()}
  </main>
</div>
