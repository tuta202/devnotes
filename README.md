# DevNotes

[![CI](https://github.com/tuta202/devnotes/actions/workflows/ci.yml/badge.svg)](https://github.com/tuta202/devnotes/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A personal notebook for learning and remembering. Write in Markdown, keep notes private (or share one by its link), and let spaced
re-reading reminders (and an optional AI quiz) help you remember what you wrote. Each person who has an account has their own notebook.

Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres + Storage) · deploys to Vercel.
Its sibling project is [`cloud-cert-prep`](https://github.com/tuta202/cloud-cert-prep); the two share one UI kit.

## Highlights

- **Fix heading levels** (no AI): puts the headings of a raw note at consistent levels in one click, changing only the `#` signs, with a before/after outline to check first and an undo button.
- **Markdown editor** with live preview, drafts kept in the browser, version history, image paste/drop, and import/export of `.md` files.
- **Rich notes:** KaTeX formulas, callouts, code titles and line highlights, Mermaid diagrams, `[[links]]` between your notes, and series with a drag-to-order page.
- **Share one note by its link** (`unlisted`): the link holds a random secret (not the title), you can stop sharing or make a new link at any time; readable without signing in, never listed, never indexed, with a share card, reading preferences, highlights, focus mode and print styles. Nothing is published to the world.
- **Work on many posts at once:** tick posts (or "select all N matching", across pages) and add or remove tags, turn reminders on or off, add them to a series or take them out, export them as a `.zip`, stop sharing them or delete them. A series page can also be renamed.
- **Bookmarks:** mark the posts you want to find again with one click (on the list or while reading), see them with the **Bookmarked** filter (newest bookmark first, combinable with search, tags and status) and bookmark or un-bookmark many at once. Private to you, the same on every device.
- **Search and tags:** the search box finds words in titles *and* text (accents do not matter, with the matching passage shown); tags filter the list, alone or together with the search.
- **Two states per note:** `private` (only you) and `unlisted` (anyone with the link).
- **Review reminders:** notes come back after 1, 3, 7, 14, 30, 60 and then every 120 days, with an optional daily e-mail.
- **Optional AI (OpenAI):** *Restructure* a pasted note (up to 60,000 characters, with checks for what was lost and what may have been added, and a before/after outline of the headings), *Suggest* title/tags/series, and *Quiz me* on your own notes. Nothing is saved without you pressing a button.
- **Your notes are yours.** Each note belongs to one person; the database (row level security) keeps everybody else out, the owner of the site included. Accounts are created by the owner, there is no sign-up.

The complete feature list is in [`docs/features.md`](docs/features.md).

## Quick start

Needs Node.js and Docker.

```bash
npm install
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env      # copy API_URL, PUBLISHABLE_KEY and SERVICE_ROLE_KEY into .env.local (see .env.example)
# add OWNER_EMAIL and OWNER_PASSWORD (10+ characters) to .env.local, then:
node --env-file=.env.local scripts/create-owner.mjs
npm run dev                     # http://localhost:3000, sign in at /login
```

Local ports are 54421 (API) and 54422 (database), so this stack can run next to `cloud-cert-prep`.
More detail, including every environment variable: [`docs/getting-started.md`](docs/getting-started.md).

## Documentation

The documentation is written in Vietnamese (technical terms kept). Start at [`docs/README.md`](docs/README.md).

| Page | What it answers |
|---|---|
| [`docs/getting-started.md`](docs/getting-started.md) | How do I run it and configure it? |
| [`docs/features.md`](docs/features.md) | What can it do? |
| [`docs/architecture.md`](docs/architecture.md) | How is it put together? |
| [`docs/data-model.md`](docs/data-model.md) | Which tables and functions, and why? |
| [`docs/security.md`](docs/security.md) | Who can see and change what? |
| [`docs/performance.md`](docs/performance.md) | What was optimised, and how was it measured? |
| [`docs/ai/README.md`](docs/ai/README.md) | How do the AI features work? |
| [`docs/operations.md`](docs/operations.md) | How do I deploy, back up and import data? |
| [`docs/development.md`](docs/development.md) | Tests, conventions and traps when changing code |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Run, build and serve the app |
| `npm test` · `npm run lint` | Unit tests (Vitest) and ESLint |
| `npm run import:notes -- <folder>` | Import a folder of `.md` files (with images) |
| `npm run backup` | Export every note and table to `backups/` (git-ignored) |
| `npm run check:security` | Attack the **local** API as an outsider and as a second person (needs `supabase start`; also runs on GitHub) |
| `npm run check:ui-sync` | Check the code shared with `../cloud-cert-prep` matches |

## Contributing, security and license

- Contributions are welcome: read [`CONTRIBUTING.md`](CONTRIBUTING.md).
- Found a vulnerability? Please follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.
- Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).
- Released under the [MIT License](LICENSE).
