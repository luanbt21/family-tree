<script lang="ts">
  import { goto } from "$app/navigation";
  import { env } from "$env/dynamic/public";
  import { authClient } from "$lib/auth-client";
  import LanguageSwitcher from "$lib/components/language-switcher.svelte";
  import { Svelte as Logo } from "$lib/components/svgs/index";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { Spinner } from "$lib/components/ui/spinner";
  import { Turnstile } from "$lib/components/ui/turnstile";
  import { m } from "$lib/paraglide/messages.js";
  import { toast } from "svelte-sonner";
  import type { EventHandler } from "svelte/elements";

  let pending = $state(false);
  let turnstileToken = $state("");
  let resetTurnstile: (() => void) | undefined = $state();

  // Step 1 asks for the email; step 2 takes the emailed code and the new password.
  let codeSent = $state(false);
  let email = $state("");
  let otp = $state("");
  let password = $state("");

  function clearCaptcha() {
    turnstileToken = "";
    resetTurnstile?.();
  }

  const handleRequest: EventHandler<SubmitEvent, HTMLFormElement> = async (e) => {
    e.preventDefault();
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
      const { error } = await authClient.forgetPassword.emailOtp({
        email,
        fetchOptions: { headers: { "x-captcha-response": turnstileToken } },
      });
      if (error) {
        toast.error(error.message || m.reset_failed());
        clearCaptcha();
        return;
      }
      codeSent = true;
      toast.success(m.reset_code_sent());
    } catch (err) {
      toast.error(m.reset_failed());
      console.error(err);
      clearCaptcha();
    } finally {
      pending = false;
    }
  };

  const handleReset: EventHandler<SubmitEvent, HTMLFormElement> = async (e) => {
    e.preventDefault();
    pending = true;
    try {
      const { error } = await authClient.emailOtp.resetPassword({
        email,
        otp: otp.trim(),
        password,
      });
      if (error) {
        toast.error(error.message || m.reset_failed());
        return;
      }
      toast.success(m.password_reset_success());
      await goto("/login");
    } catch (err) {
      toast.error(m.reset_failed());
      console.error(err);
    } finally {
      pending = false;
    }
  };

  function startOver() {
    codeSent = false;
    otp = "";
    password = "";
    turnstileToken = "";
  }
</script>

<section class="grid min-h-screen grid-rows-[auto_1fr] bg-background px-4">
  <div class="mx-auto w-full max-w-7xl border-b py-3 flex items-center justify-between">
    <Button
      href="/"
      aria-label="go home"
      variant="ghost"
      size="sm"
      class="inline-block h-auto border-t-2 border-transparent py-3 hover:bg-transparent"
    >
      <Logo class="w-fit" />
    </Button>
    <LanguageSwitcher />
  </div>

  <div class="m-auto w-full max-w-sm">
    <div class="text-center">
      <h1 class="font-serif text-4xl font-medium">{m.forgot_password()}</h1>
      <p class="mt-2 text-sm text-muted-foreground">
        {codeSent ? m.reset_code_sent() : m.forgot_password_desc()}
      </p>
    </div>
    <Card class="mt-6 p-8">
      {#if !codeSent}
        <form class="space-y-5" onsubmit={handleRequest}>
          <div class="space-y-3">
            <Label for="email" class="text-sm">{m.email()}</Label>
            <Input
              type="email"
              id="email"
              placeholder="you@example.com"
              bind:value={email}
              required
              disabled={pending}
            />
          </div>

          <Turnstile
            siteKey={env.PUBLIC_TURNSTILE_SITE_KEY}
            onSuccess={(token) => (turnstileToken = token)}
            onExpired={() => (turnstileToken = "")}
            bind:reset={resetTurnstile}
          />

          <Button class="w-full" type="submit" disabled={pending}>
            {#if pending}
              <Spinner />
            {/if}
            {m.send_reset_link()}
          </Button>
        </form>
      {:else}
        <form class="space-y-5" onsubmit={handleReset}>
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
          <div class="space-y-3">
            <Label for="password" class="text-sm">{m.new_password()}</Label>
            <Input
              type="password"
              id="password"
              autocomplete="new-password"
              minlength={8}
              bind:value={password}
              required
              disabled={pending}
            />
          </div>

          <Button class="w-full" type="submit" disabled={pending}>
            {#if pending}
              <Spinner />
            {/if}
            {m.reset_password_btn()}
          </Button>
          <Button type="button" variant="link" class="w-full" onclick={startOver}>
            {m.resend_code()}
          </Button>
        </form>
      {/if}
    </Card>

    <p class="mt-6 text-center text-sm text-muted-foreground">
      {m.remember_password()}
      <Button href="/login" variant="link" class="px-1 font-medium text-primary"
        >{m.sign_in()}</Button
      >
    </p>
  </div>
</section>
