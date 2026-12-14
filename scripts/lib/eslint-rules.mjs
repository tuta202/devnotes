// Lint rules for mistakes that happened before (shared by cloud-cert-prep, devnotes and daybook; check:ui-sync compares the first two).
// Each message says what to do instead, so the fix does not depend on remembering a comment.

const calleeName = (call) => {
  const c = call.callee;
  if (c.type === "Identifier") return c.name;
  if (c.type === "MemberExpression" && !c.computed && c.object.type === "Identifier" && ["window", "globalThis", "self"].includes(c.object.name)) return c.property.name;
  return null;
};

const disableNeedsReason = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      reason: "Say why the rule is off: `eslint-disable-next-line <rule> -- <why>`. If there is no good reason, change the code so the rule passes.",
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const text = comment.value.trim();
          if (/^eslint-disable(-next-line|-line)?(\s|$)/.test(text) && !/\s--\s*\S/.test(text)) context.report({ loc: comment.loc, messageId: "reason" });
        }
      },
    };
  },
};

const noZeroTimeout = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      zero: "setTimeout with no delay guesses when React has finished. Use an effect, a ref callback or flushSync for DOM work, or a state update for logic.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (calleeName(node) !== "setTimeout") return;
        const delay = node.arguments[1];
        if (!delay || (delay.type === "Literal" && delay.value === 0)) context.report({ node, messageId: "zero" });
      },
    };
  },
};

const ARBITRARY = /^(?:[\w-]+:)*(?:-?[a-z][\w-]*-\[|\[[\w-]+:)[^\]\s]*$/;
const UTILITY_STEM = /^(?:[\w-]+:)*-?[a-z][a-z0-9]*(?:-[a-z0-9]+)*-$/;

const inClassContext = (ancestors) =>
  ancestors.some(
    (a) =>
      (a.type === "JSXAttribute" && a.name.name === "className") ||
      (a.type === "CallExpression" && a.callee.type === "Identifier" && ["cn", "clsx", "cva"].includes(a.callee.name)),
  );

const tailwindLiteral = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      literal: "Tailwind only builds classes it finds written out in full, so `{{token}}${…}` gives no CSS. Write each class as a whole string (or use a CSS variable and one fixed class).",
    },
  },
  create(context) {
    return {
      TemplateLiteral(node) {
        if (node.expressions.length === 0 || node.parent.type === "TaggedTemplateExpression") return;
        const classes = inClassContext(context.sourceCode.getAncestors(node));
        for (const quasi of node.quasis.slice(0, -1)) {
          const token = (quasi.value.cooked ?? "").split(/\s/).pop() ?? "";
          if (ARBITRARY.test(token) || (classes && UTILITY_STEM.test(token))) {
            context.report({ node: quasi, messageId: "literal", data: { token } });
          }
        }
      },
    };
  },
};

const formThroughUseSubmit = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      submit: "React 19 empties this form after the action runs, even when it failed, so typed text is lost. Use `onSubmit={useSubmit({{name}})}` instead of `action={{{name}}}`.",
    },
  },
  create(context) {
    const actions = new Set();
    return {
      VariableDeclarator(node) {
        if (node.id.type !== "ArrayPattern" || node.init?.type !== "CallExpression" || calleeName(node.init) !== "useActionState") return;
        const action = node.id.elements[1];
        if (action?.type === "Identifier") actions.add(action.name);
      },
      JSXAttribute(node) {
        if (node.name.name !== "action" || node.parent.name.type !== "JSXIdentifier" || node.parent.name.name !== "form") return;
        const value = node.value?.type === "JSXExpressionContainer" ? node.value.expression : null;
        if (value?.type === "Identifier" && actions.has(value.name)) context.report({ node, messageId: "submit", data: { name: value.name } });
      },
    };
  },
};

const formPostFallback = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      post: "A form sent by onSubmit needs method=\"post\": if it is submitted before the page's script has loaded, the browser sends it itself, and without it every field (a password too) ends up in the address bar.",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier" || node.name.name !== "form") return;
        const has = (name) => node.attributes.some((a) => a.type === "JSXSpreadAttribute" || a.name?.name === name);
        if (has("onSubmit") && !has("action") && !has("method")) context.report({ node, messageId: "post" });
      },
    };
  },
};

// Both apps write a date as "13 Dec 2026". `en-US` gives "Dec 13, 2026", and no locale gives whatever the server or the device uses.
const DATE_PARTS = ["dateStyle", "timeStyle", "weekday", "day", "month", "year", "hour", "minute"];
const oneDateFormat = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      locale: "Format dates with the \"en-GB\" locale (\"13 Dec 2026\"), or with the app's own date helper.",
    },
  },
  create(context) {
    const wrong = (arg) => !arg || (arg.type === "Literal" && arg.value === "en-US");
    const hasDateParts = (arg) => arg?.type === "ObjectExpression" && arg.properties.some((p) => DATE_PARTS.includes(p.key?.name));
    const check = (node) => {
      const c = node.callee;
      if (c.type !== "MemberExpression" || c.computed) return;
      const name = c.property.name;
      const [locale, options] = node.arguments;
      const bad =
        ((name === "toLocaleDateString" || name === "toLocaleTimeString") && wrong(locale)) ||
        (name === "toLocaleString" && wrong(locale) && hasDateParts(options)) ||
        (name === "DateTimeFormat" && locale?.type === "Literal" && locale.value === "en-US");
      if (bad) context.report({ node, messageId: "locale" });
    };
    return { CallExpression: check, NewExpression: check };
  },
};

// A menu that hung off its button ran off a phone's screen (reading preferences, the bulk menus). A panel as wide as
// what it hangs from (inset-x-0, or left-0 with right-0) cannot.
const popupOnScreen = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      screen: "A panel placed with `top-full` or `bottom-full` can run off a narrow screen: give it `ref={keepOnScreen}` (@/lib/keep-on-screen).",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.name !== "className" || !node.value) return;
        const classes = context.sourceCode.getText(node.value);
        if (!/\b(top|bottom)-full\b/.test(classes) || /\binset-x-0\b/.test(classes) || (/\bleft-0\b/.test(classes) && /\bright-0\b/.test(classes))) return;
        const ref = node.parent.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === "ref");
        if (!ref || !context.sourceCode.getText(ref).includes("keepOnScreen")) context.report({ node, messageId: "screen" });
      },
    };
  },
};

export const localRules = {
  rules: {
    "disable-needs-reason": disableNeedsReason,
    "no-zero-timeout": noZeroTimeout,
    "tailwind-literal": tailwindLiteral,
    "form-through-use-submit": formThroughUseSubmit,
    "form-post-fallback": formPostFallback,
    "one-date-format": oneDateFormat,
    "popup-on-screen": popupOnScreen,
  },
};
