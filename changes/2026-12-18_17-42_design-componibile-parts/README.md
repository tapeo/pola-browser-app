## Change

Aggiunge `parts` al tema JSON `version: 1` per configurare ogni componente della UI (token locali, `style` diretto e `states`) e `layout.sidebar-order` / `layout.hidden-parts` per comporre la sidebar.

## Decisions

- `parts` è indicizzato 1:1 sui `data-part` esistenti più `panel-header` e i controlli condivisi (`button`, `icon-button`, `text-field`, `switch`, `select`, `chip`, `form-group`, `progress-bar`, `keycap`); il registro unico è `part-registry.ts`, da cui derivano schema, docs e validazione.
- Precedenza CSS in coda: `css` del tema, poi regioni, poi `parts`; il CSS di `parts` resta attivo con **Custom theme CSS** spento.
- Stati in `parts.<name>.states`: universali `hover`, `focus`, `pressed`, `disabled` più `active`, `unloaded`, `open`, `checked`, `hovered` solo dove il `data-*` esiste. Selettori: `:hover`, `:focus-within`, `:active`, `:disabled`, `[data-*='true']`.
- `border-width > 0` senza `border-style` emette `border-style: solid`; `blur: 0` emette `backdrop-filter: none`.
- `layout.sidebar-order` accoda i blocchi omessi nell'ordine di default; `layout.hidden-parts` non può nascondere `tab-list` (warning). `titlebar-drag` resta fisso in cima alla sidebar.
- Resta `version: 1`; i file temi esistenti e la sync cloud non cambiano formato. La slice `themes` non cambia versione.
- Editor visuale in Settings › Appearance rimandato a un passo successivo.

## Files

- `src/shared/common/themeLayout.ts` (created)
- `src/shared/common/types.ts` (modified)
- `src/features/themes/main/part-registry.ts` (created)
- `src/features/themes/main/parts-parse.ts` (created)
- `src/features/themes/main/parts-resolve.ts` (created)
- `src/features/themes/main/parse-values.ts` (created)
- `src/features/themes/main/parse-layout.ts` (created)
- `src/features/themes/main/resolve-vars.ts` (created)
- `src/features/themes/main/tokens.ts`, `token-format.ts`, `token-docs.ts`, `parse.ts`, `resolve.ts`, `schema.ts`, `builtins.ts`, `index.ts`, `guide.ts`, `guide-template.md` (modified)
- `src/shared/renderer/ui/components.tsx`, `src/features/side-panel/renderer/PanelHeader.tsx`, `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/features/themes/main/parts.test.ts` (created)
- `src/features/themes/main/hooks.test.ts`, `schema.test.ts`, `guide.test.ts`, `resolve.test.ts` (modified)
- `docs/design.md`, `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (100 file, 664 test).
- `docs/design.md` rigenerato con `POLA_WRITE_THEME_GUIDE=1 pnpm vitest run src/features/themes/main/guide.test.ts`.
