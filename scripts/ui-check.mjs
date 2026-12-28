// `npm run check:ui`: drives the post editor and the quiz in a real browser, against the LOCAL stack only. The AI and image storage are
// answered by the test itself, so nothing leaves this machine. Start the app first:
//   npm run build && OPENAI_API_KEY=local-fake OPENAI_BASE_URL=http://127.0.0.1:9 npx next start -p 3200
// BASE_URL (default http://localhost:3200) and CHROMIUM_PATH change where it looks.
import { chromium } from "playwright-core";
import { localStack } from "./lib/check-kit.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3200";
const { sql, check, signUp, dropUsers, done } = localStack("supabase_db_devnotes");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const created = [];
let browser;
try {
  const me = await signUp("ui");
  created.push(me.uid);
  sql(`insert into public.admins (user_id) values ('${me.uid}')`);

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/snap/bin/chromium" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const asked = [];
  page.on("dialog", (d) => {
    asked.push(d.message());
    void d.accept();
  });

  // ---- answers in the AI's and the storage's place ----
  const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const usage = { prompt: 10, completion: 5, total: 15 };
  await page.route("**/admin/ai/restructure", (r) => json(r, { ok: true, result: { content_md: "## Restructured\n\nby the AI", notes: [] }, words: { before: 3, after: 3 }, missing: [], added: [], usage }));
  await page.route("**/admin/ai/suggest", (r) => json(r, { ok: true, result: { title: "Suggested title", tags: ["from-ai"], series: "" }, usage }));
  await page.route("**/storage/v1/object/note-images/**", (r) => json(r, { Key: "note-images/fake.png" }));

  const step = async (name, run) => {
    try {
      const ok = await run();
      check(name, ok !== false, "returned false");
    } catch (e) {
      check(name, false, e.message.split("\n").slice(0, 3).join(" | "));
    }
  };
  const textarea = page.getByRole("textbox", { name: "Content (Markdown)" });
  const title = page.getByPlaceholder("Post title");
  const saveButton = page.getByRole("button", { name: "Save", exact: true });
  const status = (text) => page.locator('[role="status"]').filter({ hasText: new RegExp(`^${text}$`) }).first();
  const value = (locator) => locator.inputValue();
  const menu = async (name, item) => {
    await page.getByRole("button", { name }).first().click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  const details = async () => {
    const summary = page.locator("details > summary").filter({ hasText: "Details" });
    if (!(await summary.evaluate((s) => s.parentElement.open))) await summary.click();
  };
  const row = (columns) => sql(`select ${columns} from public.notes where owner_id='${me.uid}' order by created_at limit 1`);
  const waitForDb = async (columns, wanted) => {
    for (let i = 0; i < 40; i++) {
      if (row(columns) === wanted) return true;
      await page.waitForTimeout(250);
    }
    throw new Error(`database has "${row(columns)}", wanted "${wanted}"`);
  };

  await page.goto(`${BASE}/login`);
  await page.locator("input[type=email]").fill(me.email);
  await page.locator("input[type=password]").fill("Test-pass-12345");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/admin/, { waitUntil: "commit" });

  // ---- the editor ----
  await page.goto(`${BASE}/admin/new`);
  await step("saving without a title says so", async () => {
    await textarea.fill("first words");
    await saveButton.click();
    await page.getByText("Enter a title to save the post.").waitFor();
  });
  await step("a new post is saved with a slug made from its title", async () => {
    await title.fill("Ui Check Post");
    await details();
    await page.getByRole("textbox", { name: "Tag" }).fill("docker, linux");
    await saveButton.click();
    await page.waitForURL(/\/admin\/[0-9a-f-]{36}/, { waitUntil: "commit" });
    await waitForDb("title || '|' || slug || '|' || content_md || '|' || array_to_string(tags, ',')", "Ui Check Post|ui-check-post|first words|docker,linux");
    await status("Saved").waitFor();
  });
  await step("typing marks it unsaved and Ctrl+S saves", async () => {
    await textarea.fill("second words");
    await status("Unsaved changes").waitFor();
    await textarea.press("Control+s");
    await waitForDb("content_md", "second words");
    await status("Saved").waitFor();
    // For a moment after a save the page loads itself again, and a key typed just then can be lost: let that finish first.
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
  });
  await step("Ctrl+B wraps the selection", async () => {
    await textarea.fill("bold me");
    await textarea.press("Control+a");
    await textarea.press("Control+b");
    await page.waitForTimeout(300);
    const after = await value(textarea);
    if (after !== "**bold me**") throw new Error(`the text is ${JSON.stringify(after)}`);
  });
  await step("the preview renders the text", async () => {
    await page.locator('[aria-label="Preview"] strong', { hasText: "bold me" }).waitFor();
  });
  await step("the toolbar puts in Markdown", async () => {
    await textarea.fill("");
    await page.getByRole("toolbar", { name: "Markdown formatting" }).getByRole("button").first().click();
    return (await value(textarea)).length > 0;
  });
  await step("fix heading levels, then undo it", async () => {
    await textarea.fill("### Deep\n\n#### Deeper\n\ntext");
    await menu("More actions", "Fix heading levels");
    const dialog = page.getByRole("dialog", { name: "Fix heading levels" });
    await dialog.getByRole("button", { name: /^(Fix|Use|Apply)/ }).click();
    const fixed = await value(textarea);
    await page.getByRole("button", { name: "Undo heading fix" }).click();
    return fixed.startsWith("## Deep") && (await value(textarea)).startsWith("### Deep");
  });
  await step("importing a .md file fills title, tags and text", async () => {
    // from memory, not from a file on disk: a sandboxed browser (snap) cannot read /tmp
    const buffer = Buffer.from("---\ntitle: Imported title\ntags: [alpha, beta]\n---\n\nimported body\n");
    await page.locator('input[type="file"][accept*=".md"]').setInputFiles({ name: "import.md", mimeType: "text/markdown", buffer });
    await page.waitForFunction(() => document.querySelector("#note-title").value === "Imported title");
    await details();
    return (await value(textarea)).includes("imported body") && (await value(page.getByRole("textbox", { name: "Tag" }))) === "alpha, beta";
  });
  await step("a pasted image is uploaded and linked in the text", async () => {
    await textarea.fill("");
    await textarea.evaluate((el, bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], "shot.png", { type: "image/png" }));
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, [...PNG]);
    await page.waitForFunction(() => /!\[shot\]\(.*note-images\/.*\)/.test(document.querySelector('[aria-label="Content (Markdown)"]').value));
  });
  await step("a .md file dropped on the text replaces it after asking", async () => {
    await textarea.fill("about to be replaced");
    const before = asked.length;
    await textarea.evaluate((el) => {
      const data = new DataTransfer();
      data.items.add(new File(["dropped body\n"], "drop.md", { type: "text/markdown" }));
      el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => document.querySelector('[aria-label="Content (Markdown)"]').value.trim() === "dropped body");
    return asked.length === before + 1 && asked.at(-1) === "Replace the current content with this file?";
  });
  await step("Restructure with AI replaces the text, Undo AI brings it back", async () => {
    await textarea.fill("plain words here");
    await menu("AI tools", "Restructure with AI");
    const dialog = page.getByRole("dialog", { name: "Restructure with AI" });
    await dialog.getByRole("button", { name: "Restructure", exact: true }).click();
    await dialog.getByRole("button", { name: "Use this version" }).click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Content (Markdown)"]').value.startsWith("## Restructured"));
    await page.getByRole("button", { name: "Undo AI" }).click();
    return (await value(textarea)) === "plain words here";
  });
  await step("Suggest details fills the ticked fields only", async () => {
    await title.fill("Kept title");
    await details();
    await page.getByRole("textbox", { name: "Tag" }).fill("");
    await menu("AI tools", "Suggest details");
    const dialog = page.getByRole("dialog", { name: "Suggest details" });
    await dialog.getByRole("button", { name: "Suggest", exact: true }).click();
    await dialog.getByRole("button", { name: "Fill in the ticked fields" }).click();
    await details();
    return (await value(title)) === "Kept title" && (await value(page.getByRole("textbox", { name: "Tag" }))) === "from-ai";
  });
  await step("History loads an old version into the editor", async () => {
    await saveButton.click();
    await waitForDb("title", "Kept title");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await textarea.fill("newer words");
    await saveButton.click();
    await waitForDb("content_md", "newer words");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await menu("More actions", "History");
    const dialog = page.getByRole("dialog", { name: "Version history" });
    await dialog.getByRole("list", { name: "Versions" }).getByRole("button").first().click();
    await dialog.getByRole("button", { name: /restore|use|load/i }).click();
    await dialog.waitFor({ state: "hidden" });
    await status("Unsaved changes").waitFor();
    const loaded = await value(textarea);
    // a version is kept at most once in five minutes: the one offered is the newest kept, not simply the save before
    const kept = sql(`select r.content_md from public.note_revisions r join public.notes n on n.id = r.note_id where n.owner_id='${me.uid}' order by r.created_at desc limit 1`);
    if (loaded !== kept || loaded === "newer words") throw new Error(`loaded ${JSON.stringify(loaded)}, the newest version is ${JSON.stringify(kept)}`);
  });
  await step("a share link can be made", async () => {
    await details();
    await page.getByRole("button", { name: /create.*link|share/i }).first().click();
    await page.getByRole("textbox", { name: "Share link" }).waitFor();
    return row("share_token is not null") === "t";
  });
  await step("unsaved text is offered again after a reload", async () => {
    await textarea.fill("only in the browser");
    await page.waitForTimeout(1500);
    await page.reload();
    await page.getByRole("button", { name: "Restore draft" }).click();
    return (await value(textarea)) === "only in the browser";
  });

  // ---- the quiz ----
  const noteText = "Containers share the kernel of the host. A virtual machine brings its own kernel and is heavier. ".repeat(4).trim();
  await step("saving the post the quiz is about", async () => {
    await textarea.fill(noteText);
    await saveButton.click();
    await waitForDb("content_md", noteText);
  });
  const noteId = row("id");
  const openQuiz = async () => {
    await page.goto(`${BASE}/admin/${noteId}`);
    await menu("AI tools", "Quiz me");
    return page.getByRole("dialog", { name: "Quiz me" });
  };

  await step("a highlight made with H is painted, saved and still there after a reload", async () => {
    await page.goto(`${BASE}/admin/${noteId}/read`);
    await page.locator("#note-article p").first().waitFor();
    await page.waitForTimeout(1000); // the page cross-fades in, and its key handlers start only after that
    await page.evaluate(() => {
      const node = document.createTreeWalker(document.querySelector("#note-article p"), NodeFilter.SHOW_TEXT).nextNode();
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 16);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await page.keyboard.press("h");
    const saved = () => sql(`select items->0->>'quote' from public.note_highlights where note_id='${noteId}'`);
    const painted = () => page.evaluate(() => CSS.highlights.get("note-highlight")?.size ?? 0);
    for (let i = 0; i < 40 && saved() !== "Containers share"; i++) await page.waitForTimeout(250);
    if (saved() !== "Containers share") throw new Error(`saved ${JSON.stringify(saved())}`);
    if ((await painted()) !== 1) throw new Error("not painted");
    await page.reload();
    await page.waitForFunction(() => CSS.highlights.get("note-highlight")?.size === 1);
  });

  await step("the doc view shows the post as a document, finds words in it and goes away again", async () => {
    await page.goto(`${BASE}/admin/${noteId}/read`);
    await page.getByRole("button", { name: "Doc view", exact: true }).click();
    await page.waitForFunction(() => document.title === "Document1.docx");
    if (await page.locator("header[data-focus-hide]").isVisible()) throw new Error("the app's header is still shown");
    if (await page.locator("#note-article > header > div").last().isVisible()) throw new Error("the post's buttons are still shown");
    await page.locator(".doc-status").getByText(/^[1-9][\d,]* words$/).waitFor();
    await page.keyboard.press("Control+f");
    await page.getByRole("textbox", { name: "Search in document" }).fill("kernel");
    await page.getByText(/^Result 1 of [1-9]\d*$/).waitFor();
    if ((await page.evaluate(() => CSS.highlights.get("doc-find")?.size ?? 0)) < 1) throw new Error("nothing painted");
    await page.reload(); // the choice is kept
    await page.waitForFunction(() => document.title === "Document1.docx");
    await page.getByRole("button", { name: "Leave the doc view" }).click();
    await page.waitForFunction(() => document.title !== "Document1.docx" && !document.documentElement.hasAttribute("data-doc"));
    await page.locator("header[data-focus-hide]").waitFor();
  });

  await step("the doc view keeps a diagram, and a heading or a found word comes into sight", async () => {
    const long = "word ".repeat(1200);
    const fence = "```";
    const md = `${fence}mermaid\ngraph LR; A-->B\n${fence}\n\n${long}needle\n\n## Far down\n\n${long}`;
    const id = sql(`insert into public.notes (owner_id, title, slug, content_md) values ('${me.uid}', 'Doc view long', 'doc-long-${me.uid.slice(0, 8)}', $doc$${md}$doc$) returning id`).split("\n")[0];
    await page.goto(`${BASE}/admin/${id}/read`);
    const diagram = page.locator("#note-article .mermaid-diagram svg");
    await diagram.waitFor();
    await page.getByRole("button", { name: "Doc view", exact: true }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.waitForTimeout(1000); // the diagram is drawn again for the view
    if ((await diagram.count()) !== 1) throw new Error("the diagram is gone");
    await page.getByRole("button", { name: "Far down" }).click();
    await page.waitForTimeout(300);
    const top = await page.locator("#note-article h2").evaluate((h) => h.getBoundingClientRect().top);
    if (top < 129 || top > 200) throw new Error(`the heading is at ${Math.round(top)}px`);
    await page.getByRole("textbox", { name: "Search in document" }).fill("needle");
    await page.waitForTimeout(300);
    const found = await page.evaluate(() => [...CSS.highlights.get("doc-find-current")][0].getBoundingClientRect().top);
    if (found < 129 || found > 970) throw new Error(`the word found is at ${Math.round(found)}px`);
    await page.evaluate(() => window.next.router.refresh()); // puts the app's icon back in the head
    await page.waitForTimeout(1500);
    const icons = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"]')].filter((l) => !l.href.startsWith("data:")).length);
    if (icons !== 0) throw new Error("the app's icon is back on the tab");
    // wide: the page is in the middle of the window, pane or not; narrow: it moves aside of the pane
    const edges = async (width) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(500);
      return page.locator("#note-article").evaluate((a) => ({ left: a.getBoundingClientRect().left, right: a.getBoundingClientRect().right, width: document.documentElement.clientWidth }));
    };
    const wide = await edges(1920);
    if (Math.abs((wide.left + wide.right) / 2 - wide.width / 2) > 6) throw new Error(`at 1920 the page is off centre: ${JSON.stringify(wide)}`);
    const narrow = await edges(1100);
    if (narrow.left < 315 || narrow.right > narrow.width) throw new Error(`at 1100 the page is not beside the pane: ${JSON.stringify(narrow)}`);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole("button", { name: "Leave the doc view" }).click();
    await page.waitForTimeout(1000);
    if ((await diagram.count()) !== 1) throw new Error("the diagram is gone after leaving");
    if (await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"]')].some((l) => l.href.startsWith("data:")))) throw new Error("the document's icon stayed");
    await page.getByRole("button", { name: "Doc view", exact: true }).click();
    // a full load with the view on: the tab has its document name before any script file has arrived
    const slow = async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue();
    };
    await page.route("**/*.js", slow);
    await page.reload({ waitUntil: "commit" });
    await page.waitForSelector("#note-article", { state: "attached" });
    const early = await page.evaluate(() => [document.title, ...[...document.querySelectorAll('link[rel~="icon"]')].map((l) => l.href.slice(0, 5))].join(" "));
    await page.unroute("**/*.js", slow);
    await page.waitForLoadState("load");
    if (!/^Document1\.docx( data:)+$/.test(early)) throw new Error(`before the scripts the tab was ${JSON.stringify(early)}`);
    // Back to the list: its own name returns to the tab
    await page.goto(`${BASE}/admin`);
    await page.waitForLoadState("networkidle");
    await page.evaluate((to) => window.next.router.push(to), `/admin/${id}/read`); // a move inside the app, as a link does
    await page.waitForFunction(() => document.title === "Document1.docx");
    await page.goBack();
    await page.waitForTimeout(1000);
    const title = await page.title();
    await page.evaluate(() => localStorage.removeItem("doc-view"));
    sql(`delete from public.notes where id='${id}'`);
    if (!title.startsWith("Posts")) throw new Error(`the list's tab is called ${JSON.stringify(title)}`);
  });

  // Writing is the AI's job: the run is answered here, and the questions are put in the database as the server would.
  await page.route("**/admin/ai/quiz/generate", async (route) => {
    const questions = JSON.stringify([
      { question: "What do containers share?", topic: "containers", reference: "The kernel of the host.", source: "Containers share the kernel of the host." },
      { question: "What does a virtual machine bring?", topic: "vm", reference: "Its own kernel.", source: "A virtual machine brings its own kernel and is heavier." },
    ]).replaceAll("'", "''");
    sql(`select set_config('request.jwt.claims', '{"sub":"${me.uid}"}', false); select public.replace_quiz_bank('${noteId}', repeat('a', 64), '${questions}'::jsonb)`);
    const bank = await (await page.request.post(`${BASE}/admin/ai/quiz/bank`, { data: { note_id: noteId } })).json();
    await json(route, { ok: true, wrote: 2, perKind: { essay: { wrote: 2, dropped: 1 } }, overview: bank.overview, usage });
  });
  await page.route("**/admin/ai/quiz/grade", (route) => {
    const { items } = route.request().postDataJSON();
    return json(route, { ok: true, usage, saved: false, summary: { points: items.length, total: items.length, percent: 100, suggestion: "good" }, grades: items.map(() => ({ verdict: "correct", feedback: "Graded by the test.", reference: "ref" })) });
  });

  await step("with no questions saved, the AI is offered; writing them shows the report", async () => {
    const dialog = await openQuiz();
    await dialog.getByText("No questions yet for this post").waitFor();
    await dialog.getByRole("button", { name: /write/i }).click();
    await dialog.getByText("Wrote and saved 2 questions").waitFor();
    await dialog.getByText("2 questions saved").waitFor();
    await dialog.getByText("1 suggested open question was left out", { exact: false }).waitFor();
  });
  await step("answers are checked by the AI and the result is shown", async () => {
    const dialog = page.getByRole("dialog", { name: "Quiz me" });
    await dialog.getByRole("button", { name: /^Start quiz · 2 questions/ }).click();
    await dialog.getByRole("textbox", { name: "Answer to question 1" }).fill("the kernel");
    await dialog.getByRole("textbox", { name: "Answer to question 2" }).fill("a kernel");
    await dialog.getByRole("button", { name: /check/i }).first().click();
    await dialog.getByText("Graded by the test.").first().waitFor();
  });
  await step("closing with unchecked answers asks first", async () => {
    let dialog = await openQuiz();
    await dialog.getByRole("button", { name: /^Start quiz/ }).click();
    await dialog.getByRole("textbox", { name: "Answer to question 1" }).fill("half an answer");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Quiz me" });
    await dialog.getByText("they are lost", { exact: false }).waitFor();
  });
  await step("answers can be shown, marked by hand and saved", async () => {
    const dialog = await openQuiz();
    await dialog.getByRole("button", { name: /^Start quiz/ }).click();
    await dialog.getByRole("textbox", { name: "Answer to question 1" }).fill("the kernel");
    await dialog.getByRole("button", { name: "Show answers (free)" }).click();
    for (const n of [1, 2]) await dialog.getByRole("group", { name: `How did you do on question ${n}?` }).getByRole("button", { name: "Got it" }).click();
    await dialog.getByRole("button", { name: "Save my marks" }).click();
    await dialog.getByRole("button", { name: /back/i }).waitFor();
    return sql(`select count(*) from public.note_quiz_attempts where note_id='${noteId}'`) === "1";
  });
  await step("ticking one saved question asks just that one", async () => {
    const dialog = await openQuiz();
    await dialog.getByRole("list", { name: "Saved questions" }).getByRole("checkbox").first().check();
    await dialog.getByRole("button", { name: /^Start quiz · 1 question$/ }).click();
    await dialog.getByRole("textbox", { name: "Answer to question 1" }).waitFor();
    return (await dialog.getByRole("textbox").count()) === 1;
  });

  // A request that is never answered, so that there is something to cancel.
  const hang = () => {};
  await step("a check by the AI can be cancelled and the answers stay", async () => {
    await page.route("**/admin/ai/quiz/grade", hang);
    const dialog = await openQuiz();
    await dialog.getByRole("button", { name: /^Start quiz/ }).click();
    await dialog.getByRole("textbox", { name: "Answer to question 1" }).fill("still here");
    await dialog.getByRole("button", { name: /check/i }).first().click();
    await dialog.getByText("Checking your answers…").waitFor();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.getByText("Checking your answers…").waitFor({ state: "hidden" });
    await page.unroute("**/admin/ai/quiz/grade", hang);
    return (await value(dialog.getByRole("textbox", { name: "Answer to question 1" }))) === "still here";
  });
  await step("writing more questions can be opened, started and cancelled", async () => {
    await page.route("**/admin/ai/quiz/generate", hang);
    const dialog = await openQuiz();
    await dialog.getByRole("button", { name: "Write questions…" }).click();
    await dialog.getByRole("button", { name: /^Write (?!questions…)/ }).click();
    await dialog.getByText("Writing the questions…").waitFor();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.getByText("2 questions saved").waitFor();
    await page.unroute("**/admin/ai/quiz/generate", hang);
  });

  await step("on a phone, a title in the series order page has room to be read", async () => {
    sql(`update public.notes set series_title='Ui series', series_slug='ui-${me.uid.slice(0, 8)}', series_order=1 where id='${noteId}'`);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${BASE}/admin/series/ui-${me.uid.slice(0, 8)}`);
    const { width } = await page.getByRole("list", { name: "Posts of the series, in order" }).getByRole("link").first().boundingBox();
    await page.setViewportSize({ width: 1440, height: 1000 });
    if (width < 180) throw new Error(`the title is ${Math.round(width)}px wide`);
  });
  await step("on a phone the preview is drawn only when its tab is chosen, and shows the latest text", async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${BASE}/admin/${noteId}`);
    const preview = page.locator('[aria-label="Preview"]');
    await textarea.fill("typed on a **phone**");
    await page.waitForTimeout(800);
    const hidden = await preview.locator("p").count();
    await page.getByRole("button", { name: "Preview", exact: true }).or(page.getByRole("tab", { name: "Preview" })).first().click();
    await preview.locator("strong", { hasText: "phone" }).waitFor();
    await page.setViewportSize({ width: 1440, height: 1000 });
    if (hidden !== 0) throw new Error("the hidden preview was drawn");
  });
  await step("the post list loads no reading page ahead", async () => {
    const asked = [];
    const note = (r) => {
      const h = r.headers();
      if (h["next-router-prefetch"] || h["next-router-segment-prefetch"]) asked.push(new URL(r.url()).pathname);
    };
    page.on("request", note);
    await page.goto(`${BASE}/admin`);
    await page.waitForTimeout(3000);
    page.off("request", note);
    if (asked.length === 0) throw new Error("nothing was loaded ahead at all, so this shows nothing");
    const read = asked.filter((p) => p.endsWith("/read"));
    if (read.length) throw new Error(`loaded ahead: ${read.join(" ")}`);
  });
  await step("the reading page shows the new text after a change", async () => {
    const see = async (words) => {
      await page.goto(`${BASE}/admin/${noteId}/read`);
      await page.locator("#note-article").getByText(words).waitFor();
    };
    sql(`update public.notes set content_md='the first reading' where id='${noteId}'`);
    await see("the first reading");
    await see("the first reading"); // the second time from what was kept
    sql(`update public.notes set content_md='the second reading' where id='${noteId}'`);
    await see("the second reading");
  });
  await step("a search for a tag keeps the accents in the passage it shows", async () => {
    sql(`update public.notes set content_md='Thẻ div bọc ngoài, viết là <div>, lưu trữ trạng thái của trang' where id='${noteId}'`);
    await page.goto(`${BASE}/admin?q=${encodeURIComponent("<div>")}`);
    await page.getByText("bọc ngoài", { exact: false }).first().waitFor();
  });
  await step("the post can be deleted", async () => {
    await page.goto(`${BASE}/admin/${noteId}`);
    await menu("More actions", "Delete post");
    await page.getByRole("dialog", { name: "Delete post" }).getByRole("button", { name: "Delete post" }).click();
    await page.waitForURL(/\/admin$/, { waitUntil: "commit" });
    return sql(`select count(*) from public.notes where id='${noteId}'`) === "0";
  });
  check("no errors in the page", errors.length === 0, errors);
} finally {
  await browser?.close();
  dropUsers(created);
}
done();
