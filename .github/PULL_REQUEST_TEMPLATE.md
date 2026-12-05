## What and why

<!-- What does this change do, and why is it needed? Link an issue if there is one. -->

## Checklist

- [ ] `npm run lint`, `npx tsc --noEmit` and `npm test` pass
- [ ] `npm run build` passes (when routes or config changed)
- [ ] `npm run check:ui-sync` passes (when the shared UI kit changed; the same change is made in `cloud-cert-prep`)
- [ ] Database changes are in a new, additive migration with RLS and `revoke execute … from public, anon` (see `docs/development.md`)
- [ ] Documentation under `docs/` and `CHANGELOG.md` are updated for any behaviour change
- [ ] No secrets, keys or private note text in the diff
