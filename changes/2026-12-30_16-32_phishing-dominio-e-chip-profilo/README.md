## Change

Make the address bar harder to spoof: show the main domain emphasized, truncate the subdomain instead of the domain, hide the path, flag insecure http pages, and collapse the profile chip to its emoji until hovered. Also fix two security holes found while doing it.

## Decisions

- Pending page initiated navigations no longer update the tab URL before commit; browser initiated loads still update at once through `openUrl`.
- Password matching uses `allowPrivateDomains: true`, so hosts under shared private suffixes like `github.io` do not share saved passwords.
- `addressDisplay` splits the host through `tldts` with private domains, keeps punycode, and marks `http` as insecure except localhost, loopback, private IPv4 and local IPv6.
- The address is a button with the full URL in `title`; the path stays hidden and editing still opens the New tab panel.
- The main domain never shrinks; the subdomain shrinks first with a left ellipsis (RTL wrapper with LTR inner text), and the insecure label shrinks before the domain. The address bar padding was kept and the profile chip is the circle at rest.
- Profile chip: circle at rest (`--chip-height`), expands on `:hover` and `:focus-visible` by animating only the name width, with no delay and `ease` (fixed width emoji, 200 ms open, 120 ms close, reduced motion disables the transition). The copy button hides while the chip is hovered or focused. `profile-name-width` remains the max width of the open name text.
- Private chip keeps a tinted background from `--private`; the tooltip and screen reader label name the profile.
- The previous window title string with an em dash became `Pola · Private browsing` across all locales.

## Files

- `src/shared/common/url.ts` (modified)
- `src/shared/common/url.test.ts` (modified)
- `src/features/passwords/shared/match.ts` (modified)
- `src/features/passwords/shared/match.test.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/shared/common/i18n/catalog-common.ts` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `e2e/tests/address-bar.spec.ts` (created)
- `e2e/tests/profiles.spec.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

On the client: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1383 passed), `pnpm build`, e2e `address-bar.spec.ts` (3 passed), `profiles.spec.ts -g "profile chip"`, `newtab`/`suggestions`/`smoke` (10 passed), `tabs.spec.ts` + `site-profiles.spec.ts` (24 passed).
