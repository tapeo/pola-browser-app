## Change

Aggiunta una suite benchmark macOS eseguibile con `pnpm bench`, con adapter per Pola, Ardia e Google Chrome, pagine locali deterministiche e report HTML autonomo con tabella comparativa.

## Decisions

- `pnpm bench` esegue il profilo standard; `pnpm bench -- --quick` circa 3 minuti; `pnpm bench:report <results.json|dir>` rigenera l'HTML.
- Output in `bench-results/<timestamp>-<host>/` con `results.json` grezzo e `report.html`; `bench-results/` è ignorato da git.
- Pola usa `POLA_BENCH=1`, che salta solo l'onboarding e lascia finestre visibili in primo piano; Ardia e Chrome usano la stessa finestra 1280×800@2x e pagine locali.
- La tabella del report evidenzia la colonna Pola, mette in grassetto il vincitore solo se gli intervalli bootstrap al 95% non si sovrappongono, e include note su metodo, asimmetrie, ambiente e dati grezzi incorporati.
- Memoria misurata come `phys_footprint` (`top` MEM) sommato all'albero di processi, con RSS salvato come dato secondario; scenari allineati a 1 tab pesante, 10 tab pesanti e dopo chiusura di 9 tab.
- Speedometer e siti remoti restano suite separate: Speedometer non è incluso nel profilo quick, i siti remoti non sono inclusi di default e sono marcati come indicativi.
- La suite richiede macOS con schermo sbloccato; il preflight segnala batteria, Low Power Mode, load average alto, schermo bloccato e altre istanze aperte.

## Files

- `bench/` (created): `run.mjs`, `report.mjs`, `README.md`, adapter, suite, pagine e helper.
- `package.json` (modified): script `bench` e `bench:report`.
- `.gitignore` (modified): `bench-results`.
- `README.md` (modified): sezione Benchmarks.
- `src/features/onboarding/main/status.ts` (modified): `POLA_BENCH=1` salta l'onboarding.
- `src/features/onboarding/main/status.test.ts` (modified): test per `POLA_BENCH`.

## Verification

- `pnpm test`, `pnpm typecheck`, `pnpm lint` verdi.
- Smoke run quick su Mac con Pola ad-hoc, Ardia e Chrome: suite `launch`, `tabs`, `local`, `compute`, `memory` completate, `results.json` e `report.html` generati; verificato anche `pnpm bench:report` e la suite `remote`.
- Speedometer non completato durante la validazione perché lo schermo del Mac si è bloccato a metà run; il preflight ora interrompe tra le suite se lo schermo è bloccato.
