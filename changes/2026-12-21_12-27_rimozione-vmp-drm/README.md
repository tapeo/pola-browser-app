## Change

Rimossi il caricamento del componente Widevine e gli hook di firma castLabs VMP, non più usati ora che Pola mostra la pagina di avviso DRM invece di riprodurre contenuti protetti.

## Decisions

- `src/app/main/bootstrap.ts` non importa più `components` e non chiama `components.whenReady()`.
- Eliminati `scripts/vmp-sign.mjs`, `scripts/vmp-sign-win.mjs`, le rispettive dichiarazioni e i test VMP; `electron-builder.yml` non ha più `afterSign`.
- Le funzioni ancora utili dell'hook `afterPack` (Electron fuses e pulizia del provisioning profile dev su macOS) restano in `scripts/after-pack.mjs`, con test dedicati.
- La dipendenza `electron` resta il build castLabs `v45.5.0+wvcus` per non cambiare lockfile e runtime in questa modifica; il componente Widevine non viene più inizializzato.
- Documentazione aggiornata: `README.md`, `docs/building.md`, `docs/architecture.md` non citano più hook VMP o firma Widevine come parte del progetto.

## Files

- `src/app/main/bootstrap.ts` (modified)
- `scripts/after-pack.mjs` (created)
- `scripts/after-pack.d.mts` (created)
- `scripts/after-pack.test.ts` (created)
- `scripts/vmp-sign.mjs` (deleted)
- `scripts/vmp-sign.d.mts` (deleted)
- `scripts/vmp-sign-win.mjs` (deleted)
- `scripts/vmp-sign-win.d.mts` (deleted)
- `scripts/vmp-sign.test.ts` (deleted)
- `electron-builder.yml` (modified)
- `README.md` (modified)
- `docs/building.md` (modified)
- `docs/architecture.md` (modified)
- `changes/2026-12-21_12-27_rimozione-vmp-drm/README.md` (created)

## Verification

Sul client, in una copia temporanea del worktree fuori dal checkout principale: typecheck node+web, ESLint con check-licenses e check-tokens, `vitest run`, build di produzione e e2e `drm.spec.ts` passati.
