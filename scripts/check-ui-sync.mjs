// Compares the code copied between cloud-cert-prep and devnotes (scripts, behaviour hooks, small libraries) with the sibling repository.
// The look is NOT compared: since 2026-12-13 each app has its own colours and components. This file is shared too: keep both copies identical.
// Skipped when the sibling folder is missing (CI).
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SHARED = [
  "scripts/check-ui-sync.mjs",
  "scripts/lib/backup-kit.mts",
  "scripts/lib/check-kit.mjs",
  "scripts/lib/eslint-rules.mjs",
  "src/components/ui/close-guard.tsx",
  "src/components/use-leave-warning.ts",
  "src/components/use-menu.ts",
  "src/lib/cn.ts",
  "src/lib/highlight-dom.ts",
  "src/lib/highlight-text.ts",
  "src/lib/keep-on-screen.ts",
  "src/lib/paging.ts",
  "src/lib/theme-init.ts",
  "src/lib/theme.ts",
  "tests/eslint-rules.test.ts",
  "tests/highlight-text.test.ts",
  "tests/keep-on-screen.test.ts",
];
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

if (problems.length > 0) {
  console.error(`Shared code is out of sync with ${basename(other)}:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Shared code in sync with ${basename(other)} (${SHARED.length} files).`);
