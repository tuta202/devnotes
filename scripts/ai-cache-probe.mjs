// Does the configured model cache the prompt on Chat Completions, and is a cache write billed? (cases 1-9 of docs/ai/prompt-caching.md)
// Run: npm run ai:cache-probe   (needs OPENAI_API_KEY in .env.local; OPENAI_MODEL / OPENAI_BASE_URL are used when set)
// Cost: about 17 calls of ~3,000 prompt tokens and a few output tokens (well under one cent on a luna-class model).
// Sends only made-up text, never a note. Prints the cache numbers of every call; nothing is saved.

const key = process.env.OPENAI_API_KEY;
if (!key) {
  console.error("Set OPENAI_API_KEY (for example in .env.local) and run: npm run ai:cache-probe");
  process.exit(1);
}
const model = process.env.OPENAI_MODEL || "gpt-6-luna";
const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const effort = (process.env.OPENAI_REASONING_EFFORT || "low").trim().toLowerCase();

const schemaA = { type: "object", additionalProperties: false, required: ["words"], properties: { words: { type: "integer" } } };
const schemaB = { type: "object", additionalProperties: false, required: ["words", "topic"], properties: { words: { type: "integer" }, topic: { type: "string" } } };
const SYSTEM = { role: "system", content: "You count things. Answer with the JSON object only." };
const EXPLICIT = { prompt_cache_options: { mode: "explicit" } };

/** About 3,000 tokens of made-up study text, different on every run (so an earlier run's cache cannot answer for this one). */
function note(nonce) {
  const lines = [];
  for (let i = 1; i <= 90; i++) lines.push(`Section ${nonce}-${i}: the queue ${nonce}-${i} keeps its items in order, and a worker takes the oldest item first; the limit is ${i * 7} items.`);
  return lines.join("\n");
}
const notesText = (nonce) => `<notes>\n${note(nonce)}\n</notes>`;
const oneMessage = (nonce, tail) => [SYSTEM, { role: "user", content: `${notesText(nonce)}\n${tail}` }];
const notesApart = (nonce, tail) => [SYSTEM, { role: "user", content: notesText(nonce) }, { role: "user", content: tail }];
const notesMarked = (nonce, tail) => [SYSTEM, { role: "user", content: [{ type: "text", text: notesText(nonce), prompt_cache_breakpoint: { mode: "explicit" } }] }, { role: "user", content: tail }];

async function call(label, messages, { schema = schemaA, name = "probe", extra = {} } = {}) {
  const body = {
    model,
    max_completion_tokens: 2_000,
    messages,
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
    ...extra,
  };
  if (effort !== "off") body.reasoning_effort = effort;
  const t = Date.now();
  const res = await fetch(`${base}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
  const ms = Date.now() - t;
  if (!res.ok) {
    console.log(label.padEnd(40), "HTTP", res.status, (await res.text()).slice(0, 200).replace(/\s+/g, " "));
    return;
  }
  const u = (await res.json()).usage ?? {};
  const d = u.prompt_tokens_details ?? {};
  console.log(label.padEnd(40), `${String(ms).padStart(5)} ms  prompt=${u.prompt_tokens}  read(cached)=${d.cached_tokens}  write=${d.cache_write_tokens}`, `(completion=${u.completion_tokens}, reasoning=${u.completion_tokens_details?.reasoning_tokens})`);
}

const run = Date.now().toString(36);
console.log(`model ${model}, reasoning_effort ${effort === "off" ? "(not sent)" : effort}, endpoint ${base}\n`);

console.log("Default caching (the provider decides; the mark is at the end of the last message)");
await call("1 first call", oneMessage(`${run}a`, "Count the sections."));
await call("2 same request again", oneMessage(`${run}a`, "Count the sections."));
await call("3 same notes, other last sentence", oneMessage(`${run}a`, "Count the words instead."));
await call("4 same messages, other schema", oneMessage(`${run}a`, "Count the sections."), { schema: schemaB, name: "probe_b" });
console.log("  5 two identical NEW requests at the same moment:");
await Promise.all([call("  5a", oneMessage(`${run}b`, "Count the sections.")), call("  5b", oneMessage(`${run}b`, "Count the sections."))]);

console.log("\n6 notes in their own message, three requests with a different last message");
await call("6a", notesApart(`${run}c`, "Count the sections."));
await call("6b", notesApart(`${run}c`, "Count the words instead, in a short way."));
await call("6c", notesApart(`${run}c`, "Count the queues."));

console.log("\n7 prompt_cache_options explicit, no mark: no cache and no write (what the app now sends)");
await call("7a", oneMessage(`${run}d`, "Count the sections."), { extra: EXPLICIT });
await call("7b same again", oneMessage(`${run}d`, "Count the sections."), { extra: EXPLICIT });

console.log("\n8 explicit mark right after the notes, three requests with a different last message");
await call("8a", notesMarked(`${run}e`, "Count the sections."), { extra: EXPLICIT });
await call("8b", notesMarked(`${run}e`, "Count the words instead, in a short way."), { extra: EXPLICIT });
await call("8c", notesMarked(`${run}e`, "Count the queues."), { extra: EXPLICIT });

console.log("\n9 same marked notes, other schema");
await call("9a", notesMarked(`${run}e`, "Count again."), { schema: schemaB, name: "probe_b", extra: EXPLICIT });

console.log("\nRead it (see docs/ai/prompt-caching.md): 2 reads and 3 does not = the mark sits at the end of the whole prompt. 4 and 9 do not read = a different schema loses the cache.");
console.log("7 has write=0 and read=0 = the app's setting stops cache writes. 8b and 8c read = a mark you place yourself shares the part before it.");
