# DevNotes

Blog and notebook for technical notes. Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres) · deploys to Vercel.
The look comes from `cloud-cert-prep` (same design tokens, light/dark/system theme, Plus Jakarta Sans, navy admin rail).

**Documentation** (in Vietnamese, technical terms kept): start at [`docs/README.md`](docs/README.md): architecture, data model, security,
performance (what was optimised and how it was measured), operations.

- **Write and edit on the site** (`/admin`): Markdown editor with live preview and a small toolbar.
- **Notes are Markdown.** The source of truth is the `content_md` column; HTML is never stored. Public pages are rendered on the
  server (Shiki code colours, table of contents, reading time) and cached (ISR); saving a note refreshes them.
- **Formulas** (KaTeX): `$2^{10}$` inline and `$$\frac{a}{b}$$` as a centred block, also when `$$` is written on one line or inside a
  list item (pasted answers). A broken formula shows as red source text, it never breaks the page. Write `\$` for a literal dollar sign.
- **Callouts, code titles, diagrams** in a note: `> [!TIP]`, `> [!NOTE]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]` (optionally `> [!TIP] Own title`) make a coloured box;
  ```` ```ts title="app/page.tsx" {2,4-6} ```` shows a file name above the code and highlights lines 2 and 4 to 6 (the editor preview shows the title, the
  line colours only on the site); a ```` ```mermaid ```` block is drawn as a diagram in the reader's browser (the library is downloaded only by pages that have one;
  the source text shows until it is ready, and a mistake in it shows as an error plus the source).
- **Reading**: "Keep reading" under a post (up to 3 posts that share tags, not the ones already linked on the page); hovering a link to another note shows its
  title, summary and tags (mouse only); the **Aa** menu sets font (sans/serif), column width and line spacing, next to the A− / A+ text size, kept on the device;
  `/` or Ctrl/⌘+K jumps to search. The reading position, progress bar and contents list were there before.
- **Highlights and reading list** (kept in this browser only, not synced): select text in a post and press **Highlight** (or `H`) to mark it in yellow, it stays
  marked on later visits (the quote is found again by its text and surrounding words; if the author rewrites that passage the mark just disappears); click a mark
  to remove it. The bookmark next to **Aa** adds the post to the reading list. `/saved` shows the reading list with how far you read each post, and every highlight
  with a "Copy as Markdown" button. Marks use the CSS Custom Highlight API (Chrome, Edge, Safari 17.2+, Firefox 140+); older browsers show no marks.
- **Focus mode**: press `F` (or the corner-arrows button in the toolbar above the post) to hide the site header, contents, series box, related posts and footer and read in a narrow, calm column;
  `Esc` or the "Exit focus" button leaves it. It is not remembered: every post opens normally.
- **Printing / PDF**: Ctrl/⌘+P (or the printer button in the toolbar, not shown on phones) prints the article alone, black on white, with the address of external links written out, the post's
  own address at the top, and code blocks wrapped instead of cut off.
- **Offline reading and install** (`public/sw.js`, `src/app/manifest.ts`): in production the site can be installed on a phone or laptop, and posts you have opened
  stay readable without a connection (the last 60 pages; online you always get the fresh page). Only public pages are saved: admin, login, search and API are never
  touched. To force a refresh of what is cached, change `VERSION` in `public/sw.js`.
- **Writing aids** in the editor: Enter continues a list, number, checkbox or quote (Enter on an empty item ends it); Tab / Shift+Tab indent list items or selected
  lines (elsewhere Tab still moves focus); brackets, backticks and quotes close themselves and typing over a selection wraps it (`*`, `_`, `$`, `~` too); typing
  `[[` lists your published posts to pick from; Ctrl+K makes a link, and pasting an address over selected text turns it into one; buttons for task list, callout,
  table and diagram; a word count and reading time under the text. Accent composition (Telex, VNI) is never interrupted, and the edits go through the browser's own
  editing command, so Ctrl+Z undoes them step by step.
- **Paste or import a `.md` file**: paste a whole file into an empty note, drop it on the editor, or use "Import .md file".
  Front matter (`title`, `tags`, `description`, `slug`, `draft`/`status`) fills the fields; without it, a first `# Heading` becomes the title.
