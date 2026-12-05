// `npm run check:ui-sync`: cloud-cert-prep and devnotes share a small UI kit that is COPIED between the two repositories.
// This script compares the shared files (and the design tokens in globals.css) with the sibling repository and fails when
// they differ, so a change made on one side is not forgotten on the other.
//
//   npm run check:ui-sync                       compares with ../devnotes (or ../cloud-cert-prep from devnotes)
//   npm run check:ui-sync -- --other <folder>   compares with another folder
//
// This file is itself a shared file: keep the two copies identical. When the sibling folder is missing (for example in CI,
// which checks out one repository only) the check is skipped with a note and exits 0.
//
// Not in the list on purpose, because the two apps really differ: tint.ts (colours by vendor / by tag), zoom-image.tsx,
// sign-in-form.tsx, theme-menu.tsx (devnotes can open the menu to the side of the rail), and the components that only one app uses.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SHARED = [
  "scripts/check-ui-sync.mjs",
  "src/components/ui/badge.tsx",
  "src/components/ui/button.tsx",
  "src/components/ui/card.tsx",
  "src/components/ui/close-guard.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/flash-message.tsx",
  "src/components/ui/icons.tsx",
  "src/components/ui/input.tsx",
  "src/components/ui/page-header.tsx",
  "src/components/ui/pagination.tsx",
  "src/components/ui/skeleton.tsx",
  "src/components/ui/toast.tsx",
  "src/components/use-leave-warning.ts",
  "src/lib/cn.ts",
  "src/lib/paging.ts",
  "src/lib/theme-init.ts",
  "src/lib/theme.ts",
];
const TOKEN_FILE = "src/app/globals.css";
const REPOS = ["cloud-cert-prep", "devnotes"];

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argIndex = process.argv.indexOf("--other");
const other = argIndex > -1 ? resolve(process.argv[argIndex + 1] ?? "") : resolve(here, "..", REPOS.find((r) => r !== basename(here)) ?? "");

if (!existsSync(other)) {
  console.log(`check:ui-sync skipped: ${other} not found (nothing to compare with).`);
  process.exit(0);
}

const read = (root, file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n") : null);
const problems = [];

for (const file of SHARED) {
  const a = read(here, file);
  const b = read(other, file);
  if (a === null || b === null) problems.push(`${file}: missing in ${a === null ? basename(here) : basename(other)}`);
  else if (a !== b) problems.push(`${file}: differs  (diff ${join(here, file)} ${join(other, file)})`);
}

/** The custom properties (`--name: value;`) declared in a stylesheet, as a sorted list without duplicates. */
const tokens = (css) => [...new Set((css ?? "").match(/^\s*--[\w-]+\s*:[^;{}]+;/gm)?.map((l) => l.trim().replace(/\s+/g, " ")) ?? [])].sort();
const ta = tokens(read(here, TOKEN_FILE));
const tb = tokens(read(other, TOKEN_FILE));
const onlyHere = ta.filter((t) => !tb.includes(t));
const onlyOther = tb.filter((t) => !ta.includes(t));
for (const t of onlyHere) problems.push(`${TOKEN_FILE}: only in ${basename(here)}: ${t}`);
for (const t of onlyOther) problems.push(`${TOKEN_FILE}: only in ${basename(other)}: ${t}`);

if (problems.length > 0) {
  console.error(`UI kit is out of sync with ${basename(other)}:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`UI kit in sync with ${basename(other)} (${SHARED.length} files, ${ta.length} design tokens).`);
