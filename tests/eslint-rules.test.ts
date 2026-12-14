import { RuleTester, type Rule } from "eslint";
import { afterAll, describe, it } from "vitest";
import { localRules } from "../scripts/lib/eslint-rules.mjs";

Object.assign(RuleTester, { afterAll, describe, it, itOnly: it.only });

const tester = new RuleTester({ languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } });
const rule = (name: keyof typeof localRules.rules) => localRules.rules[name] as unknown as Rule.RuleModule;

tester.run("disable-needs-reason", rule("disable-needs-reason"), {
  valid: ["// eslint-disable-next-line no-console -- logs on purpose\nconsole.log(1);", "// a comment about eslint-disable\nlet a;"],
  invalid: [
    { code: "// eslint-disable-next-line no-console\nconsole.log(1);", errors: [{ messageId: "reason" }] },
    { code: "/* eslint-disable no-console */\nconsole.log(1);", errors: [{ messageId: "reason" }] },
    { code: "const a = <div>{/* eslint-disable-next-line no-console */}</div>;", errors: [{ messageId: "reason" }] },
  ],
});

tester.run("no-zero-timeout", rule("no-zero-timeout"), {
  valid: ["setTimeout(f, 500);", "window.setTimeout(f, delay);", "clearTimeout(t);"],
  invalid: [
    { code: "setTimeout(f);", errors: [{ messageId: "zero" }] },
    { code: "window.setTimeout(() => f(), 0);", errors: [{ messageId: "zero" }] },
  ],
});

tester.run("tailwind-literal", rule("tailwind-literal"), {
  valid: [
    "const a = <div className={`p-2 ${extra}`} />;",
    "const a = <div className={cn('p-2', open && 'bg-surface')} />;",
    "const key = `devnotes-${version}`;",
    "const msg = `rows[${i}] is empty`;",
    "const css = sql`select ${x}`;",
  ],
  invalid: [
    { code: "const a = <div className={`text-[${size}px]`} />;", errors: [{ messageId: "literal" }] },
    { code: "const fs = `[font-size:calc(${scale}rem)]`;", errors: [{ messageId: "literal" }] },
    { code: "const a = cn(`bg-${tone}-500`, 'p-2');", errors: [{ messageId: "literal" }] },
    { code: "const a = <div className={`p-2 sm:grid-cols-${n}`} />;", errors: [{ messageId: "literal" }] },
  ],
});

tester.run("form-through-use-submit", rule("form-through-use-submit"), {
  valid: [
    "function F() { const [s, action] = useActionState(f, null); const submit = useSubmit(action); return <form onSubmit={submit} />; }",
    "function F() { return <form action={setDone.bind(null, id)} />; }",
  ],
  invalid: [
    {
      code: "function F() { const [s, formAction] = useActionState(f, null); return <form action={formAction} />; }",
      errors: [{ messageId: "submit" }],
    },
  ],
});

tester.run("form-post-fallback", rule("form-post-fallback"), {
  valid: ['const a = <form method="post" onSubmit={submit} />;', "const a = <form action={save} />;", "const a = <form onSubmit={submit} action={save} />;"],
  invalid: [{ code: "const a = <form onSubmit={submit} className=\"x\" />;", errors: [{ messageId: "post" }] }],
});

tester.run("one-date-format", rule("one-date-format"), {
  valid: [
    'd.toLocaleDateString("en-GB", { day: "numeric" });',
    'n.toLocaleString("en-US");',
    'n.toLocaleString("en-US", { maximumFractionDigits: 1 });',
    'new Intl.DateTimeFormat("en-CA", { timeZone });',
    "Intl.DateTimeFormat().resolvedOptions();",
  ],
  invalid: [
    { code: 'd.toLocaleDateString("en-US");', errors: [{ messageId: "locale" }] },
    { code: "d.toLocaleDateString();", errors: [{ messageId: "locale" }] },
    { code: 'd.toLocaleString("en-US", { dateStyle: "short" });', errors: [{ messageId: "locale" }] },
    { code: 'new Intl.DateTimeFormat("en-US", { month: "short" });', errors: [{ messageId: "locale" }] },
  ],
});

tester.run("popup-on-screen", rule("popup-on-screen"), {
  valid: [
    'const a = <div ref={keepOnScreen} className="absolute right-0 top-full" />;',
    'const a = <div ref={open ? keepOnScreen : undefined} className={cn("absolute top-full", side)} />;',
    'const a = <div className="absolute inset-x-0 top-full" />;',
    'const a = <div className="absolute left-0 right-0 bottom-full" />;',
    'const a = <div className="absolute right-0 top-0 -translate-y-full" />;',
  ],
  invalid: [
    { code: 'const a = <div className="absolute right-0 top-full" />;', errors: [{ messageId: "screen" }] },
    { code: 'const a = <div ref={box} className={cn("absolute", up ? "bottom-full" : "top-full")} />;', errors: [{ messageId: "screen" }] },
  ],
});
