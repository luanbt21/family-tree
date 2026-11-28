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
| `RESEND_API_KEY`, `EMAIL_FROM`                      | Emailed codes                                                              |
| `GOOGLE_*`, `GITHUB_*`                              | Social sign-in                                                             |

## Roles

| Role   | Can                                                                      |
| ------ | ------------------------------------------------------------------------ |
| Owner  | Everything, including collaborators, custom fields and deleting the tree |
| Editor | Add, change and remove people and relationships                          |
| Viewer | Read                                                                     |

Inviting by email works only once that address is verified. Inviting by username always works.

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
pnpm db:migrate --remote
pnpm build
npx wrangler deploy
```

## Not implemented

Phone sign-in. No SMS provider is connected, so its endpoints are disabled.
