## Change

"Always open this site in profile X": a site can be assigned to a profile, so it opens there however it is reached.

## Decisions

- The site is the exact host without `www.`, with the port. No subdomain rules or wildcards.
- Rules live in the `siteProfiles` slice and are not synced: adding a synced slice would reject existing Drive copies.
- A loaded page cannot change session: page navigations are cancelled and reopened (`tab.profile-route`). Details in `docs/architecture.md`.
- `createTab` applies the rule unless `keepProfile` is set. Any new caller that already fixed the session (adopted popup, extension page of a profile) must set it.
- `did-start-navigation` fires before `will-navigate`, so a cancelled navigation restores URL, title and favicon.
- A tab already showing an assigned site in another profile is exempt for that host, and hands its exemptions to whatever it opens with `window.open`.
- The same address asked again by the same page within 10 seconds opens no second tab: it brings the first one forward when the source is in front. Without this a retrying page opens tabs without limit.
- Do not use `session.webRequest`: it turns off extension network blocking.
- Accepted limits: a login on another assigned site can break, a POST to an assigned site loses its data, `window.open` to an assigned site loses the opener.

## Files

- `src/features/profiles/main/site-profiles.ts` (created), `index.ts` (modified)
- `src/features/tabs/main/site-routing.ts` (created), `manager.ts`, `index.ts` (modified)
- `src/features/spaces/main/index.ts`, `tabContextMenu.ts` (modified)
- `src/features/navigation/main/index.ts`, `renderer/NewTabPanel.tsx` (modified)
- `src/features/link-preview/main/index.ts`, `web-push/main/index.ts`, `extensions/main/index.ts` (modified)
- `src/app/renderer/settings/SiteProfilesGroup.tsx` (created), `Settings.tsx` (modified)
- `src/shared/common/url.ts`, `types.ts`, `i18n/catalog-*.ts` (modified)
- `e2e/tests/site-profiles.spec.ts` (created), `link-preview.spec.ts`, `e2e/harness/app.ts`, `server.ts` (modified)
- `docs/architecture.md`, `features.md` (modified)

## Verification

- Client: `typecheck`, `lint`, `vitest` (187 files, 1218 tests), `e2e` with a dummy `POLA_GOOGLE_CLIENT_ID`: 125 of 126 passed.
- `tabs › pinned tab: hovering an inactive row unloads it without activating` is flaky on `8544f94` too (1 and 7 failures in two runs of 20), at the same lines.
- Not run: a manual try with Gmail and uBlock Origin Lite, packaged builds.
