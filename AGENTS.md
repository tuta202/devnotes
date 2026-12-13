<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# DevNotes

Only the rules that no lint rule or test enforces. Details: `docs/development.md`, `docs/operations.md`, `docs/security.md`.

## Before you say it is done

```bash
npm run lint && npx next typegen && npx tsc --noEmit && npm test
npm run check:ui-sync     # touched a file both repos share
npm run check:security    # touched supabase/**, RLS, grants or an RPC (local stack, every migration applied)
```

- Locally, `check:security` always shows 6 image FAILs (503: the local stack runs without Storage). Every other check must pass.
- If `tsc` fails on `(site)/...` types: `rm -rf .next/dev/types .next/types && npx next typegen`.
- If a mistake could happen again, add a lint rule (`scripts/lib/eslint-rules.mjs`, tested in `tests/eslint-rules.test.ts`), a test or a check that catches it, not a comment.

## Database

- Pushing `main` deploys to production (Vercel). The owner applies migrations to the cloud by hand. Never run anything against the cloud project.
- A migration that only adds things goes to the cloud **before** the code that uses it. A migration that drops or changes a signature goes **after** the new code is live. Say which one it is when you hand it over.
- Every server action starts with `requireUser()` or `requireAdmin()`. A `security definer` function bypasses RLS, so it checks `owner_id = auth.uid()` itself, is revoked from `public, anon`, and gets a case in `scripts/security-check.mjs`.
- After a migration: add it to the history in `docs/data-model.md` and to `CHANGELOG.md`.
- Local stack: API 54421, container `supabase_db_devnotes`, started with `-x storage-api`. After `git pull`, run `npx supabase migration up`.

## Shared with ../cloud-cert-prep

The files listed in `scripts/check-ui-sync.mjs` (behaviour hooks, small libraries, `scripts/lib/*`) are copied by hand and must stay identical. Change both repos, then run `npm run check:ui-sync` in each.

The look is each app's own: colours in `src/app/globals.css` (`tests/theme-tokens.test.ts` keeps them readable) and components.

## Working here

- Commit and push straight to `main`, only when the owner asks.
- Test in a browser only against the local stack, with `@example.test` accounts made through the Admin API. Delete them afterwards.
- Stop the dev server by port (`kill $(lsof -ti :3000)`), never `pkill -f "next dev"`.
