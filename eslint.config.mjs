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
  {
    files: ["src/app/**/page.tsx", "src/app/**/layout.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='catch']:not([arguments.0.callee.name='orElse'])",
          message: "A bare `.catch` in a page also swallows Next.js's own signals (cookies, notFound, redirect). Use `.catch(orElse(fallback))` from `@/lib/or-else`.",
        },
      ],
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
