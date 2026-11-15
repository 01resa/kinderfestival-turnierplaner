---
name: run-kinderfestival-turnierplaner
description: Run, start, build, test and drive the Kinderfestival-Turnierplaner PWA (Vite + React). Use when asked to start the app, run the tests, take screenshots of the UI (schedule table, light/dark, mobile, print view) or check a UI change in a real browser.
---

Vite/React-PWA. Ein Agent startet den Vite-Dev-Server und fährt die App mit
`.claude/skills/run-kinderfestival-turnierplaner/driver.mjs` (Playwright,
Headless-Chromium). `chromium-cli` gibt es in diesem Container nicht.
Alle Pfade sind relativ zum Repo-Root.

## Voraussetzungen

Node ≥ 22. Es wird kein Root gebraucht: Das Setup holt Playwright, die fehlenden
Systembibliotheken (als entpackte `.deb`) und Schriften nach
`~/.cache/run-kinderfestival` (über `RUN_HOME` änderbar). Einmalig, beim
ersten Mal 1–3 Min. Download:

```bash
.claude/skills/run-kinderfestival-turnierplaner/setup.sh
```

Gibt am Ende `OK – vor dem Treiber: source …/env.sh` aus.

## Setup

```bash
npm ci
```

## Run (Agent-Pfad)

```bash
npm run dev -- --port 5173 --strictPort > /tmp/kft-dev.log 2>&1 &
timeout 30 bash -c "until curl -sf http://localhost:5173 >/dev/null; do sleep 1; done" && echo UP
source ~/.cache/run-kinderfestival/env.sh
node .claude/skills/run-kinderfestival-turnierplaner/driver.mjs shots --clubs 4,4,1 --rounds 6 --out /tmp/kft-shots
```

Ausgabe (Exit-Code 1 bei Konsolenfehlern):

```
table: 37 rows, 6 rounds, 6 bye footers
screenshot /tmp/kft-shots/desktop-light.png
screenshot /tmp/kft-shots/desktop-dark.png
mobile horizontal overflow: 0px
screenshot /tmp/kft-shots/mobile.png
screenshot /tmp/kft-shots/print.png
console errors: none
```

| Befehl | Was er macht |
|---|---|
| `shots [--clubs 4,4,1] [--rounds N] [--url URL] [--out DIR]` | Legt Vereine über die Oberfläche an (Teamzahlen je Verein, max. 4 Vereine / 5 Teams), setzt optional die Spielrunden (max. 6), berechnet den Plan. Speichert die Spielliste als Desktop hell/dunkel, Handy (390 px) und Druck-Media (ganze Seite). Prüft Konsolenfehler, horizontales Scrollen am Handy und die Tabellenstruktur. |
| `page [--url URL] [--out DIR]` | Ganzseitiger Screenshot des Startzustands (frischer Browser, leere IndexedDB). |

Jeder Aufruf startet mit frischem Browser-Kontext, also leerem Turnier.
Screenshots **ansehen** (Read-Tool), nicht nur erzeugen.
Andere Abläufe: in `driver.mjs` die Funktion `buildTournament` erweitern.
Die Selektoren sind die deutschen Beschriftungen/ARIA-Namen der Oberfläche
(z. B. `getByLabel('Name des Vereins')`).

Stoppen:

```bash
lsof -ti:5173 -sTCP:LISTEN | xargs -r kill
```

## Direkter Aufruf (Algorithmus ohne UI)

Die meisten Änderungen betreffen `src/domain/scheduler`. Die Funktion ohne
Browser aufrufen (`vite-node` löst die TS-Imports auf):

```bash
cat > /tmp/kft-try.ts <<'EOF'
import { generateSchedule } from '/work/kinderfestival-turnierplaner/src/domain/scheduler';
const teams = [4, 4, 1].flatMap((n, c) => Array.from({ length: n }, (_, i) => ({ id: `c${c}t${i}`, clubId: `c${c}` })));
const r = generateSchedule({ teams, fieldIds: ['f0', 'f1', 'f2'], config: { rounds: 5, gameDurationMin: 10, breakMin: 3, start: '2026-11-21T10:30', seed: 1 } });
console.log(r.summary);
EOF
npx vite-node /tmp/kft-try.ts
```

(Den absoluten Import-Pfad an das eigene Checkout anpassen.)

## Run (menschlicher Pfad)

`npm run dev` → http://localhost:5173 im Browser öffnen, Ctrl-C beendet.
Produktions-Build: `npm run build && npx vite preview --port 4173`.

## Test

```bash
npm test
```

309 Tests, ca. 20 s; `configurations.test.ts` (alle Kombinationen aus
1–4 Vereinen × 1–5 Teams × 1–6 Runden) braucht davon den Großteil.

## Gotchas

- **Ohne Schriften hängt Chromium komplett.** Der Container hat kein
  `/etc/fonts` und keine Schriftdateien. Einfache Seiten laden dann zwar,
  `innerText` ist aber leer. Sobald React die App rendert, blockiert der
  Renderer-Thread dauerhaft: `locator('body')` und `page.screenshot()` laufen
  in einen Timeout, selbst `Debugger.pause` kommt nicht durch. Das ist kein
  App-Fehler (`main` und der Produktions-Build verhalten sich gleich).
  Abhilfe: `env.sh` setzt `FONTCONFIG_FILE` auf die vom Setup erzeugte
  `fonts.conf`.
- **`sudo apt-get install` wurde in dieser Umgebung verweigert.** Deshalb holt
  `setup.sh` die Pakete per `apt-get download` mit eigenen Listen-/Cache-
  Verzeichnissen (`-o Dir::State::Lists=…`) und entpackt sie mit `dpkg-deb -x`.
  `env.sh` hängt sie über `LD_LIBRARY_PATH` ein.
- **Die System-Paketlisten sind veraltet.** Ein `apt-get download` ohne eigenes
  `update` schlägt mit `Can't find a source to download version …` fehl;
  `setup.sh` macht deshalb vorher ein `update` in die eigenen Listen.
- **Playwright liegt bewusst nicht im Projekt.** Der Treiber lädt es per
  `createRequire($RUN_HOME/package.json)`. `NODE_PATH` hilft bei ESM-Importen
  nicht.
- **Die fixierte App-Kopfleiste und der Snackbar „Spielplan berechnet“**
  überdecken Teile von Element-Screenshots. Der Treiber blendet beide per
  CSS aus, bevor er Screenshots macht.
- **`page.pdf()` lässt sich hier nicht prüfen:** Zum Ansehen fehlt `pdftoppm`
  (poppler). Deshalb macht der Treiber für die Druckansicht einen Screenshot
  mit `emulateMedia({ media: 'print' })`.
- **`node_modules/.bin` war einmal kaputt** (Kopien statt Symlinks:
  `Cannot find module '../lib/tsc.js'`). `npm ci` behebt das.

## Troubleshooting

- **`Host system is missing dependencies to run browsers`** bei
  `playwright install`: nur eine Warnung, der Browser wird trotzdem geladen.
  Die Bibliotheken liefert `setup.sh` (dessen Ende prüft per `ldd`).
- **`page.screenshot: Timeout 30000ms exceeded` / `locator.innerText: Timeout`**:
  `env.sh` nicht gesourct, also keine Schriften (siehe Gotchas).
- **`Cannot find module '…/node_modules/.bin/dist-….mjs'`** bzw.
  **`Cannot find module '../lib/tsc.js'`**: kaputtes `node_modules/.bin` → `npm ci`.
- **`EADDRINUSE` / `Port 5173 is in use`**: alter Dev-Server, siehe Stoppen.