- **Restructure with AI** (optional): in the editor, one click turns a raw, pasted note into a well-organised post (same facts, clearer structure; it never "corrects" your text). You see the original next to the result, with a list of things to double-check and a check that no code, link or image was lost; nothing changes until you choose "Use this version" and Save, and "Undo AI" / History bring your text back. It reorganises the text only: the title, summary, tags and series come from "Suggest details", which opens by itself afterwards when something is still missing. Needs `OPENAI_API_KEY` (see `.env.example`); your note is sent to OpenAI only when you click.
- **Suggest details** (optional, same key): one click proposes a title, summary, tags and, when it clearly fits, one of your existing series, from the post's text. You tick what to use; your text is not touched; "Undo AI" puts the old values back.
- **Quiz me** (optional, same key): on the "Read again" page (above the note, so you try before you read), and in the editor for a saved post. The AI writes a set of questions about the note **once** (about one per 120 words, 6 to 15, each with the right answer taken from the note) and they are kept; a quiz picks 3, 5 or 8 of them, **starting with the ones never asked, then the ones that went badly**, so starting a quiz costs no tokens. You answer from memory, then either "Check with AI" (it grades your answers against the note: correct / partly / not quite, with feedback) or "Show answers (free)" and mark yourself, with no AI at all. Every quiz is recorded ("last quiz: 3 of 5"). "Write new questions" replaces the set; if you edit the post later, a warning says the saved questions may be out of date. The result shows which of "Remembered well / Vaguely / Forgot" it looks like, but never answers the reminder for you.
- The three AI features are explained end to end (business flow, technical flow, data, configuration, errors) in [`docs/ai-features.md`](docs/ai-features.md).
- **Pages**: the home page and each tag list 12 posts at a time with Previous / Next (`/page/2`, `/tag/x/page/2`, cached like the rest); the admin list shows 25 per page and keeps the status filter. Search shows the 30 best matches.
- **Three states**: `private` (only you), `unlisted` (anyone with the link, never listed, `noindex`), `published` (listed, searchable, in RSS and sitemap).
- **Images**: paste a screenshot, drop image files, or use the "Image" button in the editor. They go to the public Storage bucket
  `note-images` (PNG, JPG, WebP, GIF, up to 5 MB; SVG is refused) and the Markdown gets `![alt](url)`.
- **Export**: "Download .md" in the editor downloads one note with front matter; "Export all (.zip)" on the list downloads every note
  as `.md` files (images stay as links to the bucket). The files can be imported again, or used with Hugo, Astro, Obsidian.
- **Drafts**: text you have not saved is copied to this browser (local storage) a moment after you stop typing. After a crash, a lost connection or a closed tab, opening the post again offers "Restore draft" or "Discard"; nothing is applied on its own and nothing is saved until you click Save. A draft is removed when the post is saved and dropped after 30 days.
- **Bulk import** of a folder of `.md` files with the images next to them: `npm run import:notes` (below).
- **Series**: give notes the same series name (the editor suggests existing ones) and a position; each note shows "post 2/5", the
  whole list and previous/next links, and `/series` lists every series. No position = put it last.
  **Series page in the admin** (`/admin/series`): lists every series with how many posts are public; opening one shows all its posts, private and
  unlisted ones too, to put in order by dragging or with the arrows, then one **Save order** (it renumbers 1, 2, 3...). Saving does not change a
  post's "updated" date and does not re-index its text, and it refreshes only the pages that show that series.
- **Links between notes**: write `[[Note title]]`, `[[note-slug]]` or `[[note-slug|text to show]]` (the "[[ ]]" button inserts it). Accents and
  case do not matter. A link to a note that is not published shows as plain text; the editor preview keeps it as typed so you can spot it.
  The linked note lists "Mentioned in" (backlinks).
- **History**: every time you change a note's text, the previous version is kept (at most one every 5 minutes, the newest 50 per note).
  "History" in the editor previews a version and "Restore this version" loads it into the editor; nothing changes until you save.
- **Sharing**: each note has its own 1200×630 preview image (title, tags, date; Vietnamese works), Open Graph/Twitter tags, JSON-LD
  `Article` data, canonical URL, and appears in `sitemap.xml`. Unlisted notes are `noindex`.
