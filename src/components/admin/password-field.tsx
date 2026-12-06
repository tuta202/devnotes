"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck, IconEye, IconEyeOff } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { MIN_PASSWORD } from "@/lib/auth-validation";

// No look-alike characters (0/O, 1/l/I) so a password read out loud or typed from a message is not misread.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generatePassword(length = 14) {
  const out: string[] = [];
  const limit = 256 - (256 % ALPHABET.length); // reject the biased tail so every character is equally likely
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < limit && out.length < length) out.push(ALPHABET[b % ALPHABET.length]);
    }
  }
  return out.join("");
}

/** A password input the admin can type into or fill with a generated one, show/hide and copy. Submits as `name`. */
export function PasswordField({ name = "password", label = "Password", hint, marked = false }: { name?: string; label?: string; hint?: string; /** show the required mark (for a form that also has optional fields or several required ones) */ marked?: boolean }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setShow(true); // clipboard blocked: at least show it so it can be selected
    }
  }

  return (
    <Field label={label} required={marked} hint={hint ?? `At least ${MIN_PASSWORD} characters.`}>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            name={name}
            type={show ? "text" : "password"}
            required
            minLength={MIN_PASSWORD}
            maxLength={72}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-11 font-mono"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            {show ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
          </button>
        </div>
        <Button type="button" variant="secondary" onClick={() => { setPassword(generatePassword()); setShow(true); setCopied(false); }}>
          Generate
        </Button>
        <Button type="button" variant="secondary" onClick={copy} disabled={!password} aria-label="Copy password">
          {copied ? <><IconCheck className="size-4" /> Copied</> : "Copy"}
        </Button>
      </div>
    </Field>
  );
}
