# Change

Corretto il tema System che mostrava artefatti (riga della tab attiva nera, bordi e fasce fantasma su URL bar e controlli): il materiale nativo delle finestre viene di nuovo fissato a `vibrancy: 'sidebar'` con sfondo trasparente alla creazione e non viene più cambiato a runtime quando si passa a System.

# Decisions

- Causa: `applyWindowMaterial` chiamava `setVibrancy('sidebar')` e `setBackgroundColor('#00000000')` passando da un tema opaco (`vibrancy: false`, default Haze/Terminal Paper) a System (`vibrancy: true`). Il compositor macOS/Electron lasciava layer trasparenti obsoleti e macchie nere sui riempimenti alpha (tab attiva `fill-1`, url bar, essentials). È lo stesso tipo di problema già descritto in `changes/2026-12-17_15-26_tema-sistema-freeze-doppioni`.
- `src/features/shell/main/index.ts`: rimossi `applyWindowMaterial`, `setWindowMaterialProvider`, `getWindowMaterial`, `windowMaterialOptions`; main, settings e downloads nascono sempre con `vibrancy: 'sidebar'` e `backgroundColor: '#00000000'`. I temi opachi restano opachi perché dipingono `chrome-bg` in CSS.
- `src/app/main/bootstrap.ts` e `src/features/themes/main/index.ts`: rimossi il provider del materiale e il relativo handler; `resolveTheme` continua a calcolare `material` per validazione e test, ma la finestra non lo applica a runtime.
- Documentazione aggiornata in `guide-template.md`, `docs/design.md` e `docs/themes.md` per chiarire che `material` resta nel formato ma il materiale nativo è fisso.

# Files

- `src/features/shell/main/index.ts` (modified)
- `src/app/main/bootstrap.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md` (modified)
- `changes/2026-12-20_13-45_fix-artefatti-tema-sistema/README.md` (created)

# Verification

- Sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (105 file, 697 test) verdi.
- Da verificare a occhio: passare da Haze a System e tornare indietro senza righe nere o fasce residue.
