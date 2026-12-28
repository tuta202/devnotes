# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
The project is deployed continuously from `main` and has no numbered releases yet, so entries are grouped by date.

## [Unreleased]

### Added (Doc view)
- A post being read (your own page and the shared page) can be shown as a document in a word processor in the browser: **Doc view** button in the header, or `Ctrl+``; wide screens only. The tab is called `Document1.docx`. It has a navigation pane (headings, find), a working highlighter, zoom and a word count; the launcher button or `Ctrl+`` leaves it. Nothing can be edited there. The choice is kept in the browser. No migration.
- On a wide screen the doc view's page is in the middle of the window, not of the space beside the navigation pane.
- Loading a reading page with the doc view on no longer shows the post's title and the app's icon on the tab while the scripts load.

### Changed (Speed)
- Typing in the editor lags far less: the preview is drawn only while it is on screen, and after a pause in typing (0.3 s, longer for a long post). On a long post a key pressed just as it is redrawn still waits for it.
- The post list and the series links no longer load reading pages ahead (each read the whole text of a post).
- Search no longer cuts each passage more often than needed (about a third to a half faster). **Migration `20261228000100_search_snippet.sql` changes no signature: apply it to the cloud before or after deploying.**
- A post opened again is served from what the server rendered before (in memory, per server process).

### Fixed (Post titles could not be read on a phone in the series order page)
- A row had no room left for its title (about 100px). On a phone the drag handle is gone (the arrows do the job), the number sits above the read mark, the arrows are stacked and the title may take three lines. The save bar floats only while there is something to save.

### Changed (Code only, no change on screen)
- The post editor and the quiz panel are split into hooks and smaller parts.
- The matching of highlighted words and its page helpers are one file each, shared with cloud-cert-prep (`highlight-text.ts`, `highlight-dom.ts`, in `check:ui-sync`).
- Unused icons and helpers are deleted.
- `npm run check:ui` drives the post editor, highlights and the quiz in a real browser against the local stack (needs a Chromium; see `scripts/ui-check.mjs`).

### Changed (Dependencies)
- Next.js 16.5.3, React 19.3.1, Tailwind 4.3.5 and the other patch and minor updates. Major versions are left for later.

### Fixed (Tag counts and the post index stopped at 1000 posts)
- Tags are counted by the database (`my_tag_counts`) and the index behind `[[links]]` is read in pages, so nothing is left out past 1,000 posts.
- The post list reads its numbers in one call (`my_note_counts`) instead of five.
- **Migration `20261227000100_note_counts.sql` only adds two functions: apply it to the cloud BEFORE deploying.**

### Changed (Read posts are easier to see)
- The post list, the series order editor and the series navigation show a **mark in front of each title**: a solid dot for a post still to read, a tick in a circle for one already read. A read title is dimmed, an unread one is bold; the `✓ Read` text is gone from the meta line.
- **Unread** and **Read** filters next to the status and bookmark filters (also in "Select all matching"). With a search they look through the best 500 matches.
- **"N of M read"** with a thin bar under the Posts heading and on every series in the Series list.
- No migration needed.

### Changed (Headings in highlight notes)
- A line such as `### Title` in a note on a highlighted passage shows as a bold title instead of as typed. Stored notes are unchanged.

### Fixed (Errors a page was swallowing)
- A page that can do without something (read marks, highlights, series, quiz) no longer catches Next.js's own signals along with real failures, so the build no longer prints `Dynamic server usage` for the Series page. A lint rule keeps it so.

### Fixed (Menus on a phone)
- **Reading preferences (Aa)**, the shared **Link** menu and the bulk **Bookmarks** / **Reminders** menus no longer run off the side of a phone, and the **Highlight** / **Add note** bar is no longer squeezed at the right edge. A menu that would stick out moves sideways; a lint rule asks for this on every new one.

### Changed (Logo)
- The mark is a **notebook with a bookmark** instead of `#`: tab, installed app, header and share card. A home screen icon saved earlier may keep the old one until it is added again.

### Fixed (Narrow screens)
- **Review** shows the whole title on a phone.
- The **reading page** actions fit one row on a phone (icons).
- A long **title** wraps in the editor instead of running out of sight.

### Changed (Post titles open the editor)
- In the post list a title now opens the editor, as **Edit** does; **Read** opens the reading page.

### Changed (Longer highlight notes)
- A note on a highlighted passage can be **1,000 characters** (was 500). The box is wider and taller, and stays on the screen near the bottom of the window.
- **Migration `20261226000100_longer_highlight_notes.sql` only raises a limit (same functions): apply it to the cloud BEFORE deploying.**

### Changed (Markdown in highlight notes)
- A note on a highlighted passage shows `code`, **bold**, *italic*, links, lists and fenced code. Anything else stays as typed; no HTML. The stored notes are unchanged.

### Changed (The editor and the list are tighter)
- **The text comes first in the editor.** A bar that stays in view holds Read, an **AI** menu, a **⋯** menu (import, fix headings, history, download, shared page, delete) and **Save**. Tags, series, sharing, the reminder and the slug are folded under **Details**. The counter under the editor is one line.
- **The list starts higher and is shorter on a phone:** six tags are shown (the rest behind "more tags") and each row has a **⋯** menu in place of the Read and Edit buttons.
- **Dates are written "13 Dec 2026"**, as in CloudCert; the lint rule `local/one-date-format` keeps it so.
- Moving between pages cross-fades where the browser supports view transitions.

