## Change

In Glass, the media player and the download bar are frosted glass cards with a CSS rim that follows their corners. The lens highlight of the address field and the bottom bar no longer runs under the right corner.

## Decisions

- The lens images are drawn for a 44 px bar, so they stay on parts with a fixed height. The media player and the download bar change height and use `blur` with a box-shadow rim.
- The middle slice of the lens SVGs is clipped by its parent `<svg>` instead of sized with `calc()` in a `style` attribute, which had no effect.
- With reduced transparency the cards are opaque.

## Files

- `src/features/themes/main/builtin/glass.ts`
- `src/features/themes/main/guide-template.md`, `docs/{design.md,themes.md}`

## Verification

- Server: the Glass CSS is 57181 characters (limit 65536) and the four inner SVGs parse.
- Client, on `development` at 60f64094: `vitest run` on themes and onboarding (27 files, 204 tests), `eslint` on themes, `check-tokens.mjs`, `pnpm build`, Playwright `themes.spec.ts` + `features.spec.ts` (30 passed).
- Client screenshots before and after, light and dark: media player with all buttons, long title, download bar, and close-ups of the right corner of the address field and bottom bar. The step in the highlight 22 px from the right edge is gone.
- Not checked: the entrance animation of the media player; reduced transparency, whose screenshots do not prove the emulation applied; Windows and Linux.
