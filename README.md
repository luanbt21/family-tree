# GiaPhảViệt: family tree

Build a family tree, share it with relatives and work out Vietnamese kinship terms.
SvelteKit on Cloudflare Workers, with a D1 database, Better Auth and Drizzle.

## Local development

```bash
pnpm install
cp .env.example .env          # then set BETTER_AUTH_SECRET
pnpm db:migrate --local       # create the local D1 tables
pnpm dev
```

`.env.example` carries Cloudflare's Turnstile **test** keys, which always pass.

Without `RESEND_API_KEY` no email is sent, so verification and password reset codes
never arrive.

## Environment

| Variable                                            | Needed for                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                                | Signing sessions                                                           |
| `TURNSTILE_SECRET_KEY`, `PUBLIC_TURNSTILE_SITE_KEY` | CAPTCHA. Sign-up, sign-in and code requests are refused without the secret |
| `CRON_SECRET`                                       | Daily giỗ reminders                                                        |
| `RESEND_API_KEY`, `EMAIL_FROM`                      | Emailed codes                                                              |
| `GOOGLE_*`, `GITHUB_*`                              | Social sign-in                                                             |

## Features

- **People:** birth and death can be a full date, a month and year, a year, or unknown.
  Photos (resized in the browser, stored in D1), biography and burial place.
- **Marriages:** date, divorce and order (vợ cả, vợ hai).
- **Giỗ:** the Vietnamese lunar calendar (UTC+7), a list of upcoming death anniversaries,
  and optional email reminders 7 days and 1 day before.
- **Tree:** search, generation numbers, print or save as PDF, download as SVG.
- **Kinship:** Northern or Southern wording, and custom terms per gender.
- **Data:** CSV and GEDCOM import and export, change history, restore deleted people.
- **Sharing:** collaborator roles, and a public read-only link. Through the link, living
  people show only name, gender and birth year, and contact details are never sent.

## Roles

| Role   | Can                                                                    |
| ------ | ---------------------------------------------------------------------- |
| Owner  | Everything, including collaborators, custom fields, sharing and delete |
| Editor | Add, change, restore and import people and relationships               |
| Viewer | Read, export, and subscribe to reminders                               |

Inviting by email works only once that address is verified. Inviting by username always works.

## Calendar sync

On a tree's Events tab each member can create a private feed address
(`/calendar/<token>.ics`) and subscribe to it from Google Calendar, Apple Calendar or
Outlook. Giỗ move on the solar calendar each year, so the feed lists every year from last
year to five ahead as its own event; birthdays and wedding anniversaries are optional.

No Google API or OAuth is used. Google has to be able to reach the address, so
subscribing works only on a deployed site, and Google refreshes on its own schedule.

## Tree view

Right-angled family lines, top-down or left-to-right, highlighting of the selected
person's line, a minimap, and keyboard control (arrow keys, `+`, `-`, `0`). The layout is
in `src/lib/utils/tree-layout.ts` and has no dependencies.

## Giỗ reminders

`worker/index.js` wraps the SvelteKit build and runs daily at 08:00 Vietnam time (see
`triggers` in `wrangler.jsonc`). It needs `CRON_SECRET`, `RESEND_API_KEY` and, for links
in the email, `ORIGIN`. `wrangler.build.jsonc` only tells the SvelteKit adapter where to
write its output.

To try it locally:

```bash
pnpm build
pnpm preview --test-scheduled
curl "http://localhost:4173/__scheduled?cron=0+1+*+*+*"
```

## Checks

```bash
pnpm test
pnpm check
pnpm lint
pnpm build
```

## Database changes

D1 has no interactive transactions, so use `db.batch()` and never `db.transaction()`.

Edit `prisma/schema.prisma`, run `pnpm generate`, and add a SQL file under `migrations/`.
The generator does not carry indexes into the Drizzle schema; the migration creates them.

## Deploy

```bash
npx wrangler secret put CRON_SECRET   # once, for giỗ reminders
pnpm build
pnpm db:migrate --remote
npx wrangler deploy
```

## Not implemented

Phone sign-in. No SMS provider is connected, so its endpoints are disabled.
