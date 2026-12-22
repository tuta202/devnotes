// `npm run check:security`: black-box access test against the LOCAL stack. A (the owner), B (another person) and someone signed out: every attempt by B to reach A's notes, history, schedule, quiz, series or images, to publish, or to take a shared slug must fail. Run it after any change to RLS, grants or functions. It refuses anything but localhost.
import { localStack } from "./lib/check-kit.mjs";

const { serviceKey: SERVICE_KEY, sql, call, denied, emptyOrDenied, check, signUp, dropUsers, done } = localStack("supabase_db_devnotes");
const REP = { Prefer: "return=representation" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const created = [];
const objects = [];
let savedDigest = null;
try {
  console.log("== Setup ==");
  const A = await signUp("owner");
  created.push(A.uid);
  const B = await signUp("invited");
  created.push(B.uid);
  const C = await signUp("third");
  created.push(C.uid);
  sql(`insert into public.admins (user_id) values ('${A.uid}')`); // A owns the site (in the real database this is the one existing administrator)
  const a = (m, p, o = {}) => call(m, p, { ...o, token: A.token });
  const b = (m, p, o = {}) => call(m, p, { ...o, token: B.token });
  const stamp = Date.now().toString(36);

  // A writes: a private note, an unlisted one, and two posts of a series.
  const mk = async (who, row) => (await who("POST", "/rest/v1/notes", { body: row, headers: REP })).json?.[0];
  const x = await mk(a, { slug: `x-${stamp}`, title: "A private", content_md: "secret of A", status: "private" });
  const u = await mk(a, { slug: `u-${stamp}`, title: "A unlisted", content_md: "shared by A", status: "unlisted" });
  const r1 = await mk(a, { slug: `r1-${stamp}`, title: "A react 1", status: "private", series_title: "react", series_slug: `react-${stamp}`, series_order: 1 });
  const r2 = await mk(a, { slug: `r2-${stamp}`, title: "A react 2", status: "private", series_title: "react", series_slug: `react-${stamp}`, series_order: 2 });
  if (!x?.id || !u?.id || !r1?.id || !r2?.id) throw new Error("the owner could not create notes: apply the migrations to the local database first");
  check("each note is stamped with its owner", x.owner_id === A.uid, x);
  await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { content_md: "secret of A, edited" } }); // takes a history snapshot
  await a("POST", "/rest/v1/note_reviews", { body: { note_id: x.id, due_on: new Date().toISOString().slice(0, 10) } });
  await a("POST", "/rest/v1/rpc/replace_quiz_bank", { body: { p_note_id: x.id, p_hash: "a".repeat(64), p_questions: [{ question: "Q?", topic: "t", reference: "r", source: "s" }] } });
  await a("POST", "/rest/v1/rpc/record_quiz_attempt", { body: { p_note_id: x.id, p_source: "self", p_items: [{ question: "Q?", answer: "a", verdict: "correct" }] } });
  const legacy = `2026/12/legacy-check-${stamp}.png`;
  objects.push(`${A.uid}/a.png`, legacy);
  let r = await a("POST", `/storage/v1/object/note-images/${A.uid}/a.png`, { raw: PNG, headers: { "Content-Type": "image/png" } });
  check("A uploads under their own folder", r.status < 300, r);
  r = await a("POST", `/storage/v1/object/note-images/${legacy}`, { raw: PNG, headers: { "Content-Type": "image/png" } });
  check("A (the site owner) can still use the old date folders", r.status < 300, r);

  console.log("== B (a second person) ==");
  r = await b("GET", `/rest/v1/notes?select=id&owner_id=eq.${A.uid}&status=neq.published`);
  check("B reads none of A's non-public notes", emptyOrDenied(r), r);
  r = await b("GET", `/rest/v1/notes?select=id,content_md&id=eq.${x.id}`);
  check("B cannot read A's private note by id", emptyOrDenied(r), r);
  r = await b("GET", `/rest/v1/notes?select=id&id=eq.${u.id}`);
  check("B cannot list A's unlisted note (a shared note is reached by its link only)", emptyOrDenied(r), r);
  r = await b("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { title: "hacked" }, headers: REP });
  check("B cannot edit A's note", emptyOrDenied(r), r);
  r = await b("DELETE", `/rest/v1/notes?id=eq.${x.id}`, { headers: REP });
  check("B cannot delete A's note", emptyOrDenied(r), r);
  r = await b("POST", "/rest/v1/notes", { body: { slug: `bx-${stamp}`, title: "t", owner_id: A.uid }, headers: REP });
  check("B cannot create a note owned by A", denied(r), r);
  r = await b("POST", "/rest/v1/notes", { body: { slug: `pub-${stamp}`, title: "t", status: "published" }, headers: REP });
  check("B cannot publish (nobody can)", denied(r), r);
  r = await b("POST", "/rest/v1/notes", { body: { slug: `u-${stamp}`, title: "B shared", content_md: "shared by B", status: "unlisted" }, headers: REP });
  const bu = r.json?.[0];
  check("B may use the slug of A's shared note, and the answer says nothing about A (slugs are per person)", r.status < 300 && bu?.owner_id === B.uid, r);
  r = await b("POST", "/rest/v1/notes", { body: { slug: `x-${stamp}`, title: "B private", content_md: "secret of B" }, headers: REP });
  const bx = r.json?.[0];
  check("B may use the same slug as A's PRIVATE note (slugs are per person)", r.status < 300 && bx?.owner_id === B.uid, r);
  r = await b("PATCH", `/rest/v1/notes?id=eq.${bx?.id}`, { body: { owner_id: A.uid }, headers: REP });
  check("B cannot hand a note to A", denied(r), r);
  r = await b("PATCH", `/rest/v1/notes?id=eq.${bx?.id}`, { body: { status: "published" }, headers: REP });
  check("B cannot publish an own note either", denied(r), r);
  r = await a("GET", `/rest/v1/notes?select=id&owner_id=eq.${B.uid}`);
  check("A (the site owner) does not see B's notes either", emptyOrDenied(r), r);

  console.log("== What hangs on a note ==");
  for (const [table, what] of [["note_revisions", "history"], ["note_reviews", "review schedule"], ["note_quiz_questions", "quiz questions"], ["note_quiz_attempts", "quiz results"]]) {
    r = await b("GET", `/rest/v1/${table}?select=*&note_id=eq.${x.id}`);
    check(`B reads none of A's ${what}`, emptyOrDenied(r), r);
    r = await a("GET", `/rest/v1/${table}?select=*&note_id=eq.${x.id}`);
    check(`A reads their own ${what}`, r.status < 300 && Array.isArray(r.json) && r.json.length > 0, r);
  }
  r = await b("POST", "/rest/v1/note_reviews", { body: { note_id: x.id, due_on: "2030-01-01" } });
  check("B cannot put A's note in a review schedule", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/replace_quiz_bank", { body: { p_note_id: x.id, p_hash: "b".repeat(64), p_questions: [{ question: "hijack" }] } });
  check("B cannot rewrite A's quiz bank", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/record_quiz_attempt", { body: { p_note_id: x.id, p_source: "self", p_items: [{ question: "q", answer: "a", verdict: "correct" }] } });
  check("B cannot record a quiz on A's note", denied(r), r);
  console.log("== Quiz question kinds ==");
  const blankQ = { question: "Bridge has no _____ so containers use _____.", topic: "t", reference: "Bridge has no DNS so containers use IP.", source: "s", data: { answers: ["DNS", "IP"] } };
  const choiceQ = { question: "Which?", topic: "t", reference: "r", source: "s", data: { options: [{ text: "a", correct: true, why: "w" }, { text: "b", correct: false, why: "w" }, { text: "c", correct: false, why: "w" }, { text: "d", correct: true, why: "w" }] } };
  const kindsOf = () => sql(`select kind || ':' || count(*) from public.note_quiz_questions where note_id = '${x.id}' group by kind order by kind`).split("\n").join(",");
  r = await a("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "blank", p_hash: "c".repeat(64), p_questions: [blankQ] } });
  check("A writes fill-in-the-blank questions", r.status < 300, r);
  r = await a("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "choice", p_hash: "c".repeat(64), p_questions: [choiceQ] } });
  check("A writes multiple-choice questions (one or two right)", r.status < 300, r);
  check("each kind is kept apart: the essays are still there next to the new kinds", kindsOf() === "blank:1,choice:1,essay:1", kindsOf());
  r = await a("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "blank", p_hash: "d".repeat(64), p_questions: [blankQ, blankQ] } });
  check("writing a kind again replaces only that kind", r.status < 300 && kindsOf() === "blank:2,choice:1,essay:1", kindsOf());
  r = await a("POST", "/rest/v1/rpc/replace_quiz_bank", { body: { p_note_id: x.id, p_hash: "e".repeat(64), p_questions: [{ question: "New essay?", topic: "t", reference: "r", source: "s" }] } });
  check("the function the old code calls (replace_quiz_bank) replaces the essays and never the other kinds", r.status < 300 && kindsOf() === "blank:2,choice:1,essay:1", kindsOf());
  for (const [what, kind, q] of [
    ["a blank question whose blanks do not match its hidden terms", "blank", { ...blankQ, question: "Only one _____ here." }],
    ["a blank question without hidden terms", "blank", { question: "x _____", topic: "t", reference: "r", source: "s" }],
    ["a blank answer that is not text", "blank", { ...blankQ, data: { answers: [1, 2] } }],
    ["a choice question with three options", "choice", { ...choiceQ, data: { options: choiceQ.data.options.slice(0, 3) } }],
    ["a choice question with no right option", "choice", { ...choiceQ, data: { options: choiceQ.data.options.map((o) => ({ ...o, correct: false })) } }],
    ["a choice question with three right options", "choice", { ...choiceQ, data: { options: choiceQ.data.options.map((o, i) => ({ ...o, correct: i < 3 })) } }],
    ["a choice option whose 'correct' is not a boolean", "choice", { ...choiceQ, data: { options: choiceQ.data.options.map((o) => ({ ...o, correct: "true" })) } }],
    ["a question with no text", "essay", { question: "  " }],
  ]) {
    r = await a("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: kind, p_hash: "f".repeat(64), p_questions: [q] } });
    check(`a malformed question is refused: ${what}`, denied(r), r);
  }
  check("…and the refused calls changed nothing", kindsOf() === "blank:2,choice:1,essay:1", kindsOf());
  r = await a("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "scenario", p_hash: "f".repeat(64), p_questions: [blankQ] } });
  check("an unknown kind is refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "choice", p_hash: "b".repeat(64), p_questions: [choiceQ] } });
  check("B cannot write questions of any kind on A's note", denied(r) && kindsOf() === "blank:2,choice:1,essay:1", r);
  r = await call("POST", "/rest/v1/rpc/replace_quiz_kind", { body: { p_note_id: x.id, p_kind: "choice", p_hash: "b".repeat(64), p_questions: [choiceQ] } });
  check("a visitor who is not signed in cannot either", denied(r), r);
  r = await a("POST", "/rest/v1/rpc/quiz_item_valid", { body: { p_kind: "essay", q: { question: "x" } } });
  check("the helper that checks the shape is not callable from outside", denied(r), r);
  r = await a("POST", "/rest/v1/rpc/record_quiz_attempt", { body: { p_note_id: x.id, p_source: "auto", p_items: [{ question: "Q?", answer: "a", verdict: "correct" }] } });
  check("a quiz the app checked by itself can be recorded (source 'auto')", r.status < 300, r);
  r = await a("POST", "/rest/v1/rpc/record_quiz_attempt", { body: { p_note_id: x.id, p_source: "robot", p_items: [{ question: "Q?", answer: "a", verdict: "correct" }] } });
  check("any other source is refused", denied(r), r);
  r = await a("PATCH", `/rest/v1/note_quiz_questions?note_id=eq.${x.id}`, { body: { data: { options: [] } }, headers: REP });
  check("nobody writes the questions table directly, not even the owner", emptyOrDenied(r), r);
  r = await a("GET", `/rest/v1/note_quiz_questions?select=kind,data&note_id=eq.${x.id}&kind=eq.choice`);
  check("the owner can read their own questions with their kinds", r.status < 300 && r.json?.length === 1 && r.json[0].data.options.length === 4, r);
  r = await b("GET", `/rest/v1/note_quiz_questions?select=kind,data&note_id=eq.${x.id}`);
  check("B reads none of A's questions of any kind (the right answers are in them)", emptyOrDenied(r), r);

  await b("POST", "/rest/v1/rpc/snapshot_note", { body: { p_note_id: x.id } });
  r = await a("GET", `/rest/v1/note_revisions?select=id&note_id=eq.${x.id}`);
  check("snapshot_note by B added nothing to A's history", Array.isArray(r.json) && r.json.length === 1, r);

  console.log("== Series ==");
  r = await b("POST", "/rest/v1/notes", { body: { slug: `b1-${stamp}`, title: "B react 1", series_title: "react", series_slug: `react-${stamp}`, series_order: 1 }, headers: REP });
  const b1 = r.json?.[0];
  r = await b("POST", "/rest/v1/rpc/admin_series_summary", { body: {} });
  check("B's series list holds only B's series (one post)", Array.isArray(r.json) && r.json.length === 1 && Number(r.json[0].note_count) === 1, r);
  r = await b("POST", "/rest/v1/rpc/reorder_series", { body: { p_series_slug: `react-${stamp}`, p_ids: [r1.id, r2.id] } });
  check("B cannot reorder A's series by naming A's posts", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/reorder_series", { body: { p_series_slug: `react-${stamp}`, p_ids: [b1?.id] } });
  check("B can reorder their own series", r.status < 300, r);
  r = await a("POST", "/rest/v1/rpc/reorder_series", { body: { p_series_slug: `react-${stamp}`, p_ids: [r2.id, r1.id] } });
  check("A can reorder their own series (B's post with the same series name is not in it)", r.status < 300, r);

  console.log("== Daily e-mail ==");
  savedDigest = sql("select value from public.private_config where key = 'digest_token_sha256'");
  sql(`insert into public.private_config (key, value) values ('digest_token_sha256', encode(sha256(convert_to('digest-token-for-checks', 'utf8')), 'hex')) on conflict (key) do update set value = excluded.value`);
  await b("POST", "/rest/v1/note_reviews", { body: { note_id: bx.id, due_on: "2000-01-01" } });
  r = await call("POST", "/rest/v1/rpc/review_digest", { body: { p_token: "digest-token-for-checks", p_today: "2100-01-01" } });
  const titles = (Array.isArray(r.json) ? r.json : []).map((n) => n.title);
  check("the digest lists the owner's due note", titles.includes("A private"), r);
  check("the digest never lists B's titles", !titles.includes("B private"), r);
  r = await call("POST", "/rest/v1/rpc/review_digest", { body: { p_token: "wrong-token-0123456789", p_today: "2100-01-01" } });
  check("the digest with a wrong token is empty", Array.isArray(r.json) && r.json.length === 0, r);

  console.log("== AI allowance ==");
  const c = (m, p, o = {}) => call(m, p, { ...o, token: C.token });
  r = await call("POST", "/rest/v1/rpc/ai_spend", { body: {} });
  check("nobody signed in: ai_spend refused", denied(r), r);
  r = await a("POST", "/rest/v1/rpc/ai_spend", { body: {} });
  check("the owner of the site is never limited", r.json?.allowed === true && r.json?.limit === null, r);
  r = await b("POST", "/rest/v1/rpc/ai_spend", { body: {} });
  check("a new person has no AI uses (0 a day)", r.json?.allowed === false && r.json?.limit === 0, r);
  for (const [fn, body] of [["admin_set_ai_limit", { p_user_id: B.uid, p_limit: 500 }], ["admin_ai_overview", {}]]) {
    r = await b("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`B cannot call ${fn} (it is the owner's)`, denied(r), r);
  }
  for (const table of ["user_settings", "ai_usage"]) {
    for (const [who, name] of [[a, "the owner"], [b, "B"]]) {
      r = await who("GET", `/rest/v1/${table}?select=*&limit=1`);
      check(`${name}: ${table} cannot be read directly`, emptyOrDenied(r), r);
      r = await who("POST", `/rest/v1/${table}`, { body: { user_id: B.uid, ai_per_day: 500 }, headers: REP });
      check(`${name}: ${table} cannot be written directly`, denied(r), r);
    }
  }
  r = await a("POST", "/rest/v1/rpc/admin_set_ai_limit", { body: { p_user_id: A.uid, p_limit: 5 } });
  check("the owner cannot set a limit on the owner", denied(r), r);
  for (const bad of [-1, 501]) {
    r = await a("POST", "/rest/v1/rpc/admin_set_ai_limit", { body: { p_user_id: B.uid, p_limit: bad } });
    check(`a limit of ${bad} is refused`, denied(r), r);
  }
  r = await a("POST", "/rest/v1/rpc/admin_set_ai_limit", { body: { p_user_id: B.uid, p_limit: 2 } });
  check("the owner gives B 2 uses a day", r.status < 300, r);
  const takes = [];
  for (let i = 0; i < 3; i++) takes.push((await b("POST", "/rest/v1/rpc/ai_spend", { body: {} })).json?.allowed);
  check("B can take exactly 2 uses, not a third", JSON.stringify(takes) === "[true,true,false]", takes);
  r = await b("POST", "/rest/v1/rpc/ai_refund", { body: {} });
  r = await b("POST", "/rest/v1/rpc/ai_spend", { body: {} });
  check("a use given back (a failed call) can be taken again", r.json?.allowed === true, r);
  await b("POST", "/rest/v1/rpc/ai_add_tokens", { body: { p_tokens: 1234 } });
  r = await a("POST", "/rest/v1/rpc/admin_ai_overview", { body: {} });
  const rowB = Array.isArray(r.json) ? r.json.find((x) => x.user_id === B.uid) : null;
  check("the owner sees B's uses and tokens (and nothing else about B)", rowB?.used_today === 2 && Number(rowB?.tokens_7d) === 1234 && Object.keys(rowB).sort().join() === "ai_per_day,calls_7d,tokens_7d,used_today,user_id", rowB);
  r = await b("POST", "/rest/v1/rpc/my_account", { body: {} });
  check("B sees their own allowance", r.json?.ai_limit === 2 && r.json?.ai_used === 2 && r.json?.owner === false, r);
  r = await a("POST", "/rest/v1/rpc/admin_set_ai_limit", { body: { p_user_id: C.uid, p_limit: 1 } });
  const race = await Promise.all(Array.from({ length: 8 }, () => c("POST", "/rest/v1/rpc/ai_spend", { body: {} })));
  check("8 clicks at the same moment on 1 remaining use: exactly one is allowed", race.filter((x) => x.json?.allowed === true).length === 1, race.map((x) => x.json));

  console.log("== Daily e-mail, one per person ==");
  r = await call("POST", "/rest/v1/rpc/review_digest_people", { body: { p_token: "wrong-token-0123456789", p_today: "2100-01-01" } });
  check("a wrong token gets nothing", Array.isArray(r.json) && r.json.length === 0, r);
  await a("POST", "/rest/v1/rpc/set_my_review_email", { body: { p_on: true } });
  r = await call("POST", "/rest/v1/rpc/review_digest_people", { body: { p_token: "digest-token-for-checks", p_today: "2100-01-01" } });
  let rows = Array.isArray(r.json) ? r.json : [];
  check("only the person who asked is listed (B has not yet)", rows.every((x) => x.user_id === A.uid) && rows.length > 0, rows);
  r = await b("POST", "/rest/v1/rpc/set_my_review_email", { body: { p_on: true } });
  check("B asks for the e-mail", r.status < 300, r);
  r = await call("POST", "/rest/v1/rpc/review_digest_people", { body: { p_token: "digest-token-for-checks", p_today: "2100-01-01" } });
  rows = Array.isArray(r.json) ? r.json : [];
  check("B's group holds B's notes and B's address only", rows.filter((x) => x.user_id === B.uid).every((x) => x.email === B.email && x.title === "B private") && rows.some((x) => x.user_id === B.uid), rows);
  check("A's group never holds B's titles", rows.filter((x) => x.user_id === A.uid).every((x) => x.email === A.email && x.title !== "B private"), rows);
  check("a person who did not ask (C) is not listed", !rows.some((x) => x.user_id === C.uid), rows);
  r = await b("POST", "/rest/v1/rpc/set_my_review_email", { body: { p_on: false } });
  r = await a("POST", "/rest/v1/rpc/my_account", { body: {} });
  check("B's switch changed only B (A still has the e-mail on)", r.json?.review_email === true, r);

  console.log("== Images ==");
  objects.push(`${B.uid}/b.png`);
  r = await b("POST", `/storage/v1/object/note-images/${B.uid}/b.png`, { raw: PNG, headers: { "Content-Type": "image/png" } });
  check("B uploads under their own folder", r.status < 300, r);
  r = await b("POST", `/storage/v1/object/note-images/${A.uid}/evil.png`, { raw: PNG, headers: { "Content-Type": "image/png" } });
  check("B cannot upload into A's folder", denied(r), r);
  r = await b("POST", "/storage/v1/object/note-images/2026/12/evil.png", { raw: PNG, headers: { "Content-Type": "image/png" } });
  check("B cannot upload into an old date folder", denied(r), r);
  r = await b("POST", "/storage/v1/object/list/note-images", { body: { prefix: A.uid, limit: 10 } });
  check("B cannot list A's folder", r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await b("DELETE", `/storage/v1/object/note-images/${A.uid}/a.png`);
  const still = await call("GET", `/storage/v1/object/public/note-images/${A.uid}/a.png`);
  check("B cannot delete A's image", still.status === 200, { delete: r, after: still.status });
  r = await b("DELETE", `/storage/v1/object/note-images/${legacy}`);
  const stillLegacy = await call("GET", `/storage/v1/object/public/note-images/${legacy}`);
  check("B cannot delete an image of an old date folder", stillLegacy.status === 200, { delete: r, after: stillLegacy.status });
  r = await b("DELETE", `/storage/v1/object/note-images/${B.uid}/b.png`);
  const gone = await call("GET", `/storage/v1/object/public/note-images/${B.uid}/b.png`);
  check("B deletes their own image", gone.status >= 400, { delete: r, after: gone.status });
  r = await call("GET", `/storage/v1/object/public/note-images/${A.uid}/a.png`);
  check("images stay readable by everyone (public bucket)", r.status === 200, r.status);

  console.log("== Counts on the posts list ==");
  const own = (uid) => Number(sql(`select count(*) from public.notes where owner_id = '${uid}'`));
  const tagsOwn = (uid) => sql(`select coalesce(string_agg(tag || ':' || n, ',' order by n desc, tag collate "C"), '') from (select t.tag, count(*) n from public.notes x cross join lateral unnest(x.tags) as t(tag) where x.owner_id = '${uid}' group by t.tag) q`);
  r = await a("POST", "/rest/v1/rpc/my_note_counts", { body: {} });
  check("A's counts are the counts of A's own notes", r.status < 300 && Number(r.json?.[0]?.total) === own(A.uid) && Number(r.json?.[0]?.private_count) + Number(r.json?.[0]?.unlisted_count) === own(A.uid), r);
  r = await b("POST", "/rest/v1/rpc/my_note_counts", { body: {} });
  check("B's counts are the counts of B's own notes, A's are not in them", r.status < 300 && Number(r.json?.[0]?.total) === own(B.uid), r);
  r = await a("POST", "/rest/v1/rpc/my_tag_counts", { body: {} });
  check("A's tag counts are the tags of A's own notes, with how many notes carry each", r.status < 300 && Array.isArray(r.json) && r.json.map((t) => `${t.tag}:${t.uses}`).join(",") === tagsOwn(A.uid), { got: r.json, want: tagsOwn(A.uid) });
  r = await b("POST", "/rest/v1/rpc/my_tag_counts", { body: {} });
  check("B's tag counts never hold A's tags", r.status < 300 && Array.isArray(r.json) && r.json.map((t) => `${t.tag}:${t.uses}`).join(",") === tagsOwn(B.uid), { got: r.json, want: tagsOwn(B.uid) });

  console.log("== Not signed in ==");
  r = await call("GET", "/rest/v1/notes?select=id&status=neq.published");
  check("nobody reads a non-public note", emptyOrDenied(r), r);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u.share_token } });
  check("a shared note opens by its link", Array.isArray(r.json) && r.json.length === 1, r);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: `x-${stamp}` } });
  check("a private note's slug opens nothing", Array.isArray(r.json) && r.json.length === 0, r);
  for (const [fn, body] of [
    ["replace_quiz_bank", { p_note_id: x.id, p_hash: "a".repeat(64), p_questions: [] }],
    ["record_quiz_attempt", { p_note_id: x.id, p_source: "self", p_items: [] }],
    ["snapshot_note", { p_note_id: x.id }],
    ["reorder_series", { p_series_slug: `react-${stamp}`, p_ids: [r1.id] }],
    ["admin_series_summary", {}],
    ["my_note_counts", {}],
    ["my_tag_counts", {}],
  ]) {
    r = await call("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused`, denied(r), r);
  }
  for (const table of ["note_reviews", "note_revisions", "note_quiz_questions", "note_quiz_attempts", "admins", "private_config"]) {
    r = await call("GET", `/rest/v1/${table}?select=*&limit=1`);
    check(`${table}: refused or empty`, emptyOrDenied(r), r);
  }
  r = await call("POST", "/auth/v1/signup", { body: { email: `selfsignup-${Date.now()}@example.test`, password: "Test-pass-12345" } });
  check("self sign-up is refused", r.status >= 400 && r.json?.error_code === "signup_disabled", r);

  console.log("== People (only the owner of the site manages accounts) ==");
  for (const [fn, body] of [
    ["admin_list_users", {}],
    ["admin_get_user", { p_user_id: A.uid }],
    ["admin_list_audit", { p_limit: 5 }],
    ["admin_log", { p_action: "user_created", p_target_id: A.uid, p_target_email: "x@example.test", p_details: {} }],
    ["admin_revoke_sessions", { p_user_id: A.uid }],
  ]) {
    r = await b("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`B (not the owner): rpc ${fn} refused`, denied(r), r);
    r = await call("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`nobody signed in: rpc ${fn} refused`, denied(r), r);
  }
  r = await a("POST", "/rest/v1/rpc/admin_list_users", { body: {} });
  const emails = Array.isArray(r.json) ? r.json.map((u) => u.email) : [];
  check("the owner lists the accounts", emails.includes(A.email) && emails.includes(B.email), r);
  check("…and sees no note counts or any note content of anybody", Array.isArray(r.json) && r.json.every((u) => Object.keys(u).sort().join() === "created_at,email,id,is_admin,last_active"), r.json?.[0]);
  r = await a("POST", "/rest/v1/rpc/admin_get_user", { body: { p_user_id: B.uid } });
  check("the owner reads one account", r.status < 300 && r.json?.email === B.email && r.json?.is_admin === false, r);
  r = await a("POST", "/rest/v1/rpc/admin_revoke_sessions", { body: { p_user_id: A.uid } });
  check("the owner's own sessions cannot be revoked from here", denied(r), r);
  r = await a("POST", "/rest/v1/rpc/admin_log", { body: { p_action: "user_created", p_target_id: B.uid, p_target_email: B.email, p_details: { check: stamp } } });
  check("the owner writes a line in the activity log", r.status < 300, r);
  r = await a("POST", "/rest/v1/rpc/admin_list_audit", { body: { p_limit: 5 } });
  check("…and reads it back, with the actor taken from the session", Array.isArray(r.json) && r.json.some((x) => x.details?.check === stamp && x.actor_email === A.email), r);
  r = await a("POST", "/rest/v1/rpc/admin_log", { body: { p_action: "made_up", p_target_id: null, p_target_email: "x", p_details: {} } });
  check("the log accepts only the known actions", denied(r), r);
  for (const [who, name] of [[a, "the owner"], [b, "B"], [(m, p, o) => call(m, p, o), "nobody signed in"]]) {
    r = await who("GET", "/rest/v1/admin_audit?select=*&limit=1");
    check(`${name}: the log table cannot be read directly`, emptyOrDenied(r), r);
    r = await who("DELETE", "/rest/v1/admin_audit?id=gt.0");
    check(`${name}: the log cannot be erased`, denied(r), r);
  }
  r = await a("POST", "/rest/v1/rpc/admin_list_audit", { body: { p_limit: 5 } });
  check("…and the line written earlier is still there after those attempts", Array.isArray(r.json) && r.json.some((x) => x.details?.check === stamp), r);
  const before = await call("POST", "/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: B.refresh } });
  check("B can renew their session before it is revoked", before.status === 200 && Boolean(before.json?.refresh_token), before);
  r = await a("POST", "/rest/v1/rpc/admin_revoke_sessions", { body: { p_user_id: B.uid } });
  check("the owner revokes B's sessions", r.status < 300, r);
  const after = await call("POST", "/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: before.json?.refresh_token ?? B.refresh } });
  check("B can no longer renew their session", after.status >= 400, after);

  console.log("== Nothing is public ==");
  r = await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { status: "published" }, headers: REP });
  check("not even the owner of the site can publish a note (the database refuses it)", denied(r), r);
  r = await a("POST", "/rest/v1/notes", { body: { slug: `pub2-${stamp}`, title: "t", status: "published" }, headers: REP });
  check("…nor create one that is published", denied(r), r);
  r = await call("GET", "/rest/v1/notes?select=id,title&limit=5");
  check("a visitor who is not signed in reads nothing from the notes table, shared notes included", emptyOrDenied(r), r);
  r = await b("GET", `/rest/v1/notes?select=id&id=eq.${u.id}`);
  check("B cannot read A's shared note through the table either (only the link opens it)", emptyOrDenied(r), r);
  r = await b("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { title: "hacked" }, headers: REP });
  check("…nor edit it", emptyOrDenied(r), r);

  console.log("== Share links ==");
  check("a shared note has a 32-character random token, made by the database", /^[0-9a-f]{32}$/.test(u.share_token ?? ""), u);
  check("a private note has no token", x.share_token === null, x);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u.share_token } });
  check("the link gives a visitor the title, text, summary and date, and nothing else (no id, slug, tags; of a series only its name and place)", r.json?.length === 1 && Object.keys(r.json[0]).sort().join() === "content_md,excerpt,series_count,series_position,series_title,title,updated_at" && r.json[0].title === "A unlisted", r);
  check("a note in no series has no series name or place", r.json?.[0]?.series_title === null && r.json[0].series_position === null && r.json[0].series_count === null, r);
  // A shared note in a series says "part 2 of 5" and the series name: never another post's title, slug or link. Another person's series
  // with the same slug is not counted, and the place follows the order of the series page (position, then creation date, then slug).
  const sSlug = `ser-${stamp}`;
  await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { series_title: "Shared series", series_slug: sSlug, series_order: 1 } });
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { series_title: "Shared series", series_slug: sSlug, series_order: 2 } });
  await b("POST", "/rest/v1/notes", { body: { slug: `bser-${stamp}`, title: "B same series slug", content_md: "b", status: "private", series_title: "Shared series", series_slug: sSlug, series_order: 1 } });
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u.share_token } });
  check("a shared note in a series gets its name and place: part 2 of 2 (the other person's series of the same slug is not counted)", r.json?.[0]?.series_title === "Shared series" && r.json[0].series_position === 2 && r.json[0].series_count === 2, r);
  check("…and nothing of the other post (its title and text are not in what the visitor gets)", !JSON.stringify(r.json).includes("A private") && !JSON.stringify(r.json).includes("secret of A") && !JSON.stringify(r.json).includes("B same series slug"), r);
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { series_order: 0 } });
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u.share_token } });
  check("moving the post to the front of its series changes its place at once: part 1 of 2", r.json?.[0]?.series_position === 1 && r.json[0].series_count === 2, r);
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { series_title: null, series_slug: null, series_order: null } });
  await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { series_title: null, series_slug: null, series_order: null } });
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: `u-${stamp}` } });
  check("the slug of a shared note opens nothing", Array.isArray(r.json) && r.json.length === 0, r);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: "0".repeat(32) } });
  check("an unknown token opens nothing", Array.isArray(r.json) && r.json.length === 0, r);
  r = await call("POST", "/rest/v1/rpc/get_public_note", { body: { p_slug: `u-${stamp}` } });
  check("the old door (open by slug) is gone, or opens nothing", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  const tokenOf = (id) => sql(`select coalesce(share_token, '-') from public.notes where id = '${id}'`);
  const updatedOf = (id) => sql(`select updated_at from public.notes where id = '${id}'`);
  const u0 = tokenOf(u.id);
  r = await b("POST", "/rest/v1/notes", { body: { slug: `bt-${stamp}`, title: "B tries A's token", status: "unlisted", share_token: u0 }, headers: REP });
  check("B cannot give a note of their own A's token (the database ignores what a client sends)", r.status < 300 && r.json?.[0]?.share_token !== u0 && /^[0-9a-f]{32}$/.test(r.json?.[0]?.share_token ?? ""), r);
  check("two people with the same slug each have their own link", bu?.share_token && bu.share_token !== u0, bu);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: bu?.share_token } });
  check("…and B's link opens B's note, not A's", r.json?.[0]?.title === "B shared", r);
  r = await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { share_token: "f".repeat(32) }, headers: REP });
  check("A cannot pick the token of their own note", tokenOf(u.id) === u0, r);
  // (that PATCH wrote nothing real, and a write that changes nothing is still a "save": it stamps the date, as it always did)
  const edited1 = updatedOf(u.id);
  r = await b("POST", "/rest/v1/rpc/renew_share_link", { body: { p_note_id: u.id } });
  check("B cannot make a new link for A's note", (denied(r) || r.json === null) && tokenOf(u.id) === u0, r);
  r = await call("POST", "/rest/v1/rpc/renew_share_link", { body: { p_note_id: u.id } });
  check("a visitor cannot make a new link", denied(r) && tokenOf(u.id) === u0, r);
  r = await a("POST", "/rest/v1/rpc/renew_share_link", { body: { p_note_id: x.id } });
  check("a private note has nothing to renew", r.json === null && tokenOf(x.id) === "-", r);
  r = await a("POST", "/rest/v1/rpc/renew_share_link", { body: { p_note_id: u.id } });
  const u1 = r.json;
  check("A can make a new link for a shared note", typeof u1 === "string" && /^[0-9a-f]{32}$/.test(u1) && u1 !== u0 && tokenOf(u.id) === u1, r);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u0 } });
  check("…and the old link stops working at once", Array.isArray(r.json) && r.json.length === 0, r);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u1 } });
  check("…and the new one opens the note", r.json?.length === 1, r);
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { status: "private" } });
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u1 } });
  check("stopping to share closes the link and removes the token", r.json?.length === 0 && tokenOf(u.id) === "-", r);
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { status: "unlisted" } });
  const u2 = tokenOf(u.id);
  check("sharing again makes a different link (an old link never comes back)", /^[0-9a-f]{32}$/.test(u2) && u2 !== u0 && u2 !== u1, u2);
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: u1 } });
  check("…the link from before stopping stays dead", r.json?.length === 0, r);
  check("sharing, stopping and renewing do not change the note's \"updated\" date", updatedOf(u.id) === edited1, { before: edited1, after: updatedOf(u.id) });

  console.log("== Highlights ==");
  const hl = (n, extra = {}) => ({ id: `h${n}-${stamp}`, quote: `quote ${n}`, prefix: "before ", suffix: " after", t: n, ...extra });
  const addHl = (who, noteId, items) => who("POST", "/rest/v1/rpc/add_note_highlights", { body: { p_note_id: noteId, p_items: items } });
  const rmHl = (who, noteId, ids) => who("POST", "/rest/v1/rpc/remove_note_highlights", { body: { p_note_id: noteId, p_ids: ids } });
  const stored = (noteId) => JSON.parse(sql(`select coalesce((select items::text from public.note_highlights where note_id='${noteId}'), '[]')`));
  r = await addHl(a, x.id, [hl(1), hl(2)]);
  check("A adds highlights to their own note", r.status < 300 && stored(x.id).length === 2, r);
  r = await addHl(a, x.id, [hl(2), hl(3, { id: `dup-${stamp}`, quote: "quote 1" })]);
  check("…a highlight that is already there (same id, or same passage) is not added twice", r.status < 300 && stored(x.id).length === 2, stored(x.id));
  r = await addHl(a, x.id, [hl(4, { evil: "<script>" })]);
  check("…only the known fields are kept", r.status < 300 && stored(x.id).length === 3 && !JSON.stringify(stored(x.id)).includes("evil"), stored(x.id));
  r = await a("GET", `/rest/v1/note_highlights?select=items&note_id=eq.${x.id}`);
  check("A reads them back", Array.isArray(r.json) && r.json.length === 1 && r.json[0].items.length === 3, r);
  r = await b("GET", `/rest/v1/note_highlights?select=items&note_id=eq.${x.id}`);
  check("B cannot read A's highlights", emptyOrDenied(r), r);
  r = await addHl(b, x.id, [hl(9)]);
  check("B cannot add a highlight to A's note", denied(r) && stored(x.id).length === 3, r);
  r = await rmHl(b, x.id, [hl(1).id]);
  check("B cannot remove a highlight of A's note", denied(r) && stored(x.id).length === 3, r);
  r = await call("POST", "/rest/v1/rpc/add_note_highlights", { body: { p_note_id: x.id, p_items: [hl(9)] } });
  check("a visitor who is not signed in cannot add one", denied(r), r);
  r = await call("GET", `/rest/v1/note_highlights?select=items`);
  check("…nor read any", emptyOrDenied(r), r);
  r = await a("PATCH", `/rest/v1/note_highlights?note_id=eq.${x.id}`, { body: { items: [] }, headers: REP });
  check("nobody writes the table directly, not even the owner", denied(r) && stored(x.id).length === 3, r);
  r = await a("POST", "/rest/v1/note_highlights", { body: { note_id: u.id, items: [hl(7)] }, headers: REP });
  check("…nor inserts into it", denied(r), r);
  for (const [what, items] of [["a blank quote", [hl(5, { quote: "   " })]], ["a quote of 2001 characters", [hl(5, { quote: "q".repeat(2001) })]], ["a time that is not a number", [hl(5, { t: "5" })]], ["a list that is not a list", { id: "x" }]]) {
    r = await addHl(a, x.id, items);
    check(`a malformed highlight is refused (${what})`, denied(r) && stored(x.id).length === 3, r);
  }
  r = await rmHl(a, x.id, [hl(1).id]);
  check("A removes one highlight", r.status < 300 && stored(x.id).length === 2 && !stored(x.id).some((h) => h.id === hl(1).id), stored(x.id));
  r = await addHl(a, x.id, Array.from({ length: 200 }, (_, i) => hl(100 + i)));
  check("only the newest 200 are kept", r.status < 300 && stored(x.id).length === 200 && stored(x.id).at(-1).id === hl(299).id, stored(x.id).length);

  // Notes on highlights: written while reading, changed through their own function.
  const setNote = (who, noteId, id, note) => who("POST", "/rest/v1/rpc/set_note_highlight_note", { body: { p_note_id: noteId, p_id: id, p_note: note } });
  const noteOf = (noteId, id) => stored(noteId).find((h) => h.id === id)?.note;
  r = await setNote(a, x.id, hl(100).id, "what it means");
  check("A writes a note on one of their highlights", r.status < 300 && noteOf(x.id, hl(100).id) === "what it means" && stored(x.id).length === 200, r);
  r = await addHl(a, x.id, [hl(300)]);
  check("…past 200 the oldest highlight without a note goes, not the one with a note", r.status < 300 && stored(x.id).length === 200 && noteOf(x.id, hl(100).id) === "what it means" && !stored(x.id).some((h) => h.id === hl(101).id) && stored(x.id).at(-1).id === hl(300).id, stored(x.id).length);
  r = await setNote(a, x.id, hl(100).id, "  a changed note \n");
  check("…the note can be changed (and is trimmed)", r.status < 300 && noteOf(x.id, hl(100).id) === "a changed note", r);
  r = await setNote(b, x.id, hl(100).id, "B was here");
  check("B cannot write a note on A's highlight", denied(r) && noteOf(x.id, hl(100).id) === "a changed note", r);
  r = await call("POST", "/rest/v1/rpc/set_note_highlight_note", { body: { p_note_id: x.id, p_id: hl(100).id, p_note: "anon" } });
  check("a visitor who is not signed in cannot write one", denied(r) && noteOf(x.id, hl(100).id) === "a changed note", r);
  r = await setNote(a, x.id, hl(100).id, "n".repeat(1001));
  check("a note of 1001 characters is refused", denied(r) && noteOf(x.id, hl(100).id) === "a changed note", r);
  r = await setNote(a, x.id, hl(100).id, "n".repeat(1000));
  check("…one of 1000 is kept", r.status < 300 && noteOf(x.id, hl(100).id) === "n".repeat(1000), r);
  r = await setNote(a, x.id, hl(100).id, "a changed note");
  r = await setNote(a, x.id, `nope-${stamp}`, "x");
  check("a note on a highlight that is not there is refused", denied(r), r);
  r = await setNote(a, x.id, "i".repeat(41), "x");
  check("…and so is an id that is too long", denied(r), r);
  r = await setNote(a, u.id, hl(1).id, "x");
  check("A cannot use one note's id on another of their notes", denied(r), r);
  r = await setNote(a, x.id, hl(100).id, "   ");
  check("a blank text takes the note off", r.status < 300 && noteOf(x.id, hl(100).id) === undefined && stored(x.id).some((h) => h.id === hl(100).id), stored(x.id).find((h) => h.id === hl(100).id));
  r = await addHl(a, x.id, [hl(301, { note: "  looked up  " }), hl(302, { note: "   " })]);
  check("a highlight can come with its note (trimmed), a blank one is left out", r.status < 300 && noteOf(x.id, hl(301).id) === "looked up" && noteOf(x.id, hl(302).id) === undefined, r);
  for (const [what, note] of [["1001 characters", "n".repeat(1001)], ["a number", 5], ["null", null], ["a list", ["x"]]]) {
    r = await addHl(a, x.id, [hl(303, { note })]);
    check(`a bad note is refused (${what})`, denied(r) && !stored(x.id).some((h) => h.id === hl(303).id), r);
  }

  // Copies of one passage: the highlight remembers which copy (`n`), so identical-looking copies are not taken for one highlight.
  const copy = (id, n, extra = {}) => ({ id: `${id}-${stamp}`, quote: "same row", prefix: "| ", suffix: " |", t: 1, ...(n === undefined ? {} : { n }), ...extra });
  r = await addHl(a, u.id, [copy("c0", 0), copy("c1", 1)]);
  check("two copies of one passage (same quote and words before, other `n`) are both kept", r.status < 300 && stored(u.id).length === 2 && stored(u.id).map((h) => h.n).join() === "0,1", stored(u.id));
  r = await addHl(a, u.id, [copy("c1b", 1)]);
  check("…the same copy again is not added twice", r.status < 300 && stored(u.id).length === 2, stored(u.id));
  r = await addHl(a, u.id, [copy("c-old")]);
  check("…a highlight without `n` (made before it existed) still counts as the same passage", r.status < 300 && stored(u.id).length === 2, stored(u.id));
  for (const [what, n] of [["below 0", -1], ["above 9999", 10000], ["not a whole number", 1.5], ["text", "1"], ["null", null]]) {
    r = await addHl(a, u.id, [copy("bad", 5, { n })]);
    check(`a bad occurrence number is refused (${what})`, denied(r) && stored(u.id).length === 2, r);
  }
  for (const field of ["id", "quote", "prefix", "suffix", "t"]) {
    const without = copy("miss", 7);
    delete without[field];
    r = await addHl(a, u.id, [without]);
    check(`a highlight with no ${field} at all is refused`, denied(r) && stored(u.id).length === 2, r);
  }
  r = await addHl(b, u.id, [copy("evil", 3)]);
  check("B cannot add a copy to A's note either", denied(r) && stored(u.id).length === 2, r);

  console.log("== Search in your own notes ==");
  const search = (who, query, extra = {}) => who("POST", "/rest/v1/rpc/search_my_notes", { body: { p_query: query, ...extra } });
  const hasId = (r, id) => Array.isArray(r.json) && r.json.some((row) => row.id === id);
  const accented = await mk(a, { slug: `hoc-${stamp}`, title: "Hoc lap trinh", content_md: "Chúng ta bắt đầu với lập trình nâng cao.", status: "private", tags: ["hoc"] });
  r = await search(a, "secret of A");
  check("A finds their own note by a word of its text, with the passage that matched", hasId(r, x.id) && String(r.json.find((row) => row.id === x.id)?.snippet).includes("\u0001"), r);
  r = await search(a, "lap trinh");
  check("…words typed without accents find the accented text", hasId(r, accented?.id), r);
  r = await search(a, "nâng cao", { p_tag: "hoc" });
  check("…and the tag filter narrows the search", hasId(r, accented?.id) && !hasId(r, x.id), r);
  r = await search(b, "secret of A");
  check("B's search never finds a word of A's text", Array.isArray(r.json) && r.json.length === 0, r);
  r = await search(b, "A private");
  check("…nor a title of A", Array.isArray(r.json) && r.json.length === 0, r);
  r = await search(b, "shared by A");
  check("…nor the text of A's shared note", Array.isArray(r.json) && r.json.length === 0, r);
  for (const wild of ["%", "_", "\\"]) {
    r = await search(b, wild);
    check(`B searching "${wild}" (a pattern character) gets nothing, not everything`, Array.isArray(r.json) && r.json.length === 0, r);
  }
  r = await search(a, "%");
  check("…and for A it is only a character: no note has one", Array.isArray(r.json) && r.json.length === 0, r);
  r = await call("POST", "/rest/v1/rpc/search_my_notes", { body: { p_query: "secret" } });
  check("a visitor who is not signed in cannot search", denied(r), r);

  console.log("== Bookmarks ==");
  const bookmarkedOf = (id) => sql(`select coalesce(bookmarked_at::text, '-') from public.notes where id = '${id}'`);
  const searchHashOf = (id) => sql(`select md5(search::text) from public.notes where id = '${id}'`);
  const x0 = { updated: updatedOf(x.id), search: searchHashOf(x.id) };
  r = await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { bookmarked_at: new Date().toISOString() }, headers: REP });
  check("A bookmarks their own note", r.status < 300 && r.json?.length === 1 && bookmarkedOf(x.id) !== "-", r);
  check("…bookmarking is not an edit: the \"updated\" date and the search column stay as they were", updatedOf(x.id) === x0.updated && searchHashOf(x.id) === x0.search, { before: x0, after: { updated: updatedOf(x.id), search: searchHashOf(x.id) } });
  r = await b("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { bookmarked_at: new Date().toISOString() }, headers: REP });
  check("B cannot bookmark A's note", emptyOrDenied(r) && bookmarkedOf(u.id) === "-", r);
  r = await call("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { bookmarked_at: new Date().toISOString() }, headers: REP });
  check("a visitor who is not signed in cannot bookmark anything", emptyOrDenied(r) && bookmarkedOf(u.id) === "-", r);
  r = await b("GET", `/rest/v1/notes?select=bookmarked_at&id=eq.${x.id}`);
  check("B cannot read whether A bookmarked a note", emptyOrDenied(r), r);
  r = await search(a, "", { p_bookmarked: true });
  check("A's search narrowed to bookmarks finds the bookmarked note, with its mark, and not the others", hasId(r, x.id) && !hasId(r, accented?.id) && r.json.find((row) => row.id === x.id)?.bookmarked_at != null, r);
  r = await search(a, "", { p_bookmarked: null, p_limit: 100 });
  check("…without the narrowing it finds the others too", hasId(r, x.id) && hasId(r, accented?.id), r);
  r = await call("POST", "/rest/v1/rpc/search_my_notes", { token: B.token, body: { p_query: "secret", p_bookmarked: true } });
  check("B's search narrowed to bookmarks never finds A's bookmarked note", Array.isArray(r.json) && r.json.length === 0, r);
  // (the link of `u` was changed by the share checks above, so share it again and read the token it has now)
  const bookmarkShared = await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { status: "unlisted", bookmarked_at: new Date().toISOString() }, headers: REP });
  r = await call("POST", "/rest/v1/rpc/get_shared_note", { body: { p_token: bookmarkShared.json?.[0]?.share_token } });
  check("a bookmarked note's shared page gives a visitor nothing about the bookmark", bookmarkShared.status < 300 && r.json?.length === 1 && !("bookmarked_at" in r.json[0]) && Object.keys(r.json[0]).sort().join() === "content_md,excerpt,series_count,series_position,series_title,title,updated_at", r);
  await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { title: "A private, edited" } });
  check("a real edit of a bookmarked note still changes its \"updated\" date", updatedOf(x.id) !== x0.updated, { before: x0.updated, after: updatedOf(x.id) });
  r = await a("PATCH", `/rest/v1/notes?id=eq.${x.id}`, { body: { bookmarked_at: null }, headers: REP });
  check("A takes the bookmark off", r.status < 300 && bookmarkedOf(x.id) === "-", r);
  await a("PATCH", `/rest/v1/notes?id=eq.${u.id}`, { body: { bookmarked_at: null } });

  console.log("== Read marks ==");
  const readRows = (noteId) => Number(sql(`select count(*) from public.note_reads where note_id = '${noteId}'`));
  const x1 = { updated: updatedOf(x.id), search: searchHashOf(x.id) };
  r = await a("POST", "/rest/v1/note_reads", { body: { note_id: x.id }, headers: REP });
  check("A marks their own note as read", r.status < 300 && readRows(x.id) === 1, r);
  check("…marking is not an edit: the \"updated\" date and the search column stay as they were", updatedOf(x.id) === x1.updated && searchHashOf(x.id) === x1.search, { before: x1, after: { updated: updatedOf(x.id), search: searchHashOf(x.id) } });
  r = await a("POST", "/rest/v1/note_reads?on_conflict=note_id", { body: { note_id: x.id }, headers: { Prefer: "resolution=ignore-duplicates" } });
  check("…marking it again is ignored (one row per note)", r.status < 300 && readRows(x.id) === 1, r);
  r = await a("GET", `/rest/v1/note_reads?select=note_id,read_at&note_id=eq.${x.id}`);
  check("A reads their mark back", Array.isArray(r.json) && r.json.length === 1, r);
  r = await b("GET", `/rest/v1/note_reads?select=note_id&note_id=eq.${x.id}`);
  check("B cannot see A's mark", emptyOrDenied(r), r);
  r = await b("POST", "/rest/v1/note_reads", { body: { note_id: u.id }, headers: REP });
  check("B cannot mark A's note as read", denied(r) && readRows(u.id) === 0, r);
  r = await b("DELETE", `/rest/v1/note_reads?note_id=eq.${x.id}`, { headers: REP });
  check("B cannot remove A's mark", emptyOrDenied(r) && readRows(x.id) === 1, r);
  r = await call("POST", "/rest/v1/note_reads", { body: { note_id: u.id }, headers: REP });
  check("a visitor who is not signed in cannot mark anything", denied(r) && readRows(u.id) === 0, r);
  r = await call("GET", "/rest/v1/note_reads?select=note_id");
  check("…nor read any mark", emptyOrDenied(r), r);
  r = await a("POST", "/rest/v1/note_reads", { body: { note_id: u.id, read_at: "2000-01-01T00:00:00Z" }, headers: REP });
  check("the time of a mark cannot be chosen", denied(r) && readRows(u.id) === 0, r);
  r = await a("PATCH", `/rest/v1/note_reads?note_id=eq.${x.id}`, { body: { read_at: "2000-01-01T00:00:00Z" }, headers: REP });
  check("a mark cannot be changed, only added or removed", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await a("POST", "/rest/v1/note_reads", { body: { note_id: "00000000-0000-0000-0000-000000000000" }, headers: REP });
  check("a note that does not exist cannot be marked", denied(r), r);
  r = await a("DELETE", `/rest/v1/note_reads?note_id=eq.${x.id}`, { headers: REP });
  check("A marks it as not read again", r.status < 300 && readRows(x.id) === 0, r);
  const doomed = await mk(a, { slug: `doomed-${stamp}`, title: "A, to delete", status: "private" });
  await a("POST", "/rest/v1/note_reads", { body: { note_id: doomed.id } });
  const marksBefore = readRows(doomed.id);
  await a("DELETE", `/rest/v1/notes?id=eq.${doomed.id}`);
  check("a mark goes with its note", marksBefore === 1 && readRows(doomed.id) === 0, { before: marksBefore, after: readRows(doomed.id) });

  for (const fn of ["search_notes", "list_tags", "list_series"]) {
    r = await call("POST", `/rest/v1/rpc/${fn}`, { body: fn === "search_notes" ? { p_query: "secret", p_limit: 10 } : {} });
    check(`rpc ${fn} (public pages, dropped by 20261212000200) does not exist`, r.status === 404, r);
  }
} finally {
  try {
    if (savedDigest !== null && savedDigest !== "") sql(`update public.private_config set value = '${savedDigest.replace(/'/g, "''")}' where key = 'digest_token_sha256'`);
    else sql("delete from public.private_config where key = 'digest_token_sha256'");
  } catch { /* best effort */ }
  try { sql("delete from public.admin_audit where actor_email like '%@example.test'"); } catch { /* best effort */ }
  for (const path of objects) {
    try { await call("DELETE", `/storage/v1/object/note-images/${path}`, { token: SERVICE_KEY }); } catch { /* best effort */ }
  }
  dropUsers(created);
}

done();
