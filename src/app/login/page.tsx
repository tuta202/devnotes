import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/sign-in-form";
import { ThemeMenu } from "@/components/theme-menu";
import { LogoMark } from "@/components/logo-mark";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <main id="main-content" className="relative flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="absolute right-3 top-3">
        <ThemeMenu />
      </div>
      <div className="w-full max-w-sm space-y-8 rounded-2xl border border-border bg-surface p-8">
        <div className="space-y-5">
          <Link href="/" className="flex items-center gap-3 font-serif text-section font-bold text-fg">
            <span className="flex size-10 items-center justify-center rounded-lg bg-brand text-on-brand" aria-hidden>
              <LogoMark className="size-5" />
            </span>
            {SITE_NAME}
          </Link>
          <div className="space-y-1.5">
            <h1 className="text-balance text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="text-meta text-fg-muted">Sign in to your notes. Accounts are created by the owner; there is no sign-up.</p>
          </div>
        </div>
        <SignInForm />
      </div>
    </main>
  );
}
