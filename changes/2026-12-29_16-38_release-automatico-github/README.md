## Change

Un solo comando `pnpm release <versione>` prepara la release e GitHub costruisce, firma e pubblica Windows, Linux e macOS; il changelog del sito legge le note dalla release senza più riscriverle a mano.

## Decisions

- **Tutte le build e la firma stanno su GitHub.** Le chiavi Apple, la chiave degli aggiornamenti e le credenziali EVS sono secrets dell'ambiente `release`; `pnpm release-setup` sul Mac crea la richiesta del certificato, carica i secrets e toglie l'approvazione manuale. Non serve più il Mac acceso.
- **Un solo comando lanciato dal server:** `pnpm release <versione> [--draft]` aggiorna versione e numero di build, committa `chore(release): <versione>`, pusha il branch corrente e `main`, avvia `release.yml` e verifica GitHub, feed e changelog. Le vecchie opzioni `--local`, `--build-only`, `--prerelease`, `--reuse-build`, `--skip-checks` e i comandi `verify`/`build`/`publish` per l'utente sono spariti; `verify`, `build <piattaforma>` e `publish` restano solo come passi interni del workflow.
- **Niente build su macOS di GitHub Apple Silicon:** si usa `macos-26-intel` e `release-build.mjs` scarica Electron arm64. Se il job non parte, rilanciare lo stesso comando riusa i job riusciti con `rerun-failed-jobs`.
- **`--draft` si ferma alla bozza;** lo stesso comando senza `--draft` pubblica la bozza esistente senza ricostruire.
- **Il changelog del sito** legge `changelog.json` allegato alla release (entries > 1.10.0); le versioni fino a 1.10.0 restano in `app/lib/releases.ts`. `release.yml` pubblica `changelog.json` prima di `latest.json`.
- **`ci.yml` non ha più il job macOS**; i controlli macOS girano in `release.yml` sul runner Intel.
- Il workflow `release.yml` deve rimanere sullo SHA dei runner Intel (`macos-26-intel`) e il job `publish` ha `contents: write`; `concurrency` non annulla mai un rilascio in corso.
- Le note di rilascio hanno un riassunto in apertura, sezioni `## Titolo` e `## Known limits`; l'app mostra solo le voci fuori da `Known limits`.

## Files

- `.github/workflows/release.yml`, `.github/workflows/ci.yml` (modified)
- `scripts/release.mjs`, `scripts/release-config.mjs`, `scripts/release-github.mjs`, `scripts/release-build.mjs`, `scripts/release-manifest.mjs`, `scripts/release-publish.mjs`, `scripts/release-changelog.mjs`, `scripts/release-secrets.mjs`, `scripts/release-setup.mjs` (created/modified)
- declarations `.d.mts` e test degli script (modified/created; `release-ci.*` deleted)
- `docs/building.md` (modified)
- `package.json`, `pnpm-lock.yaml` (modified: `release-setup`, `libsodium-wrappers`)
- `pola-web/app/lib/changelog.ts`, `app/lib/releases.ts`, `app/lib/releases.test.mjs`, `app/changelog/page.tsx` (created/modified)

## Verification

- Vitest sugli script di release e test del sito passano sul Mac; typecheck e lint passano.
- Non ancora fatto: prova del runner `macos-26-intel`, caricamento dei secrets con `release-setup`, prima release `--draft`.
