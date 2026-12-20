## Change

Extensions can now be added to all profiles from the Chrome Web Store, from an unpacked folder, and later from Settings › Extensions.

## Decisions

- "All profiles" is an action on the profiles that exist at that moment, not shared state. Profiles created later start empty; Add to all profiles copies the extension into them.
- Each profile gets its own copy: own data, permissions, removal and folder. Store copies live under `Extensions/<profileId>/<extensionId>`.
- The `extensions` slice stays v1 (`unpacked[profileId]`). No global extension state and no migration.
- With two or more profiles, store installation and `extensions.loadUnpacked` ask whether to add to this profile or all of them with a native dialog. With one profile there is no dialog. `scope: 'profile' | 'all'` skips the dialog from commands and tests.
- `extensions.addToAllProfiles` adds a missing extension from a source profile to the others; `extensions.remove` accepts `scope: 'all'` to remove it everywhere.
- `setupPromises` tracks profile setup; adding to a profile created at runtime waits for its session setup before loading.
- `extension-loaded` and `extension-unloaded` on each profile session trigger `ui.notify()`, so the list updates after installs and removals from the store page too.
- UI strings are English, sentence case, no em dashes.

## Files

- `src/features/extensions/main/index.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)

## Verification

- On the client (synced copy): `pnpm typecheck`, `pnpm lint`, `pnpm test` (37 passed), `pnpm build`.
- `pnpm e2e` (24 passed), including the new test `extensions: load unpacked in all profiles and remove from all`.