### Changed (New look: teal and serif)
- **DevNotes has its own look** and no longer has to match `cloud-cert-prep`: white pages, one teal colour, light and dark themes, teal browser tab, home-screen and link-preview images.
- **Titles, headings and article text are serif.** "Aa" has Sans for those who prefer it; a choice saved earlier is kept.
- **A labelled side bar** replaces the icon rail on wide screens, with **New post** as a button at the top.
- Fixed: a table in a post had a double gap above and below it.
- `npm run check:ui-sync` now compares only the shared code, not components or colours. `tests/theme-tokens.test.ts` keeps the colours readable.

### Changed (Read button in the post list)
- **Read opens the post in a new tab**, so the list stays where it was (filters, page, scroll). The post's title still opens it in the same tab. A read mark made in the new tab shows in the list after the list is reloaded.

### Fixed (Browser tab icon)
- **The browser tab showed no icon.** Naming the home-screen icon in the root metadata stopped Next.js from adding the link for `src/app/icon.svg` by itself. Both are named now, and `tests/app-icon.test.ts` keeps it that way. A browser may keep the old blank icon for a while: reload the page or reopen the tab.

### Added (Read marks)
- **You can see which posts you have already read.** The reading page has a **Mark as read** button next to Bookmark (it becomes **Read**, with a green tick; click again to undo). A post is also marked by itself once about 90% of it has been in view **and** the page has been open and visible for at least 8 seconds (scrolling straight to the bottom does not count); after you use the button yourself, the page never decides again for that visit. In the post list a read post shows a green **Read** next to its edit date; unread posts look as before and there is no "unread" counter.
- The mark is kept in the database (new table `note_reads`, one row per post, no user column: the owner is the owner of the post), so it is the same on every device. Row level security lets only the owner read, add and remove it; nobody can change a row, and the time cannot be chosen. It is not an edit (the post's "updated" date and search column do not change), it never appears on a shared page, and it goes with the post when the post is deleted. It is part of `npm run backup`.
- **Migration `20261225000100_note_reads.sql` only adds a table: apply it to the cloud BEFORE deploying.**
- **The read marks also show where posts are grouped (series).** The Series list shows `2 of 4 read` (or `All read`) for each series that has a read post; the page that puts a series in order shows **Read** next to each read post; and under a post of a series, the previous / next cards and the "All N posts of the series" list carry a green tick on read posts, with `· N read` in the list's title. No migration: it reads the same table.
- `reachedEnd` (`src/lib/read-mark.ts`) holds the "90% in view" rule, with tests; `scripts/security-check.mjs` has a "Read marks" section (A marks and unmarks; B, a signed-out visitor and a made-up note id are refused; a mark cannot be changed or given a time; it is not an edit; it goes with the note).

### Fixed (Focus mode background)
- **Focus mode showed the grey page background instead of white in the light theme**, which was harder to read. The page now takes the card's colour while focus mode is on (white in the light theme, the card's dark in the dark theme). Nothing changes outside focus mode.

### Added (Highlight count)
- **The reading page tells you how many highlights and notes the post has, and where they are**: `3 highlights · 2 with notes` next to "min read", on your own page and on a shared one. It follows every highlight, note and removal as you read, and is hidden when there is nothing, when printing and in focus mode. Press it and the list opens: every highlight in reading order with its note under it. Pick one and the page scrolls to it and marks it for a moment. "Only notes" hides the plain ones, and a note whose passage is gone is listed last with a **Remove** button. On a phone the list opens at the bottom of the screen. No database change.

### Added (Notes on highlights)
- **Write a note on a highlight while you read**: a term you had to look up, a question. Select text and press **Add note** (or click a highlight and press **Add note** / **Edit note**), write up to 500 characters, save with the button or `Ctrl+Enter`. A highlight with a note is painted a little stronger with a dotted underline; clicking it shows the note. A blank text takes the note off. Notes live with the highlight: in the database on your own reading page (same on every device), in the browser on a shared page. A passage you re-highlight gets its note edited instead of a second highlight.
- **A highlight with a note is never let go.** The 30-day clean-up skips it, and past 200 highlights the oldest one without a note goes first. When the author changes the passage so it can no longer be found, the note is listed under the article ("Notes whose passage is gone") until you remove it. A reworded passage that is followed to its new words keeps its note.
- New migration `20261224000100_highlight_notes.sql` (additive: apply BEFORE deploying; the code calls the new function). `add_note_highlights` keeps `note` (string up to 500 characters, blank left out, anything else refused) and evicts plain highlights before noted ones; `set_note_highlight_note(note, id, text)` sets, changes or removes one note (the note and the highlight must exist and be yours). `check:security` covers it (other people, visitors, 501 characters, unknown id, the cap).

### Fixed (Opening the reading page)
- **The first read after a server starts took about 5 seconds, even for a note with no code.** The code colouring (`@shikijs/rehype`) loaded all 200+ language grammars on its first use in every server process, and a cold serverless instance paid it again. It now loads a grammar only when a note has a block in that language (`lazy`, `langs: []`); an unknown language is still shown as plain text and the HTML is the same. Measured on a production build: first open 5.0 s → 0.4 s (`tests/markdown-shiki.test.ts` keeps colouring, aliases and the plain-text fallback working).
- **Pages under `/admin` showed nothing until the server had finished.** There was no loading screen, so a click looked like it did nothing. Three `loading.tsx` files now show a grey outline at once: inside the notebook frame (`(shell)`), inside the reading frame (`(reader)`), and a plain one for the moment a whole frame is replaced (`admin/`).

