// Creates the one admin account (and marks it as admin). Run it once per database:
//   node --env-file=.env.local scripts/create-admin.mjs
// Needs in the environment: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD.
// The service-role key bypasses every security rule: use it only here, never in the app's public environment.
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
if (!url || !key || !email || !password) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL and ADMIN_PASSWORD.");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Use a password of at least 10 characters.");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

let userId;
const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  if (created.error.code !== "email_exists") {
    console.error("Could not create the user:", created.error.message);
    process.exit(1);
  }
  const list = await supabase.auth.admin.listUsers({ perPage: 1000 });
  userId = list.data?.users.find((u) => u.email === email.toLowerCase())?.id;
  if (!userId) {
    console.error("The user exists but could not be found.");
    process.exit(1);
  }
  console.log("User already exists, keeping the current password.");
} else {
  userId = created.data.user.id;
  console.log("User created.");
}

const { error } = await supabase.from("admins").upsert({ user_id: userId }, { onConflict: "user_id" });
if (error) {
  console.error("Could not mark the user as admin:", error.message);
  process.exit(1);
}
console.log(`${email} is now the admin.`);
