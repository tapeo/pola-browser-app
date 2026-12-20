## Change

Extensions are now installed once and turned on in every profile by default; Settings › Extensions has a switch per profile to turn one off. The this-or-all dialog and Add to all profiles are gone.

## Decisions

- One shared installation per extension: the store copies live in `Extensions/store/<id>/<version>` (`extensionsStoreDir()` in `src/features/extensions/main/runtime.ts`), a local extension is the chosen folder. Both are loaded in every profile session unless turned off there.
- Slice `extensions` is v2: `items: [{ id, source: 'store' | 'folder', path, name, disabledIn }]`. No `migrate`, so v1 data is discarded: extensions installed with the previous per-profile model must be added again. Old `Extensions/<profileId>` folders are ignored and left on disk.
- `disabledIn` lists the profiles where an extension is off, so profiles created later get every extension turned on automatically. Deleting a profile strips its id from all `disabledIn`.
- `extensions.setEnabled { extensionId, profileId, enabled }` updates `disabledIn` and loads or unloads the extension in that profile's session; a failed load restores `disabledIn` and reports `Couldn't turn on "<name>" in <profile>: <message>`.
- `extensions.loadUnpacked { directory? }` loads in every profile, rejects an already registered id or path with `"<name>" is already installed.` and returns `{ id, failed }`; the UI reports partial failures. `extensions.remove { extensionId, confirm? }` unloads from every profile, deletes `Extensions/store/<id>` for store extensions, never deletes the user's folder, and removes the record. No `addToAllProfiles`.
- `beforeInstall` handles four cases: new extension shows one `Add extension` dialog and, once loaded, the extension is adopted into the slice and propagated to the other profiles (warning dialog on partial failure); an existing record disabled in that profile asks `Turn on`; an enabled one passes through.
- Nido-owned unloads are recorded in `expectedUnloads` (`<profileId>:<extensionId>`). Any other `extension-unloaded` for a store extension means Remove from the store page and removes it everywhere. Unexpected unloads for local folders are ignored.
- `setupProfile` calls `installChromeWebStore` with `loadExtensions: false` (otherwise disabled extensions would load too) and loads enabled records itself, starting MV3 service workers. `autoUpdate` stays off: per-session updates would delete the shared folder while other sessions use it.
- UI moved to `src/app/renderer/settings/ExtensionsSection.tsx`: one list with no profile selector; each extension is its own group, profile switches when there are 2 or more profiles (behind `Choose profiles` above 4), a single `Use <name>` switch with one profile. Remove asks for a native confirmation.
- Remove keeps extension data (`chrome.storage`) in each profile partition; reinstalling finds the old settings. Closing the profile deletes it.
- Feature split: `registry.ts` (slice, pure helpers, tested by `registry.test.ts`), `runtime.ts` (sessions, setup, tab hooks), `sync.ts` (queue, install/load/enable/remove flows, dialogs), `index.ts` (slice, view, commands).

## Files

- `src/features/extensions/main/index.ts`, `runtime.ts`, `sync.ts`, `registry.ts` (modified/created)
- `src/features/extensions/main/registry.test.ts` (created)
- `src/features/profiles/main/index.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/renderer/settings/ExtensionsSection.tsx` (created)
- `e2e/tests/features.spec.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)

## Verification

- On the client (synced copy): `pnpm typecheck`, `pnpm lint`, `pnpm test` (46 passed), `pnpm build`, `pnpm e2e` (25 passed), including `extensions: load unpacked folder and remove` and `extensions: on in every profile, off per profile, removed everywhere`.
- Not checked live: store install/remove from the real Chrome Web Store page, manual run with two profiles.
