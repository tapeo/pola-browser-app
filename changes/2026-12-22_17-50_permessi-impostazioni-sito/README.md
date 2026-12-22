## Change

Per-device site permissions managed from the tab's Site settings dialog, with a generic site settings overlay and a screen share source picker, so camera, microphone, notifications, location, clipboard and screen sharing can be reviewed and changed per origin and profile.

## Decisions

- `permissions` slice is version 2 with keys `camera`, `microphone`, `notifications`, `geolocation`, `clipboard-read`, `display-capture`; `migratePermissionRules` maps a v1 `media` decision to camera and microphone. Private decisions still live in memory until `profile.session-ended`.
- One origin resolver (`resolvePermissionOrigin`, `urlOrigin`) prefers `securityOrigin`, then `requestingUrl`, then `requestingOrigin`, then the page URL, keeps only http/https origins and rejects opaque origins. Media request keys come from `details.mediaTypes` (fallback both devices); media check keys come from `details.mediaType`. Requests wait on one in-flight prompt per profile/origin/key set and read/write each requested device separately.
- `FeatureContext.siteSettings` is a `SiteSettingsRegistry` created in `app/main/bootstrap.ts`; providers (DRM and permissions) register a section and optional `change` handler. The new `site-settings` feature owns the `sitesettings` overlay and `ViewState.siteSettings`; rows are switch (DRM) or choice `ask | allow | block`. The tab menu uses `siteSettings.open`; `drm.openSiteSettings` stays as an alias. The dialog title uses the tab host (`siteLabel`), while decisions stay keyed by origin.
- Screen sharing uses the same `display-capture` permission key, then `setDisplayMediaRequestHandler` calls `siteSettings.pickSource`; the overlay renders `ScreenSharePicker`, lists `desktopCapturer` sources through `siteSettings.listSources` (data URLs for thumbnails, fetched only by the renderer command), resolves `chooseSource` or `cancelPick`, and the main handler re-fetches the chosen source by id. System loopback audio is requested only on Windows through the permissions platform driver.
- The permissions macOS driver requests each requested device separately and returns true only when all requested devices are granted; Windows/Linux return true immediately. Screen share picker reuses the `sitesettings` renderer entry and `site-settings` theme window to avoid adding a theme window name.
- `docs/architecture.md` and `docs/features.md` describe the new registry, overlay, permissions keys and screen sharing flow.

## Files

- `src/features/permissions/main/index.ts`, `rules.ts`, `rules.test.ts`, `origin.ts`, `origin.test.ts`, `requests.ts`, `requests.test.ts`, `display-capture.ts`, `platform.ts`, `platform.darwin.ts`, `platform.win32.ts`, `platform.linux.ts`, `index.test.ts` (created/modified)
- `src/features/site-settings/main/overlay.ts`, `main/index.ts`, `renderer/index.ts`, `renderer/SiteSettingsModal.tsx`, `renderer/ScreenSharePicker.tsx`, `renderer/site-settings.css` (created)
- `src/features/drm/main/index.ts`, `renderer/index.ts`, `src/features/drm/main/site-settings-overlay.ts`, `renderer/SiteSettingsModal.tsx`, `renderer/site-settings.css` (modified/deleted)
- `src/shared/main/site-settings.ts`, `site-settings.test.ts`, `feature.ts`, `src/app/main/bootstrap.ts`, `src/app/main/features.ts` (created/modified)
- `src/shared/common/types.ts`, `url.ts`, `url.test.ts`, `i18n/catalog-permissions.ts`, `i18n/messages.ts` (modified/created)
- `src/features/spaces/main/tabContextMenu.ts`, `src/app/renderer/sitesettings/SiteSettingsPage.tsx`, `eslint.config.mjs`, `docs/architecture.md`, `docs/features.md` (modified)
- `e2e/tests/permissions.spec.ts` (created)

## Verification

- Client: `npm run typecheck`, `npm run lint`, `npm test` (all files passed), `npx electron-vite build` and Playwright `drm.spec.ts` + `permissions.spec.ts` (4 passed).
- Electron 45.5.0 probes (server, `xvfb` + `/tmp` GTK libs): `getUserMedia` calls the request handler on every request and a stored `allow` answers silently; `getDisplayMedia` sends `display-capture` before the display media handler; `mediaTypes`/`mediaType` and origin fields match the new mapping.
- Not run: real camera/microphone and screen picker on macOS/Meet in a desktop session (needs manual check); picker `desktopCapturer` listing not covered by e2e to avoid OS screen-recording prompts.
