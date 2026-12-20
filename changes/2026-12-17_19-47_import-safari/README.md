## Change

Aggiunta l'importazione da Safari: Settings › Import e la schermata di benvenuto leggono i segnalibri di Safari e li aggiungono come tab pinnate e cartelle in una nuova space.

## Decisions

- Fonte unica: `~/Library/Safari/Bookmarks.plist` in formato binario, letto dal parser interno `bplist.ts` senza nuove dipendenze. Il plist deve iniziare con `bplist00`.
- La barra dei preferiti (`BookmarksBar`), il menu segnalibri (`BookmarksMenu`) e le altre cartelle utente alla radice diventano tab pinnate e cartelle chiuse (`collapsed: true`) in una space `Safari` con emoji 🧭. Se il nome `Safari` è già preso si usano `Safari 2`, `Safari 3` e così via.
- Le cartelle si annidano fino a 5 livelli: i segnalibri più in basso risalgono alla cartella di livello 5 in ordine di lettura. Le cartelle rimaste vuote vengono scartate.
- Duplicati nello stesso contenitore e URL non `http`/`https` vengono saltati (`skipped`). La lettura si ferma a 2.000 segnalibri (`truncated` conta il resto); i segnalibri oltre il tetto non vengono aggiunti.
- Non importati: finestre e tab aperte, Tab Groups e iCloud Tabs (stanno in SQLite in `SafariTabs.db` e `CloudTabs.db`, fuori scope senza una dipendenza SQLite o una verifica di `node:sqlite` in Electron), Reading List (`com.apple.*`), proxy (`History`), cronologia e password.
- Full Disk Access: `loadSafariBookmarks` distingue `missing` (`ENOENT`/`ENOTDIR`), `denied` (`EPERM`/`EACCES`) e `failed` (altro, inclusi file oltre 64 MB o plist non valido). Lo stato `denied` mostra il messaggio e i pulsanti `Open System Settings` (`x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles`) e `Check again`. Su piattaforme non macOS la scansione risponde `missing` senza leggere il disco.
- In sviluppo il TCC si applica al terminale che lancia Electron: il permesso Full Disk Access va dato al terminale, non a Nido.
- `safari-import` dipende da `spaces`, `profiles`, `shell`; `onboarding` importa anche `safari-import`. `ZenImportGroup` e `SafariImportGroup` sono composti in `app/renderer/settings/ImportSection.tsx`, mentre l'onboarding mostra i due blocchi con Zen per primo. I testi condivisi main/renderer stanno in `safari-import/shared/messages.ts`.
- I test usano fixture generate con Python `plistlib` e salvate in base64, mai dati Safari reali.

## Files

- `src/features/safari-import/shared/types.ts` (created)
- `src/features/safari-import/shared/messages.ts` (created)
- `src/features/safari-import/main/bplist.ts` (created)
- `src/features/safari-import/main/bplist.test.ts` (created)
- `src/features/safari-import/main/safari-bookmarks.ts` (created)
- `src/features/safari-import/main/safari-bookmarks.test.ts` (created)
- `src/features/safari-import/main/safari-plan.ts` (created)
- `src/features/safari-import/main/safari-plan.test.ts` (created)
- `src/features/safari-import/main/index.ts` (created)
- `src/features/safari-import/renderer/useSafariImport.ts` (created)
- `src/features/safari-import/renderer/useSafariImport.test.ts` (created)
- `src/features/safari-import/renderer/SafariImportGroup.tsx` (created)
- `src/features/safari-import/renderer/index.ts` (created)
- `src/features/zen-import/renderer/ZenImportGroup.tsx` (created)
- `src/features/zen-import/renderer/ZenImportSection.tsx` (deleted)
- `src/features/zen-import/renderer/index.ts` (modified)
- `src/app/renderer/settings/ImportSection.tsx` (created)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/main/features.ts` (modified)
- `src/features/onboarding/renderer/ImportStep.tsx` (modified)
- `src/features/onboarding/shared/steps.ts` (modified)
- `src/features/onboarding/shared/steps.test.ts` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `changes/2026-12-17_19-47_import-safari/README.md` (created)

## Verification

- Sul server: `pnpm typecheck`, `pnpm test` (66 file, 407 test), `pnpm lint`, `pnpm build`.
- Sul Mac: `pnpm e2e -- onboarding`; controllo manuale senza Full Disk Access (messaggio e pulsante `Open System Settings`), poi con il permesso (conteggi, dialogo, nuova space `Safari`).
- Fixture rigenerate con:

```bash
python3 -I - <<'EOF'
import base64, datetime, plistlib

def b64(obj):
    print(base64.b64encode(plistlib.dumps(obj, fmt=plistlib.FMT_BINARY)).decode())

shared = [1, 2]
b64({'name': 'Nido', 'nested': {'list': [1, True, False, None], 'text': 'Café ☕ 日本'}, 'ints': {'b1': 7, 'b2': 300, 'b4': 70000, 'b8': 5000000000, 'neg': -5}, 'real': 3.5, 'date': datetime.datetime(2026, 1, 2, 3, 4, 5), 'data': b'\x00\x01\x02', 'many': list(range(20)), 'shared_a': shared, 'shared_b': shared})

def leaf(title, url, uri=True):
    if uri:
        node = {'URIDictionary': {'title': title}}
    else:
        node = {'Title': title}
    node['URLString'] = url
    node['WebBookmarkType'] = 'WebBookmarkTypeLeaf'
    return node

def folder(title, children):
    return {'Title': title, 'WebBookmarkType': 'WebBookmarkTypeList', 'Children': children}

b64({'Children': [folder('BookmarksBar', [leaf('Example', 'https://example.com/'), folder('News', [leaf('News Site', 'https://news.example/')])]), folder('BookmarksMenu', [leaf('No URI Title', 'https://no-uri.example/', False), leaf('Bookmarklet', 'javascript:alert(1)')]), folder('Work', [leaf('Docs', 'https://docs.example/')]), folder('com.apple.ReadingList', [leaf('Read Later', 'https://read.example/')]), {'Title': 'History', 'WebBookmarkType': 'WebBookmarkTypeProxy'}, leaf('Root Leaf', 'https://root.example/')], 'Title': 'Bookmarks', 'WebBookmarkFileVersion': 1})
EOF
```