### Added (Highlights: whole words, and highlights that survive edits)
- **Highlights take whole words**: a selection that stops inside a word ("each ot|her") is widened to the word (`snapToWords`, Vietnamese letters included).
- **A reworded passage is found again** (`findHighlight`): when the exact quote is gone, the passage is looked for between what is left of its own first and last words or the words around it, and kept when it is still at least 60% the same text. It is then saved again with its new words (the new copy before the old one is removed), so the next edit starts from the text as it is now. A passage rewritten completely is still not shown, and so is the highlight of a deleted passage whose look-alike neighbour is left (a list item, a repeated command): it is never moved onto the neighbour. Quotes under 16 characters are only found exactly, and found positions are kept while the article's text is unchanged (200 highlights in a 55,000-character post: 8 ms when unchanged, under 0.3 s when all of them were edited).

### Added (Highlights: the same words in several places)
- **A highlight stays on the copy you chose.** The same sentence in three sections is highlighted only where you selected it: the place is found by the words around it, and a highlight made on a deleted copy is no longer handed to another copy (`findHighlight` weighs every candidate, wrong guesses give no highlight). A reworded copy is still followed while an untouched copy of the old wording stands elsewhere.
- **Copies with exactly the same surroundings** (rows of a table, a repeated command) can all be highlighted: a highlight now carries `n`, how many copies of its quote came before it. Before, the second was dropped as "already there". New migration `20261223000100_highlight_occurrence.sql` (additive, apply before deploying; without it `n` is simply not saved).
- **The database refuses a highlight with a missing field** (no `quote`, `id`, `prefix`, `suffix` or `t`): the old checks compared `null <> 'string'`, which is null, not true, so such a highlight was stored. `check:security` has cases for it, run against the old function too (they fail there).
- **Chinese and Japanese**: widening to whole words uses the browser's word rules (`Intl.Segmenter`), so a short selection is not stretched over the whole run of characters.
- **Saving a reworded highlight again gives the same new id on every device** (`nextGeneration`), so two devices that do it at the same moment agree on one copy.

### Fixed (Highlights)
- A highlight that failed to save said it "stays on this page until you reload" although it was taken off at once; the message now says what happens.
- **On a shared page, a browser that refuses to store the highlight** (private browsing, full storage) used to show it and lose it on reload without a word. It is now not added, with a message; removing a highlight that could not be saved says so too. The shared page had no place to show messages (`ToastProvider` was only in the signed-in pages, so `toast()` did nothing there); `(site)/layout.tsx` now has one, like the reading page of the owner.
- **Highlights that have been out of sight for 30 days are let go.** A highlight whose passage was deleted or rewritten is no longer painted and cannot be reached, yet kept one of the 200 places. This browser remembers when it first saw each one missing (`devnotes:hl-lost:<post>`, per browser); after 30 days of seeing it missing on every visit it is removed (`trackLost`). One that is found again starts over.

### Removed (code nobody used)
- `highlightsToMarkdown`, `listHighlightDocs` and `similarity` (highlights), `isCoded`, `isAnswered` (quiz), `isStale` (quiz) and `linksTo` (wiki-links), together with the tests that only tested them. Nothing in the app, the scripts or the shared kit called them.

### Fixed (Quiz: honest counts of what was written and not saved)
- **"… left out because they did not match the post" no longer counts the extra questions.** The AI is asked for more questions than are kept (fill-in-the-blank about 50% more, the others about 20%), and the count was *written − saved*, so good questions cut only because enough were found were reported as not matching the post. Each kind now reports three separate numbers: failed the app's own checks (`dropped`), failed the AI check of the answer (`unconfirmed`), and passed every check but was not needed (`surplus`, shown as plain information, not a warning). Bad questions are always removed before the extra ones are cut.
- **Multiple-choice: every suggested question is checked before the cut.** `processChoice` used to stop as soon as it had enough, so the questions after that were counted as failures without being checked. Open questions: what the model returns beyond the number asked for is now checked and counted too, instead of being cut unseen.

### Added (Quiz: answers checked against the note before they are saved)
- **The answers the AI writes are now checked by the light model (`OPENAI_LIGHT_MODEL`) before a question is saved.** The expected answer of an open question and the option(s) marked right of a multiple-choice question are the model's own words, so they could be wrong about the note (a "not" flipped, a wrong number or command). Each one is read next to its source passage (text copied from the note by the server) and kept only when the passage supports it (`supported` or `partly`); `contradicts`, `unsupported`, no verdict or no passage leave it out. Only the passages, questions and answers are sent, never the whole note. A few more questions are asked for (about 20%) so the ones left out do not leave a part short, and the panel says how many were left out. Fill-in-the-blank questions are not checked (their answer is a word cut from the note). A check that fails is handled like a failed write of that part (tried once more, then reported as missed): an unchecked answer is never saved as checked. New `src/lib/quiz-check.ts`, details in [docs/ai/quiz.md](docs/ai/quiz.md) section 2.4b.
- **"Show what was left out (N)"** under the write report: each question the check left out, with its kind, the reason ("Goes against the post", "Not in the post", …), the answer the AI wrote and the passage of the note it was compared with, so the check can be judged by eye. Shown once and never saved: closing the panel or reloading forgets it.
- The kind picker now counts the check: open and multiple-choice questions show 2 AI calls per part of the note (fill-in-the-blank still 1).
- `quiz/generate` now has `maxDuration` 120 s (was 90), since each part of the note is now written and then checked. Questions saved before this change are not re-checked. Tried in the browser against a fake OpenAI server (open questions: 3 kept, 2 left out with the list shown, desktop and phone width, light and dark); not yet against a real model.