- **Review reminders**: turn on "Remind me to read this again" in a post and it comes back under **Review** (badge in the admin menu) after
  1, 3, 7, 14, 30, 60 and then every 120 days. After reading it again you say "Remembered well" (next step), "Vaguely" (same gap) or "Forgot" (back two steps).
  The schedule lives in the admin-only table `note_reviews`, so it is never public and never changes a post's "updated" date.
- **Daily reminder e-mail** (optional, through Resend): every morning (about 08:00 Vietnam time) one e-mail lists the posts due that day, with links to the
  review page; nothing is sent when nothing is due. Setup is in "Review e-mail setup" below.
- Tags, full-text search (`/search`), RSS (`/rss.xml`), sitemap, dark mode. Search works without accents: "lap trinh" finds "lập trình" (each word is indexed as written and without accents; an accented query still matches only the exact accents).

## Run locally (needs Docker)

```bash
npm install
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env      # copy API_URL, PUBLISHABLE_KEY and SERVICE_ROLE_KEY into .env.local (see .env.example)
```

Add `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 10 characters) to `.env.local`, then create the one admin account:

```bash
node --env-file=.env.local scripts/create-admin.mjs
npm run dev                     # http://localhost:3000, sign in at /login
```

Local ports are 54421 (API) and 54422 (database), so this stack can run next to `cloud-cert-prep`. `supabase/seed.sql` adds a welcome note.

## Import a folder of Markdown files

```bash
npm run import:notes -- ~/notes --dry-run                 # show what would happen, writes nothing
npm run import:notes -- ~/notes                           # status from front matter, otherwise private
npm run import:notes -- ~/notes --status published
```

Needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Front matter is read like in the editor (`title`, `slug`, `tags`, `description`, `status`/`draft`);
without it the file name gives the title. Images written as `![alt](./img/a.png)` are uploaded and the address replaced by the public URL
(named by content hash, so a second run does not duplicate them); a missing image is reported and left as written. A note whose slug
already exists is updated, so you can edit the files and import again. Obsidian `![[image.png]]` embeds are not converted.

## Deploy (Vercel + Supabase, free tiers)

1. **Supabase**: create a project. Authentication → Providers → Email: keep it enabled, and turn **off** "Allow new users to sign up".
   Authentication → URL Configuration: set the Site URL to your production URL.
2. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push` (or paste `supabase/migrations/*.sql` into the SQL editor, in order).
   The second migration creates the `note-images` bucket, so Storage must be on (it is by default).
   Set `NEXT_PUBLIC_SITE_URL` to your real address: share cards, canonical links, RSS and the sitemap use it.
3. **Admin account**: run `scripts/create-admin.mjs` once with the hosted project's URL and service-role key
   (`NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/create-admin.mjs`), or create the user in the dashboard and run
   `insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';`.
4. **Vercel**: import the repository and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SITE_URL`.
   Do **not** add the service-role key to Vercel: the app never needs it.

Free-tier notes: Supabase pauses a project after about a week without activity (open the dashboard to resume it); Vercel Hobby is for non-commercial use.

## Review e-mail setup (optional)

Vercel Cron calls `/api/cron/review-digest` once a day (`vercel.json`, 01:00 UTC; on the Hobby plan Vercel may run it any time within that hour).

1. Apply `supabase/migrations/20261202000100_review_digest.sql`.
2. Make a secret: `openssl rand -hex 32`. Store its hash in the database (SQL editor):
   `insert into public.private_config (key, value) values ('digest_token_sha256', encode(sha256(convert_to('THE-SECRET', 'utf8')), 'hex'));`
3. [Resend](https://resend.com): create an account and an API key. Without a verified domain Resend only delivers to the e-mail of your own account
   (sender `onboarding@resend.dev`), which is all you need here. Free plan: 100 e-mails a day.
4. Vercel → Settings → Environment Variables (Production), then redeploy: `CRON_SECRET` (the secret from step 2), `RESEND_API_KEY`,
   `REVIEW_EMAIL_TO` (your Resend account e-mail), optionally `REVIEW_EMAIL_FROM`.

For the AI features: apply `supabase/migrations/20261207000100_snapshot_note.sql` and `20261208000100_note_quiz.sql`, create an API key at platform.openai.com (set a monthly spend limit there), add `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`, default `gpt-6-luna`) in Vercel, then redeploy.
5. Try it: `curl -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-SITE/api/cron/review-digest?dry=1"` shows how many posts are due without sending;
   without `?dry=1` it sends the e-mail now.

