// Shared by the black-box security checks of cloud-cert-prep and devnotes (keep both copies identical: check:ui-sync compares them).
// It only ever talks to the LOCAL Supabase stack: it refuses any other address, so it can never create accounts on the cloud.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export function localStack(defaultContainer) {
  const env = Object.fromEntries(
    readFileSync(new URL("../../.env.local", import.meta.url), "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
  );
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url ?? "")) {
    console.error(`Refusing to run: NEXT_PUBLIC_SUPABASE_URL is "${url}", not a local Supabase.`);
    process.exit(2);
  }
  if (!key || !serviceKey) {
    console.error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY (local) are needed in .env.local.");
    process.exit(2);
  }
  const container = process.env.SUPABASE_DB_CONTAINER ?? defaultContainer;
  const sql = (s) => execFileSync("docker", ["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-At", "-F", " ", "-c", s]).toString().trim();

  async function call(method, path, { token, body, headers = {}, raw } = {}) {
    const r = await fetch(`${url}${path}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    const text = await r.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: r.status, json };
  }

  const short = (x) => (JSON.stringify(x) ?? "").slice(0, 160);
  const denied = (r) => r.status >= 400;
  const emptyOrDenied = (r) => r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
  let failed = 0;
  function check(name, ok, detail) {
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  <-- ${short(detail)}`}`);
  }

  // Self sign-up is switched off, so test accounts are made the way an admin's server does it: through the Admin API.
  async function signUp(prefix) {
    const email = `${prefix}-${Date.now()}@example.test`;
    const password = "Test-pass-12345";
    const made = await call("POST", "/auth/v1/admin/users", { token: serviceKey, body: { email, password, email_confirm: true } });
    if (!made.json.id) throw new Error(`could not create test account: ${short(made)}`);
    const login = await call("POST", "/auth/v1/token?grant_type=password", { body: { email, password } });
    if (!login.json.access_token) throw new Error(`test account could not sign in: ${short(login)}`);
    return { token: login.json.access_token, refresh: login.json.refresh_token, uid: made.json.id, email };
  }

  const dropUsers = (ids) => {
    for (const id of ids) {
      try {
        sql(`delete from auth.users where id='${id}'`);
      } catch {
        /* best effort */
      }
    }
  };

  const done = () => {
    console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
    process.exit(failed === 0 ? 0 : 1);
  };

  return { url, key, serviceKey, sql, call, short, denied, emptyOrDenied, check, signUp, dropUsers, done };
}