### Changed (AI: no more prompt-cache writes)
- **Every AI call now asks OpenAI not to write its prompt to the prompt cache** (`prompt_cache_options: {mode: "explicit"}` with no breakpoint). On GPT-5.6+ each cache write is billed at 1.25x the input price, and this app never sends the same prompt twice (a different note, part or JSON schema every time), so nothing was ever read back: about 5 to 7% of the cost for nothing. Measured on `gpt-6-luna` with the real quiz-writing path: cache writes 5,686 tokens → 0, same 25 questions. `OPENAI_PROMPT_CACHE=auto` brings back the provider's default. A model or endpoint that refuses the field (400 naming `prompt_cache`) is asked again without it, one field at a time together with the reasoning setting (checked against `gpt-5.4-nano`).
- **Token usage now carries the cache numbers** (`cached`, `written`) when the API reports them, and `OPENAI_LOG_USAGE=1` logs the raw token details of each call (never the text). `npm run ai:cache-probe` re-runs the experiments; [docs/ai/prompt-caching.md](docs/ai/prompt-caching.md) explains what was measured and what OpenAI's documentation says.

### Added (Fix heading levels)
- **A "Fix heading levels" button in the editor, by code and without AI.** The headings of a raw note are often at the wrong level (a "#" in the middle, "####" straight under "##", all at one level), and the contents list of a post only shows "##" and "###", so it came out confusing. The button puts them at consistent levels, free, instantly and without an AI key. It changes **only the run of "#" at the start of a heading line**: not a word, a space, a closing hash or a line ending.
- **The rule:** headings are nested in the order they appear. A heading deeper than the one before it becomes its child (one level down, however many levels the note skipped); a heading as deep as or shallower than an earlier one goes back to the level of the heading it is a sibling of. The first level is "##" (a post has its own title), no level is skipped, nothing goes below "######". A single "#" at the very top, with no other "#" in the note, is taken as the note's title: it becomes "##" and the sections under it stay "##". Code blocks (any fence), `#hashtag`, seven "#" and empty headings are left alone.
- **You check it first:** the dialog shows the outline before and after, side by side, with the number of headings that change; nothing is changed until **Apply**, and nothing is saved until Save. It cannot know what you meant (a lone "#" in the middle may have been meant as a sibling of the "##" before it), which is why there is a preview.
- **Undo heading fix** puts the old text back exactly, and is offered only while the text is still the fixed one (typing more makes it go away so it can never throw new text away). It is a button and not Ctrl+Z on purpose: the text has many lines, the browser types it as dozens of separate edits, the controlled editor re-renders in between and the undo history is lost (found by trying it).
- Tests: the nesting rule, the title case, code blocks, line endings, idempotence, and a run over many random messy notes that must end with no "#" heading, no skipped level and the rest of the text unchanged; also run with the nesting and the code-block skipping broken to see them fail. No migration.

### Changed (Restructure with AI: longer notes, and heading levels)
- **Restructure now takes notes up to 60,000 characters** (it was 30,000). Up to 30,000 nothing changes: one call. A longer note is cut into parts of about 20,000 characters at its headings (of any level, never inside a code block, otherwise between paragraphs), the parts are restructured **three at a time**, and the results are joined in order, so the whole note takes about as long as one part. A part that fails for a reason that can pass (the service hiccups, an unusable answer) is tried once more; if it still fails the whole run stops, the use is given back and the tokens of the calls that were answered are still counted. The whole note counts as **one** AI use. The dialog says so before you click ("cut into N parts…") and shows "N parts" with the tokens afterwards.
- **A part that cannot be cut and is longer than 30,000 characters** (a huge code block, or a wall of text without a blank line) is refused with a sentence that says what to do, instead of being sent whole.
- **Heading levels are decided by the model, not copied.** The prompt now says that the headings of a raw note are often at the wrong level (a "#" in the middle, "####" right under "##", all at one level), so it must pick the levels itself: "##" for sections, "###" for subsections, none skipped, no "#". The checks that compare the original and the result (code, links, numbers) are unchanged and run over the whole joined note.
- **"May be new": what the result has that the original does not.** The prompt forbids adding facts but nothing noticed one that slipped in; the checks only looked from the original to the result. Now the other direction is checked too, in plain code (no AI): figures, links, images, [[wiki links]], inline code, each line of a code block (a mermaid diagram, which the AI may draw, is left out), and names or code-like words (acronyms such as TCP, identifiers such as k8s or snake_case, a capitalised name in the middle of a sentence; never in a heading, a list item start or after a colon, where capitals are only style). Reworded prose is deliberately NOT compared word by word, which would warn about everything. The yellow box says "may be new" and that a fact added in plain words or a changed meaning is not caught. Tested with realistic rewrites that must give no warning, and with the checks broken one at a time to see them fail.
- **Warning lists can be opened in full.** "Check these" and "May be new" showed the first 12 and said "…and 31 more" with no way to see them; they now end with **Show all N** (and **Show fewer**), and a long list scrolls inside its own box.
- **Outline numbers are not figures.** The numbering of sections (`2.1`, `3.6.`, `## 4.2`, `## 10.`) was reported as lost numbers when the restructure renumbered or dropped it, which also made the list very long. Numbering at the start of a line is now ignored by both checks; a dotted number on a plain line counts as numbering only when a capital letter follows (so `3.14 is pi` is still a figure), and real figures right after the numbering (`## 2.1 Port 8080`) are still checked.
- **A "Headings" comparison in the result:** the headings of your original and of the restructured note side by side, every level (`#` to `######`) indented by its real level, with the ones that skip a level or use a single `#` marked, and a one-line verdict for each side ("2 headings skip a level · 2 headings use a single #" / "levels in order"). It is plain code, no AI. The contents list of a post only shows `##` and `###`, which hides exactly the mislevelled headings; this is where to see they were fixed.
- Limits of the parts approach: every part is organised on its own (nothing moves from one part to another, and each part picks its own heading levels with the same rule). Tests: cutting (never inside code, any heading level, joins back to the note), joining, parallel calls, one retry, token counting on failure, stopping when the browser goes away; they were also run with the cutting and the retry broken to see them fail.

