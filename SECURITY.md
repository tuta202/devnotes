# Security policy

## Supported versions

DevNotes is deployed continuously from `main`. Only the latest commit on `main` is supported; fixes are made there.

## Reporting a vulnerability

**Please do not open a public issue or pull request for a security problem.**

Report it privately with GitHub's *private vulnerability reporting*: open the repository's **Security** tab, choose **Report a vulnerability**, and describe

- what you found and where (page, route or database function),
- how to reproduce it, ideally with a minimal example,
- what an attacker could do with it.

Please do not include real secrets or other people's data in the report. If the **Report a vulnerability** button is not available, open an issue that asks
for a private way to get in touch, without any technical detail, and a maintainer will reply.

This is a personal project maintained in spare time. You can expect an acknowledgement within about a week and a fix or an explanation as soon as it can be done.
Please give a reasonable time to fix a problem before you disclose it publicly.

## What is in scope

- Reading or changing notes you should not be able to (for example private or unlisted notes, the review schedule, revision history, quiz data).
- Doing anything as the admin without being the admin (row level security, `is_admin()` checks, server actions, the `/admin` routes).
- Running script from note content (cross-site scripting), or other injection.
- Leaking secrets: the OpenAI key, `CRON_SECRET`, or the Supabase service-role key.
- Abuse of the AI routes that costs money for the owner, or that leaks note text beyond what the owner asked to send.

## What is out of scope

- Findings in third-party services (Supabase, Vercel, OpenAI, Resend); report those to the provider.
- Denial of service by sending a very large volume of traffic.
- Issues that need a victim to have already lost control of their own admin account or device.
- Missing best-practice headers or similar without a demonstrated impact.

## How the project protects itself

The threat model, the layers of protection and the known remaining risks are described (in Vietnamese) in [docs/security.md](docs/security.md).
In short: access rules are enforced in the database with row level security, there is a single admin account and no public sign-up, Markdown is rendered
without raw HTML, and the service-role key (needed only by the People page) is used in one server-only file, after the caller has been proven to be the owner of the site.
