import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { localRules } from "./scripts/lib/eslint-rules.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: { local: localRules },
    rules: {
      "local/disable-needs-reason": "error",
      "local/no-zero-timeout": "error",
      "local/tailwind-literal": "error",
      "local/form-post-fallback": "error",
      "local/popup-on-screen": "error",
      "local/one-date-format": "error",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