### Added (bookmarks)
- **Bookmark the posts you want to find again.** A bookmark button on every row of the list and on your own reading page (next to Edit). The mark flips at once and is saved in the background; if the save fails it goes back and says why. This replaces the reading list that used to live in the reader's browser and went away with the public pages: a bookmark belongs to the person, so it is the same on every device.
- **A "Bookmarked N" chip narrows the list to bookmarked posts, newest bookmark first** (`/admin?bookmarked=1`). It combines with the search, the tag and the status filters and stays in the address when you change page. Like the status chips it only appears once there is something to filter by (at least one bookmark), and while it is on so that it can be switched off.
- **Bookmark many posts at once:** a **Bookmarks** menu in the bar that appears when posts are ticked (Bookmark them / Remove bookmarks). A post that is already as wanted is left alone, keeps the time of its first bookmark, and is reported as skipped. "Select all N matching" respects the bookmark filter.
- **Bookmarking is not an edit.** It does not change a post's "Edited" date, its history or its search column (the write trigger treats it like moving a post inside its series or sharing it), and a shared page never shows or hints at it.
- New migration `20261222000100_bookmarks` (additive: apply BEFORE deploying): `notes.bookmarked_at` with a small partial index, the trigger rule above, and `search_my_notes` with a `p_bookmarked` filter and a `bookmarked_at` column (the five-argument call of the code that is running keeps working). No new function: row level security (the owner updates their own notes) already decides who may bookmark what. `check:security` covers it (B cannot bookmark or read A's bookmarks, search narrowed to bookmarks never crosses people, the shared page gives nothing away, bookmarking leaves `updated_at` and `search` alone) and was also run backwards (without the trigger rule the check fails).

### Changed (UI audit: touch, keyboard, contrast)
Checked every page at phone, tablet and desktop width, light and dark, with a script (overflow, names of controls, label of every field, size of every tap target, text contrast) and by hand. No horizontal overflow, unlabeled field or low contrast in dark mode was found; what was found is fixed:
- **Skip link.** The first Tab on any page shows "Skip to content" and jumps over the side bar and top bar to the page itself.
- **Menus work with the keyboard.** The account, theme, shared-link and reminders menus move focus into the menu when it opens, ArrowUp / ArrowDown / Home / End move between items, Escape closes it and puts focus back on its button, Tab closes it (one shared hook, `use-menu.ts`). Escape in the reminders menu no longer also clears the selection.
- **Bigger tap targets on touch screens.** Buttons are 40 px (small) and 44 px (normal) high on a touch screen (they stay 32 / 40 px with a mouse); the formatting toolbar of the editor, the row checkboxes, tag and series links, breadcrumb links, tag chips and the "details" arrows are at least 24 px (the WCAG 2.2 minimum) and larger on touch.
- **Titles in the list wrap to two lines** instead of being cut after one on a phone.
- **Secondary text is darker** (`--fg-subtle` #5b6b82): it was 4.37:1 on the soft grey tiles, now at least 4.5:1 on every light surface.
- Links that open a new tab carry `rel="noopener noreferrer"`.

### Changed (AI cost: a failed part no longer wastes the rest)
- **Writing questions for a long post keeps what worked.** A part (a group of `##` sections) whose call fails is tried once more; if it still fails, the other parts are saved and the panel says how many parts got no questions. Before, one failure threw away every part already paid for, and the use was given back so pressing again paid for all of it twice. A result with parts missing never replaces questions already saved for that kind (they cover the whole post and have history); it only fills an empty kind. A wrong key, wrong model, no credit left or leaving the page still stops everything at once.
- **Tokens of a failed call are counted.** When the model answered but the answer could not be used (cut off, refused, wrong shape, a grading answer that left questions out), its tokens are now added to the person's total even though the use is given back, so the admin overview matches the real bill. Applies to Restructure, Suggest, writing and grading. No migration.

### Added (more kinds of quiz question)
- **Quiz me has three kinds of question now.** Open questions are as before (you answer in your own words; the AI or you check them). New: **fill in the blank** (a sentence of the post with its key term hidden) and **multiple choice** (four options, one or two right, with tempting wrong ones). The app checks these two itself: instantly, no AI, no tokens, and a quiz made only of them takes no AI use at all.
- **Each kind is written by its own AI calls, and you tick which kinds to write.** Putting everything in one call would make a weaker model mix up the jobs and invent more. Writing one kind replaces only that kind; a kind that fails leaves the others saved, and the panel says what was left out and why.
- **Blanks are the key terms, not random words.** The model only points (a passage and the exact words to hide); the app builds the sentence itself and drops anything it cannot find word for word in the passage, a term that appears twice in the sentence, filler words and long clauses. Sentences are ranked by the model's own importance score, plus a bonus when the hidden term is one you emphasised in the post (bold, italic, code, heading).
- **Wrong options are near-misses, not absurd ones**: something true of a different thing, a common misconception, the right idea with one critical detail changed. Each option comes with a one-sentence reason shown after you answer. The app drops a question whose right option is not backed by its passage, or whose wrong option is a sentence of that passage (it would be true), and shuffles the options.
- **"Read this part" after a quiz:** a question you did not get right shows the passage it was written from and opens the post at that section. No extra AI call.
- New migration `20261221000100_quiz_kinds` (additive: apply BEFORE deploying): `kind` and `data` columns, `replace_quiz_kind`, and the `auto` source for a quiz the app checked by itself. `replace_quiz_bank` now replaces the open questions only. `check:security` covers it and was also run backwards (a weakened shape check, and a `replace_quiz_bank` that deletes every kind, both make it fail). Details: `docs/ai/quiz.md`, section 3.

### Added (series on the reading pages)
- **Your own reading page shows the series.** A post in a series has "Part 2 of 5 · series name" above the title and, under the text, a box with the previous and next post (they open for reading) and the whole list; "put in order" is one click away.
- **A shared page says where the post is in its series, in words only:** "Part 2 of 5 · series name". There is no link and no title of another post, because every shared post has a secret link of its own and a link to the next post would hand it to somebody who was given only this one. The count includes private posts of the series (the visitor learns how many, not which).
- New migration `20261220000100_shared_note_series` (additive: apply BEFORE deploying): `get_shared_note` returns `series_title`, `series_position`, `series_count`, counting only the owner's own posts. `check:security` covers it and was also run backwards (without the owner filter, two checks fail). Every action that changes a series (order, rename, move, remove) now refreshes the cached shared pages too.

### Added (working on many posts, and series tools)
- **Tick posts in the list and act on them together.** Each row has a checkbox; "Select all on this page" and, when the matches run over several pages, "Select all N matching" (at most 500 at a time); Shift-click ticks a range, Esc clears. The bar offers **Tags** (add or remove; a post that would pass 10 tags is left as it is), **Reminders** (turn on, a post that already has a schedule keeps it; or turn off), **Series** (add to the end of a series, oldest post first, or take out of its series), **Export (.zip)** of the chosen posts, **Stop sharing** and **Delete** (asks first, says it cannot be undone). Sharing in bulk and the AI actions are left out on purpose. No migration: every action runs on the caller's own session and filters by owner, so row level security still has the last word.
- **The series page can be changed, not only put in order:** **Rename** (every post gets the new name and slug; a name that is another series is refused), tick posts to **Move to series…** (at the end of the other series, keeping the order shown) or **Remove from series** (all of them: the series is gone). Both wait until the new order is saved.

### Changed (less empty space)
- **The page title takes one row:** the title, its one-line description and the page's buttons share a row (the description drops below on a narrow screen). A top-level page no longer shows a breadcrumb that only repeats its title; the series page lost its second paragraph and the "All series" button the breadcrumb already gives. The top bar is a little lower, and the list's select bar is slimmer. The component is part of the UI kit shared with cloud-cert-prep.
- **The list shows 20 posts per page** (it was 25) and **"Export all (.zip)" is gone** (and the route behind it): export the posts you tick, or use `npm run backup` for everything.
- **"Copy link" and "Shared page" on the reading page are one "Link" menu**, so the row under the title stays short on a narrow screen.

### Changed (one reading page)
- **Your own reading page now looks and works like a shared note.** It used to sit inside the notebook frame (side rail, search bar, breadcrumb), which squeezed the text and made reading feel like editing. Now both pages use one frame (`ReaderFrame`): a slim top bar with the site name and the light/dark button, and the same wide centred column. The only difference is the button on the right: **Posts** (back to the list) instead of "Sign in". The browser tab is named after the post.
- **"Posts" goes back to the list you came from**, with its tag, search, page and scroll position (it uses the browser's history when the page before was the list; otherwise it opens the list). It needs the Navigation API; a browser without it always opens the list.
- **"Copy link"** on the reading page of a shared post, next to "Shared page": the link can be sent without opening the editor.
- Under the hood: `/admin` is split into two route groups, `(shell)` for the notebook (list, editor, series, review, people, account) and `(reader)` for the reading page. Every address stays the same. The shared page is still cached (it does not read cookies); the reading page keeps the toasts that the highlights use.

### Added (security check in CI)
- **`check:security` now runs on GitHub** (`.github/workflows/security.yml`): it starts a local Supabase on the runner, applies every migration and plays the attack test. It runs when `supabase/`, the script or the workflow changes, and by hand. It had never run on GitHub before this change, so the first run may need a small fix.
- `supabase/seed.sql` no longer inserts a welcome note: a note needs an owner and `published` is refused, so `supabase start` / `db reset` would have failed on it (and so would the new job). The migration chain was also checked from an empty database.

### Fixed (the back button)
- **The browser's Back and Forward buttons now ask before leaving a page with unsaved work** (the editor, the order of a series, answers of a quiz that are not checked yet), like a click on a link already did. It uses the Navigation API, so a browser without it behaves as before. The hook is shared with cloud-cert-prep, where it covers a running exam, the question editor and the access form.

### Added (highlights on every device)
- **Highlights are kept in the database on your own reading page**, so a passage marked on the laptop is marked on the phone too. They appear at once and are saved in the background (a failed save takes the mark away again and tells you). Highlights made in this browser before are moved up the first time you read that note here. On the page of a note shared by link, a visitor's highlights still stay in the visitor's browser. Highlights are part of `npm run backup`.
- New migration `20261219000100_note_highlights` (additive: apply BEFORE deploying): a table nobody writes directly, and two functions that check the note is yours, keep only the known fields, skip duplicates and keep the newest 200. Two devices adding at the same moment both keep their mark. `check:security` covers it (other people, visitors, malformed marks, the cap); it was also run backwards.
- `reorder_series` no longer returns the slugs of shared posts (nothing used them): migration `20261218000100_reorder_series_void`, safe before or after the deploy.

### Changed (simpler editor and cleanup)
- **The summary is gone from the editor.** It is always the start of the text now (it only describes a shared link in a chat); a summary typed by hand before is replaced by the start of the text the next time the post is saved. "Suggest details" no longer asks the AI for one (a little cheaper), and the old `description` front matter is ignored when you paste a file into the editor (`import:notes` still reads it).
- **The slug is tucked away** under "Advanced: name for [[links]]" and made from the title; it opens by itself when a save is refused because of it. It was never a part of a share link any more.
- **No more "Admin" in the page titles** (tabs now read "Edit post · DevNotes"); the navigation is labelled "Main". `scripts/create-admin.mjs` is now `scripts/create-owner.mjs` and reads `OWNER_EMAIL` / `OWNER_PASSWORD` (before: `ADMIN_EMAIL` / `ADMIN_PASSWORD`) — change them in `.env.local` before running it again.
- **`notes.published_at` is dropped** with its index (new migration `20261217000100_drop_published_at`; nothing used it, so it can go before or after the deploy).

### Added (finding your notes)
- **Search looks inside the text, not only the titles.** The search box now finds words in the title, the slug and the text of your own notes, best match first, each result showing the passage that matched with the matching words highlighted. Accents do not matter ("lap trinh" finds "lập trình" and the other way round); in the text a word must be whole, in titles and slugs a part of a word is enough. This uses the search column that was kept up to date on every save but no longer used since the public pages were removed.
- **Filter by tag.** Your tags are chips with their counts above the list (the 14 most used, the rest under "+N more tags"); click one to filter, click it again to clear. Tags in the list and on the reading page are links. Tag, status and search combine and stay in the address when you change page.
- The status filter (All / Private / Anyone with the link) only appears once you have shared a post; before that every post is private and it was noise.
- New migration `20261216000100_search_my_notes` (additive: apply BEFORE deploying). `check:security` covers it (nobody finds another person's text, a visitor cannot call it, `%` `_` `\` are plain characters); it was also run backwards (three deliberate leaks fail).

### Changed (share links)
- **A shared note is opened by a random secret, not by its slug.** The link is `/p/<32 random characters>`: before, `/p/<slug>` could be guessed from a title. The database makes the secret while the note is shared (a client cannot choose it) and removes it when sharing stops. The shared page and its preview card show nothing but title, text, summary and date (no tags, no slug, no ids), and the page asks browsers not to pass its address on to other sites.
- **Sharing has its own controls in the editor** ("Share by link", it acts at once, Save never changes it): Create share link, Copy link, Make a new link (the old one stops working at once, cached copy included) and Stop sharing (sharing again makes a different link). Sharing, stopping and renewing no longer change the note's "updated" date. The "Status" box is gone from the editor, and so is the status of a draft kept in the browser.
- **Slugs no longer have to be different across people** (only within one person's notes). Before, saving could answer "this slug is already used" and so tell you that somebody else shared a note with that slug.
- **Links sent before this change (`/p/<slug>`) stop working**: share the post again and send the new link. New migrations `20261215000100_share_links` (additive: apply BEFORE deploying) and `20261215000200_drop_slug_links` (apply AFTER deploying). `check:security` covers guessing, choosing a token, renewing someone else's link and the old link's death; it was also run backwards (three deliberate leaks fail).

### Added (reading your own notes)
- **A reading page for every note you own, private ones included** (`/admin/<id>/read`). After publishing was removed, the comfortable reading view (contents, highlights, focus mode, print, text size, reading position) existed only on the shared page, which a private note does not have; a private note could only be opened in the editor. Now every post has a **Read** button in the list and in the editor, and your `[[links]]` and the review page open the reading page. Both pages use one component (`NoteReader`), so they read the same; the shared page is still cached and still shows nothing about your other notes. Clicking a post's title in the list opens it for reading (Edit is its own button). Focus mode now hides the app's side bar and top bar too, and printing leaves them out.

### Added (AI allowance and e-mails)
- **A daily AI allowance for each person.** AI runs on the owner's key, so every use that really calls the model (Restructure, Suggest details, writing a quiz's questions, checking quiz answers with AI) is counted in the database against the person who clicked, in one atomic step: a new person has 0 uses a day, the owner is not limited, a failed call gives the use back, and tokens are recorded. The owner sets the allowance and sees uses and tokens (never any content) on the People page; people see what is left in the AI buttons' tooltips and on their Account page. A request that bypasses the buttons is refused with a sentence, not an error.
- **One review e-mail per person.** Each person turns it on in Account; the e-mail goes to their own address and lists only their own notes. The owner keeps getting it as before (`REVIEW_EMAIL_TO` still overrides the owner's address). Sending to other people needs a verified domain in Resend (`REVIEW_EMAIL_FROM`). New migration `20261214000100_ai_limits_and_digests` (additive: apply before deploying). `check:security` covers the allowance (including 8 simultaneous clicks on the last use), the settings tables and the per-person digest.

### Added (people)
- **People page** (owner of the site only): create the account of somebody you invite (temporary password, which they must replace at first sign-in), change an e-mail, set a new password (signs them out everywhere) and delete an account together with its notes and images. Every change is written to an activity log. Everybody has a notebook of their own; the list of people shows no note counts and never any content. Needs `SUPABASE_SERVICE_ROLE_KEY` on the server (used in one server-only file, after checking the caller is the owner). New migration `20261213000100_user_management` (additive: apply before deploying). `check:security` covers the new functions and the activity log.
- **Account page** (`/admin/account`) and a "Change password" entry in the account menu.

### Removed
- **Publishing to the world.** DevNotes is a personal notebook now: the public home page, tag and series pages, search, RSS, sitemap, reading list and offline reading are gone. A note is `private`, or `unlisted` (anyone with the link can open it; never listed, never indexed). Notes that were `published` became `unlisted`, so their links still open. The database refuses `published` from now on. Apply `20261212000100_no_public_notes` BEFORE deploying and `20261212000200_drop_public_functions` AFTER.
- The "Mentioned in" list, "Keep reading", the series box and the author line on a shared page: a shared note shows nothing about your other notes. `[[links]]` show as plain text there.

### Changed (notebook)
- `[[links]]` now match your own notes (any status) and open them inside the app. The sign-in page, the 404 page, `robots.txt` and the install manifest were reworded for a notebook; the old offline-reading service worker is replaced by one that removes itself and what it saved.
- `import:notes` needs an owner (`--owner e-mail`, default: the owner of the site); front matter `published` / `draft: false` now imports as private. Backups write notes to `<owner id>/<slug>.md`.

### Added
- **Notes belong to a person** (step 1 of letting more than one person use DevNotes; nobody else can sign in yet). New migration `20261211000100_note_owner`: each note has an owner, and its history, review schedule, quiz and images follow it. A person reads and changes only their own notes; the owner of the site no longer reads other people's notes either. Existing notes are given to the one administrator. Apply the migration to the cloud BEFORE deploying.
- `npm run check:security`: a two-person attack test against the local Supabase (reading, editing, deleting, handing over, quiz, series, e-mail digest, images). It was also run backwards: a deliberately opened leak makes it fail.
- GitHub Actions CI (`.github/workflows/ci.yml`): lint, type check and unit tests on every push to `main` and every pull request.

### Fixed
- **Quiz me**: closing the window while the questions are being written no longer lets the next visit offer to write them again. The panel now shows "Writing the questions…" (with a light progress bar) until the run ends, then shows the saved questions. Closing the window also cancels checking, getting a quiz and saving, like the other AI dialogs.
- Closing *Restructure*, *Suggest details* or a *Quiz me* dialog by accident (Esc, a click outside, Close) while the AI is working, or while quiz answers are typed but unchecked, now asks "Keep waiting / Close anyway" first. *Restructure* asks the same while its finished version is not used yet ("Keep my original" is the deliberate way out).
- Leaving the page by a link inside the app now asks first when the post has unsaved changes or an image is still uploading, the series order is not saved, or quiz answers are typed but unchecked (closing the tab already asked).
- Restoring an old version from the history asks first when the editor has unsaved changes (they were replaced without a word).
- The three review buttons ("How well did you remember it?") are disabled once one is pressed: a double click used to move the schedule two steps.

### Changed
- Saving a note, deleting, reviews, series order and export now work for the signed-in person (`requireUser`); the AI features stay limited to the owner of the site until there is a daily limit per person. New images are uploaded under the uploader's own folder. The daily review e-mail lists only the administrator's notes.
- Documentation reorganised: a short `README.md`; `docs/` split into getting started, features, development, operations and a `docs/ai/` folder; community files added (`LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, this changelog, GitHub issue and pull request templates).

## 2026-12-05

### Added
- **AI features** (optional, need `OPENAI_API_KEY`): *Restructure with AI*, *Suggest details* and *Quiz me*. Nothing is saved without a click.
- **Quiz me**: questions are written once per note and kept; opening the quiz shows what is saved (or says there is nothing yet); pick questions by ticking them or by number, optionally at random; grade with AI or mark yourself; the result suggests a review answer (needs 3 or more questions).
- Long notes are written in groups of `##` sections so every part gets questions; each question keeps the passage it was written from and is graded against it (the whole note is no longer sent); questions whose passage changed are marked "Out of date".
- Migrations: `20261207000100_snapshot_note`, `20261208000100_note_quiz`, `20261209000100_quiz_limits`, `20261210000100_quiz_source`.

### Changed
- Restructure checks code line by line (indentation kept), wiki links and numbers, and warns when the result is much shorter than the original.
- AI calls stop before the platform time limit; the output ceiling follows the size of the note; a wrong model name is reported as a configuration problem; replacing saved quiz questions asks for confirmation and a thin new set no longer replaces a good one.

## 2026-12-04

### Added
- Math formulas (KaTeX) in notes and the editor preview.
- Callouts, code titles and line highlights, Mermaid diagrams, offline reading and install (PWA), and editor aids (list continuation, brackets, `[[` picker, link shortcuts).
- Highlights, a reading list (`/saved`), print styles and a focus mode, with Focus and Print buttons in the article toolbar.

## 2026-12-03

### Added
- Editor drafts kept in the browser; `npm run backup`; an error boundary for the admin area; a UI kit shared with `cloud-cert-prep` and `npm run check:ui-sync`.
- Search finds Vietnamese text typed without accents.
- Series admin: put the posts of a series in order cheaply.
- System documentation (architecture, data model, security, performance, operations).

## 2026-12-02

### Added
- Daily review reminder e-mail through Resend.
- Pagination for the home page, tag pages and the admin list.

### Changed
- Required fields marked in the editor; the interface is English only; cheaper post pages and lighter font loading.

## 2026-12-01

### Added
- First version: Markdown notes with `private` / `unlisted` / `published` states, tags, search, RSS, an admin editor, reading aids, image compression, text size and review reminders (spaced re-reading).
