<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { env } from "$env/dynamic/public";
  import { authClient } from "$lib/auth-client";
  import LanguageSwitcher from "$lib/components/language-switcher.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { Spinner } from "$lib/components/ui/spinner";
  import { Turnstile } from "$lib/components/ui/turnstile";
  import { m } from "$lib/paraglide/messages.js";
  import { safeRedirect } from "$lib/utils/redirect";
  import { toast } from "svelte-sonner";
  import type { EventHandler } from "svelte/elements";

  const next = safeRedirect(page.url.searchParams.get("redirect"));

  let email = $state(page.url.searchParams.get("email") ?? "");
  let otp = $state("");
  let pending = $state(false);
  let turnstileToken = $state("");
  let resetTurnstile: (() => void) | undefined = $state();

  const handleVerify: EventHandler<SubmitEvent, HTMLFormElement> = async (e) => {
    e.preventDefault();
    pending = true;
    try {
      const { error } = await authClient.emailOtp.verifyEmail({ email, otp: otp.trim() });
      if (error) {
        toast.error(error.message || m.verify_failed());
        return;
      }
      toast.success(m.verify_success());
      await goto(next, { invalidateAll: true });
    } catch (err) {
      toast.error(m.verify_failed());
      console.error(err);
    } finally {
      pending = false;
    }
  };

  async function handleResend() {
    if (!email) {
      toast.error(m.email_required_error());
      return;
    }
    if (!turnstileToken) {
      toast.error(m.captcha_required_error());
      return;
    }

    pending = true;
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
        fetchOptions: { headers: { "x-captcha-response": turnstileToken } },
      });
      if (error) toast.error(error.message || m.verify_failed());
      else toast.success(m.code_sent());
    } catch (err) {
      toast.error(m.verify_failed());
      console.error(err);
    } finally {
      // A captcha token can only be spent once.
      turnstileToken = "";
      resetTurnstile?.();
      pending = false;
    }
  }
</script>

<section class="grid min-h-screen grid-rows-[auto_1fr] bg-background px-4">
  <div class="mx-auto w-full max-w-7xl border-b py-3 flex items-center justify-end">
    <LanguageSwitcher />
  </div>

  <div class="m-auto w-full max-w-sm">
    <div class="text-center">
      <h1 class="font-serif text-4xl font-medium">{m.verify_email_title()}</h1>
      <p class="mt-2 text-sm text-muted-foreground">{m.verify_email_desc()}</p>
    </div>
    <Card class="mt-6 p-8">
      <form class="space-y-5" onsubmit={handleVerify}>
        <div class="space-y-3">
          <Label for="email" class="text-sm">{m.email()}</Label>
          <Input type="email" id="email" bind:value={email} required disabled={pending} />
        </div>
        <div class="space-y-3">
          <Label for="otp" class="text-sm">{m.code_label()}</Label>
          <Input
            id="otp"
            inputmode="numeric"
            autocomplete="one-time-code"
            bind:value={otp}
            required
            disabled={pending}
          />
        </div>

        <Button class="w-full" type="submit" disabled={pending}>
          {#if pending}
            <Spinner />
          {/if}
          {m.verify_btn()}
        </Button>

        <Turnstile
          siteKey={env.PUBLIC_TURNSTILE_SITE_KEY}
          onSuccess={(token) => (turnstileToken = token)}
          onExpired={() => (turnstileToken = "")}
          bind:reset={resetTurnstile}
        />
        <Button
          type="button"
          variant="outline"
          class="w-full"
          onclick={handleResend}
          disabled={pending}
        >
          {m.resend_code()}
        </Button>
      </form>
    </Card>

    <p class="mt-6 text-center">
      <Button href={next} variant="link" class="text-muted-foreground">{m.skip_for_now()}</Button>
    </p>
  </div>
</section>
