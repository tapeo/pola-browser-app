## Change

Profile emoji can now be any single system emoji: the 16 remain as quick suggestions and the popover has a custom field plus the native macOS emoji panel.

## Decisions

- `app.showEmojiPanel()` (via new command `profiles.showEmojiPanel`) opens the native picker with the visible "Custom emoji" input focused; `shown: false` shows the fallback hint. The panel is not driven by Playwright, only the command is mocked there.
- `toSingleEmoji` / `isProfileEmoji` live in `src/shared/common/emoji.ts`: one grapheme via `Intl.Segmenter`, RGI validation with `\p{RGI_Emoji}` v-flag built through `new RegExp` (tsconfig target is ES2022) and `\uFE0F` qualification for text-presentation symbols.
- `PROFILE_EMOJI_VALUES` was removed; `profileEmojiSchema` in profiles main validates non-empty <= 32 chars with `isProfileEmoji` for the slice, `profiles.create` and `profiles.setEmoji`. No slice version bump; existing v2 profiles and migration stay valid.
- `EmojiPicker` takes `allowCustom` and `onShowAll`; popover keeps the 16-grid under "Suggested", traps Tab between grid, input and "Show all emoji", shows inline errors with `aria-live`, and restores focus to the trigger on selection or Escape.
- Native panel click does not close the popover through outside mousedown; no window blur close was added.

## Files

- `src/shared/common/emoji.ts`, `src/shared/common/emoji.test.ts` (created)
- `src/shared/common/constants.ts`, `src/shared/common/profiles.test.ts` (modified)
- `src/features/profiles/main/index.ts` (modified)
- `src/shared/renderer/ui/components.tsx`, `src/shared/renderer/ui/ui.css` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `e2e/tests/profiles.spec.ts` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (27), `pnpm build`, `pnpm e2e` (17) on the Mac client. Native emoji panel opening/selection not exercised manually.
