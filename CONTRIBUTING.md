# Contributing to DevNotes

Thanks for your interest. DevNotes is a personal project, so there is no promise that every suggestion will be merged, but good bug reports,
small fixes and focused improvements are welcome.

## Before you start

- **Bugs and ideas:** open an issue using one of the templates. For anything bigger than a small fix, please open an issue first so we can agree on the approach.
- **Security problems:** do not open a public issue. Follow [SECURITY.md](SECURITY.md).
- **Read the docs for the area you change.** They are in Vietnamese (technical terms kept); start at [docs/README.md](docs/README.md).
  [docs/development.md](docs/development.md) lists the traps that have already cost time.
- This version of Next.js differs from older releases. Read the relevant guide in `node_modules/next/dist/docs/` before writing new code (see [AGENTS.md](AGENTS.md)).

## Set up

Needs Node.js and Docker. The short version is in the [README](README.md#quick-start); the full guide, with every environment variable, is
[docs/getting-started.md](docs/getting-started.md).

## Make a change

1. Fork the repository and create a branch from `main`.
2. Keep the change focused: one fix or feature per pull request.
3. Follow the style of the code around it. ESLint is the reference (`npm run lint`).
4. Add or update tests for logic that can be tested without a browser (`tests/`, Vitest).
5. Update the documentation under `docs/` and add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" when behaviour changes.

Continuous integration (`.github/workflows/ci.yml`) runs lint, a type check and the unit tests on every pull request and every push to `main`; a pull request should be green before it is merged. It does not run `build` or `check:ui-sync`, so run those yourself when they apply. A separate workflow (`security.yml`) runs `check:security` against a local Supabase when `supabase/` or the script changes.

Before you open a pull request, run:

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build            # when you changed routes, config or types
npm run check:ui-sync    # when you changed the shared UI kit (needs ../cloud-cert-prep next to this folder)
npm run check:security   # when you changed a migration (RLS, grants, functions); needs `supabase start` and every migration applied
```

### Database changes

- Put them in a **new** migration in `supabase/migrations/` (never edit one that has been applied). Keep it **additive**: new tables, columns and functions, without changing what the running code still calls, so it can be applied before the new code is deployed.
- Turn on row level security for every new table. For every new function: set `search_path`, `revoke execute … from public, anon`, grant it to the right role only, and check `is_admin()` inside admin functions.
- Try the change in `psql` on the local database inside a transaction, then `rollback`. Details: [docs/development.md](docs/development.md).
- Say in the pull request which migrations must be applied first.

### The shared UI kit

`components/ui/*`, a few `lib` files and the CSS tokens are copied by hand between this repository and
[cloud-cert-prep](https://github.com/tuta202/cloud-cert-prep). If you change one of them, make the same change in both and run `npm run check:ui-sync` in each.

## Commit messages

A short imperative subject (about 70 characters), then a blank line and a few lines saying *why* when it is not obvious. Examples from the history:
`Add …`, `Fix …`, `Quiz: warn per question when the text it was written from has changed`.

## Never commit

Secrets, keys, `.env.local`, backups (`backups/`) or private note text. The service-role key is used only in `src/lib/supabase/admin.ts`, on the server, after the caller is proven to be the owner; never in a client component or an `NEXT_PUBLIC_` variable.

## License

By contributing you agree that your contribution is released under the [MIT License](LICENSE).
