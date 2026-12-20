## Change

Profiles now have an emoji chosen from a fixed set of 16 on creation and from settings.

## Decisions

- `Profile.emoji` is required; the profiles slice migrates v1 to v2 assigning distinct emojis in order. `color` stays and is used only on tab and download rows.
- `PROFILE_EMOJIS` (emoji + English name) and `PROFILE_EMOJI_VALUES` live in `src/shared/common/constants.ts`; `nextEmoji`, `profileLabel` and `migrateProfilesSlice` in `src/shared/common/profiles.ts`.
- `profiles.create` accepts optional `emoji` (validated with `z.enum`); new command `profiles.setEmoji` validates the same way. Duplicate emojis are allowed.
- `EmojiPicker` in `src/shared/renderer/ui/components.tsx` is generic: trigger button, fixed popover with 8-column radiogroup, roving focus, arrow/Home/End/Escape navigation, outside click close.
- Profile labels: emoji replaces the colored dot in settings and the address chip; native profile menu and profile selects use `${emoji} ${name}`; tab and download dots keep the color and show `${emoji} ${name}` as title.
- UI strings are English, matching the default-language change.

## Files

- `src/shared/common/constants.ts`, `src/shared/common/profiles.ts`, `src/shared/common/profiles.test.ts`, `src/shared/common/types.ts` (modified/created)
- `src/features/profiles/main/index.ts`, `src/features/navigation/main/index.ts` (modified)
- `src/features/navigation/renderer/UrlBar.tsx`, `src/features/spaces/renderer/SpaceTree.tsx`, `src/features/downloads/renderer/DownloadsView.tsx` (modified)
- `src/shared/renderer/ui/components.tsx`, `src/shared/renderer/ui/ui.css` (modified)
- `src/app/renderer/settings/Settings.tsx`, `src/app/renderer/settings/settings.css`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/profiles.spec.ts`, `docs/architecture.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (24), `pnpm build`, `pnpm e2e` (17) on the Mac client.
