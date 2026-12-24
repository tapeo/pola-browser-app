## Change

Pola riconosce più tipi di login (shadow DOM, pulsanti non submit, invio al rilascio del mouse, login lenti e a due passi) e il prompt di salvataggio resta con la scheda invece di chiudersi a ogni navigazione.

## Decisions

- Il prompt appartiene alla scheda. Lo chiudono le risposte dell'utente, la chiusura della scheda, un nuovo login o un altro sito dopo 10 s (`shared/prompt-lifetime.ts`). Non rimettere `removePrompt` sulle navigazioni.
- Le credenziali si leggono in fase di cattura, senza `setTimeout`: il sito può disattivare i campi subito dopo.
- Tentativo forte (submit, pulsante submit, Invio) e debole (`pointerup` o clic su altro pulsante, solo evento reale nel frame principale). X invia al rilascio e non emette `click`: `pointerup` non va limitato ai pulsanti.
- Esito in `shared/login-outcome.ts`, ricontrollato ogni secondo fino a 15 s. Il debole, se il form sparisce sul posto, richiede una richiesta `fetch`/XHR dopo il gesto.
- Il submit dentro uno shadow root non arriva a `window`: lì contano clic e Invio. Gli shadow root chiusi restano invisibili.
- Limiti: popup che si chiudono appena entrati, login falliti dentro iframe, cambio pagina entro 15 s dopo un errore.

## Files

- `src/features/passwords/preload/{dom.ts,attempts.ts}` (created), `{fields,index,frame}.ts` (modified)
- `src/features/passwords/shared/{login-outcome,prompt-lifetime,password-choice}{,.test}.ts` (created), `{channels,types}.ts` (modified)
- `src/features/passwords/main/{login,lifecycle,runtime,index,overlay,overlay-sync,settings-ops,commands}.ts` (modified)
- `src/app/renderer/passwords/PasswordsOverlay.tsx`, `src/shared/common/types.ts` (modified)
- `e2e/harness/{login-pages,passwords}.ts`, `e2e/tests/{passwords-detection,passwords-flow}.spec.ts` (created), `e2e/harness/server.ts` (modified)
- `docs/{features,architecture}.md` (modified)
- Dopo il nuovo flusso: 1284 test unitari, spec password 299/300 con `--repeat-each=10`, suite e2e 168 passati e gli stessi 3 falliti.
- Nel test dei campi in shadow root il tentativo veniva scartato circa 1 volta su 150. Causa: il codice che Playwright esegue nel processo principale tramite l'inspector può interrompere `new URL()` a metà e lasciargli le posizioni di un altro URL. L'harness ora lo esegue in un task a parte (`deferEvaluate` in `e2e/harness/app.ts`). Il codice di Pola non cambia: nell'uso normale non c'è un inspector collegato.