The route never uses the service-role key: the due list comes from a database function that answers only to the secret (and returns titles and dates, nothing else).
Post titles appear in the e-mail, including private ones; the e-mail goes only to `REVIEW_EMAIL_TO`.

## Backup

```bash
npm run backup                  # backups/devnotes-<date-time>/ (git-ignored)
npm run backup -- --images      # also download the pictures of the note-images bucket
npm run backup -- --out <dir>   # write somewhere else
```

Needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (it reads the project that `NEXT_PUBLIC_SUPABASE_URL` points to). You get every note, **private and unlisted ones included**, as
`notes-md/<slug>.md` (importable again with `npm run import:notes`), one `<table>.jsonl.gz` per table (notes, history, review schedule, admins), the account in
`auth-users.jsonl.gz` and a `manifest.json` with the row counts. The script exits with code 1 and names the part that failed if anything could not be read.
Keep the result private. Not included: the password, the database objects (they are in `supabase/migrations`) and `private_config` (set the review e-mail secret again after a restore).
`--images` needs Storage: the local stack in "Run locally" starts without it, so use it against the hosted project.
For a full restore of the database use `pg_dump` (connection string in Supabase → Project Settings → Database) or Supabase's own backups.
The script never deletes old backups: remove old folders yourself. A weekly cron line is enough: `0 9 * * 1 cd /path/to/devnotes && npm run backup -- --images`.

## Security model

- Row level security on `notes`: the public (anon) sees `published` notes only; only an admin can read everything or write. Unlisted notes have no select
  policy: they are reachable by exact slug through `get_public_note()`, so the API cannot list them. `admins` is not readable from the API.
- Every server action re-checks `is_admin()` with the caller's own session. `/admin` is also guarded by `src/proxy.ts` and the admin layout.
- Images: only an admin can add or delete files in `note-images`; the bucket itself refuses anything but PNG/JPG/WebP/GIF and files over 5 MB.
- `/admin/export` checks the admin session itself (and the proxy redirects signed-out visitors).
- Revision history (`note_revisions`) can be read only by the admin and is written only by a database trigger, never from the API.
- Series pages and `get_series()` return published notes only.
- `/api/cron/review-digest` answers only to `Authorization: Bearer CRON_SECRET` (constant-time check); the secret is stored in the database only as a SHA-256 hash.
- Review schedule (`note_reviews`) can be read and changed only by the admin; the public role has no access to it.
- Markdown is rendered without raw HTML (no `rehype-raw`), so note content cannot inject scripts.
- Sign-up is off; the only account is created by `scripts/create-admin.mjs`.

## Layout

```
supabase/migrations   schema, RLS, search/tag/series functions, image bucket, revisions
scripts               create-admin.mjs, import-notes.mts (folder import), backup.mts (data backup), check-ui-sync.mjs (UI kit shared with cloud-cert-prep)
src/app/(site)        public pages: home, /page/[n], /p/[slug], /tag/[tag] (+ /page/[n]), /tags, /search
src/app/admin         list, new, edit (server actions in actions.ts), series (put a series in order)
src/components        editor, markdown renderers, UI kit (copied from cloud-cert-prep)
src/lib               text helpers, front matter parser, [[wiki links]], table of contents, share-card renderer, Supabase clients, queries
src/assets/fonts      Plus Jakarta Sans (OFL) for the share cards
docs                  system documentation (Vietnamese): architecture, data model, security, performance, operations
tests                 vitest: slugs, tags, front matter, images, wiki links, table of contents, editor drafts, formulas, callouts and code blocks, reading preferences, related posts, editor keys, highlights, saved list
```

`npm test` · `npm run lint` · `npm run build` · `npm run check:ui-sync` (the UI kit must match cloud-cert-prep)
