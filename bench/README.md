# Benchmark suite

Reproducible macOS benchmark suite comparing Pola, Ardia and Google Chrome, with a self-contained HTML report.

## Requirements

- macOS on Apple Silicon, unlocked screen, connected to power and not in Low Power Mode.
- Node.js 22 or newer and pnpm.
- Pola, Ardia and Google Chrome installed in `/Applications`, or custom paths through `POLA_APP`, `ARDIA_APP` and `CHROME_APP`.
- Network access only for the Speedometer 3.1 suite. All other pages are served locally by the suite.

## Run

```bash
pnpm bench                         # standard run, 15-20 minutes
pnpm bench -- --quick              # quick smoke run, about 3 minutes
pnpm bench -- --browsers pola,ardia
pnpm bench -- --suites launch,tabs,local,compute,memory
pnpm bench -- --strict             # turn preflight warnings into errors
```

Output goes to `bench-results/<timestamp>-<host>/`:

- `results.json`: raw samples, environment metadata, preflight warnings and suite data.
- `report.html`: standalone report with the benchmark table, method notes and embedded raw JSON.

Regenerate the report from an existing result:

```bash
pnpm bench:report bench-results/<run>/results.json
pnpm bench:report bench-results/<run>/ --out /tmp/report.html
```

## Suites

- `launch`: cold and warm profile startup, first page DCL and paint from page beacons.
- `tabs`: new tab DCL and paint, tab switch to first frame, unloaded tab to first paint (Pola only): the tab is unloaded with `tabs.unload` and then activated, with a 120 ms server delay on its page.
- `local`: deterministic local pages L1 to L4, cold cache and cached variants.
- `remote`: example remote sites, indicative only, not included by default.
- `compute`: local JS compute, DOM layout and canvas/compositor frames.
- `memory`: `phys_footprint` summed over the browser process tree for 1, 10 and after closing 9 heavy tabs.
- `speedometer`: Speedometer 3.1, remote, mostly reflects the bundled Chromium version.

## Fairness rules

- Every browser runs visible in the foreground, one at a time, with the same 1280x800 viewport at 2x.
- Browsers are tested in interleaved ABAB order and warmups are discarded.
- Each metric stores raw samples; the report computes median, IQR and 95% bootstrap confidence interval.
- The best median in each row is always bold. The 95% bootstrap interval is shown on hover; overlapping intervals are reported as a statistical tie.
- Pola runs with `POLA_BENCH=1`, which only skips the first-run onboarding. It does not enable E2E windows or hidden-window flags.
- Ardia runs as installed with its bundled uBlock Origin MV2; Chrome has no extensions.
- Memory uses `phys_footprint` from macOS `top` (`MEM`) summed over the process tree, with RSS stored as a secondary raw value.
- Known asymmetry: page signals are end-to-end, but the automation path for tabs differs: Pola uses its sidebar command API, Ardia and Chrome use CDP targets. Command latency itself is not published in the main table.

## Layout

- `run.mjs`: CLI orchestrator, preflight and results writing.
- `report.mjs`: standalone HTML report generator.
- `browsers/*.mjs`: one adapter per browser.
- `suites/*.mjs`: benchmark suites.
- `pages/*.mjs`: deterministic local pages and HTTP server.
- `lib/*.mjs`: CDP, stats, process tree and preflight helpers.

## Adding a browser

Create `bench/browsers/<name>.mjs` exporting `id`, `name`, `locate()`, `binary()`, `version()`, `spawn()`, `openTab()`, `activateTab()` and `closeTab()`, plus `unloadTab()` when the browser can unload a tab. Register it in `BROWSER_REGISTRY` in `bench/run.mjs` and add it to the default browser list if it belongs there.
