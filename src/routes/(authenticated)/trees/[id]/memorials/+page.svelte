<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { setReminder } from "$lib/api.remote";
  import { googleEventUrl } from "$lib/utils/calendar";
  import CalendarSync from "./calendar-sync.svelte";
  import { CalendarPlus } from "@lucide/svelte";
  import { Card } from "$lib/components/ui/card";
  import { m } from "$lib/paraglide/messages.js";
  import { formatPartialDate, todayInVietnam } from "$lib/utils/dates";
  import { memorialDay, upcomingMemorials } from "$lib/utils/memorials";
  import { fullName } from "$lib/utils/person";
  import { attempt } from "$lib/utils/toast-error";
  import { toast } from "svelte-sonner";

  let { data } = $props();

  const memorials = $derived(upcomingMemorials(data.tree.nodes, todayInVietnam()));
  // Deceased people whose giỗ cannot be worked out yet.
  const missing = $derived(data.tree.nodes.filter((n: any) => n.deceased && !memorialDay(n)));

  async function toggle(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const enabled = input.checked;
    const ok = await attempt(m.reminder_failed(), () =>
      setReminder({ treeId: data.tree.id, enabled }),
    );
    if (ok) toast.success(m.reminder_saved());
    else input.checked = !enabled;
    await invalidateAll();
  }
</script>

<div class="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex-1 min-h-0 w-full space-y-6 overflow-y-auto">
  <div>
    <h3 class="font-serif text-2xl font-bold">{m.memorials_title()}</h3>
    <p class="text-muted-foreground text-sm">{m.memorials_desc()}</p>
  </div>

  <CalendarSync treeId={data.tree.id} token={data.calendarToken} />

  <Card class="p-4">
    <label class="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        class="mt-0.5 h-4 w-4 rounded accent-primary text-primary"
        checked={data.remindMemorials}
        disabled={!data.user.emailVerified && !data.remindMemorials}
        onchange={toggle}
      />
      <span>
        {m.reminder_label()}
        {#if !data.user.emailVerified}
          <a
            class="block text-xs underline text-muted-foreground"
            href="/verify-email?{new URLSearchParams({ email: data.user.email })}"
          >
            {m.reminder_needs_verification()}
          </a>
        {/if}
      </span>
    </label>
  </Card>

  {#if memorials.length === 0}
    <p class="border rounded-xl p-8 text-center text-muted-foreground">{m.memorials_empty()}</p>
  {:else}
    <ul class="border rounded-xl divide-y bg-background">
      {#each memorials as memorial (memorial.person.id)}
        <li class="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
          <div>
            <span class="font-semibold block">{fullName(memorial.person)}</span>
            <span class="text-xs text-muted-foreground block">
              {m.memorial_lunar({ day: memorial.lunarDay, month: memorial.lunarMonth })}
              {#if memorial.anniversary}
                · {m.memorial_anniversary({ years: memorial.anniversary })}
              {/if}
            </span>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right">
              <span class="font-semibold block">{formatPartialDate(memorial.date)}</span>
              <span class="text-xs text-muted-foreground block">
                {memorial.daysAway === 0
                  ? m.memorial_today()
                  : m.memorial_in_days({ days: memorial.daysAway })}
              </span>
            </div>
            <a
              class="rounded-full border p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              href={googleEventUrl({
                date: memorial.date,
                title: m.ics_memorial_title({
                  name: fullName(memorial.person),
                  day: memorial.lunarDay,
                  month: memorial.lunarMonth,
                }),
                description: data.tree.name,
              })}
              target="_blank"
              rel="noopener noreferrer"
              title={m.calendar_add_one()}
              aria-label={m.calendar_add_one()}
            >
              <CalendarPlus class="h-4 w-4" />
            </a>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if missing.length > 0}
    <p class="text-xs text-muted-foreground">
      {m.memorials_missing({ names: missing.map((n: any) => fullName(n)).join(", ") })}
    </p>
  {/if}
</div>
