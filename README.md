# Kinderfestival Turnierplaner

Progressive Web App zur Planung von **Kinderfestivals für F-Jugend-Teams (U7/U8)**.
Vereine und Teams erfassen, Turnierparameter einstellen, Spielplan berechnen lassen –
mit automatischer Vermeidung von Vereinsduellen und Doppelbegegnungen, grafischer
Spielfeld-Übersicht, Druck-/Bild-Export für die Vereins-WhatsApp-Gruppe und voller
Offline-Fähigkeit am Sportplatz.

## Funktionen

- **Vereine & Teams** – Vereine frei benennen, beliebig viele Teams melden; Teams werden
  römisch durchnummeriert („FC Musterhausen I“, „FC Musterhausen II“), können umbenannt
  und entfernt werden (mit „Rückgängig“).
- **Vereinsfarben & Logos** – Palette mit 24 typischen Vereinsfarben, eigene Farbe per
  Farbcode (`#FFD700`) oder Farbwähler. Optional ein Logo pro Verein (Datei, Strg+V oder
  „Aus Zwischenablage“): verzerrungsfrei auf höchstens 128 px verkleinert und als
  WebP/PNG gespeichert; seine Hauptfarbe wird zur Vereinsfarbe. Ein Umschalter
  „Farbe / Logo“ zeigt in Spieltabelle und Feldübersicht Farbpunkte oder Logos
  (höchstens 1,5 × Schrifthöhe; ohne Logo Rückfall auf den Farbpunkt). Text auf
  Vereinsfarben wird je nach Helligkeit schwarz oder weiß gesetzt.
- **Konfiguration mit Defaults** – 5 Runden, 10 Min. Spieldauer, 3 Min. Pause, Beginn
  nächster Samstag 10:30 Uhr, 3 Spielfelder; Felder frei benennbar mit Typ
  (Jugendtore, Minitore, Andere) und Hinweis.
- **Grenzen** – höchstens 4 Vereine, 5 Teams pro Verein und 6 Spielrunden
  ([`src/domain/limits.ts`](src/domain/limits.ts)); genau dieser Bereich ist vollständig getestet.
- **Spielplan-Algorithmus** – siehe unten; Derbys und Wiederholungen werden vermieden
  und, wo unvermeidbar, deutlich markiert und zusammengefasst.
- **Drei Zonen auf einer Seite** – oben Einstellungen (Akkordeon mit geführtem
  3-Schritte-Flow), Mitte Spielkombinationen (nach Runden gruppiert mit abgesetzter
  Kopfzeile je Runde und Fußzeile für spielfreie Teams; Uhrzeit, Feld, Markierungen,
  Heimteam linksbündig – „gegen“ mittig – Gastteam rechtsbündig), unten grafische
  Spielfeld-Übersicht (Bahnen pro Feld, Zeitachse, „Jetzt“-Linie, Hoch-/Querformat).
  Jeder Spielblock zeigt Uhrzeit, Team 1, „–“ und Team 2 untereinander – im Farbmodus oben/
  unten in den Vereinsfarben, im Logomodus mit oben/unten geteiltem Rahmen und Logos. Der
  Zoom lässt sich nur so weit verkleinern, dass alle Texte vollständig lesbar bleiben
  ([`gridLayout.ts`](src/components/schedule/gridLayout.ts)). Ab Desktop-Breite stehen
  Liste und Grafik nebeneinander.
- **Teams hervorheben** – ein Team auswählen, alle anderen Spiele werden abgeblendet
  (praktisch für Eltern).
- **Export** – Druck-/PDF-Ansicht, Bild-Export (Teilen-Menü am Smartphone, z. B. WhatsApp),
  JSON-Export/-Import mit Validierung.
- **Robust** – automatisches Speichern in IndexedDB, Hinweis bei veraltetem Plan,
  Bestätigung + Rückgängig beim Neuberechnen, inline Validierung ohne Datenverlust.
- **PWA** – installierbar (Install-Button), offline nutzbar (Workbox), Update-Hinweis.
- **Material Design 3** – helles/dunkles Design, Touch-Ziele ≥ 48 px, kein horizontales
  Scrollen, Tastatur- und Screenreader-Bedienung (WCAG 2.1 AA als Ziel).

## Spielplan-Algorithmus

Modul: [`src/domain/scheduler`](src/domain/scheduler) – reine Funktion
`generateSchedule(teams, felder, konfiguration) → spielplan`, deterministisch über einen Seed.

1. **Rundenmodell:** In jeder Runde spielt jedes Team genau einmal. Bei ungerader Teamzahl hat
   ein Team spielfrei; Spielfrei-Runden werden gleichmäßig verteilt, sodass sich die Spielanzahl
   höchstens um 1 unterscheidet (wird ausgewiesen).
2. **Paarungen** minimieren eine Kostenfunktion:
   Derby (gleicher Verein) > Wiederholung (steigend je Wiederholung) > gleicher Gegner in
   Folgerunden > unfaire Spielfrei-Verteilung. Zwei Strategien treten gegeneinander an:
   - *Kreisverfahren* (Round-Robin) mit per Hill-Climbing optimierter Startaufstellung –
     garantiert keine Wiederholung, solange Runden ≤ Teams − 1.
   - *Gierige Paarung* mit lokaler Verbesserung (Partnertausch zwischen Paaren) über
     mehrere Zufallsläufe – flexibler bei vielen Teams eines Vereins. Spielfrei geht
     bevorzugt an Teams des größten Vereins (senkt den Derby-Druck).

   **Vereins-Balance** (nachrangiges Kriterium): Jedes Team soll möglichst gleich oft gegen
   jeden fremden Verein spielen – auch bei sehr unterschiedlichen Teamzahlen. Beispiel
   4 + 4 + 1 Teams: Das Einzelteam spielt gleich oft (±1) gegen beide großen Vereine.
   Gemessen wird je Team die Abweichung von der Gleichverteilung (Quadratsumme), jeder Verein
   zählt gleich viel. Die Balance entscheidet nur zwischen Plänen mit gleich vielen Derbys,
   Wiederholungen und Folgebegegnungen – sie erkauft nie ein zusätzliches Derby.
   Abschließend optimiert eine **globale Nachoptimierung** (Partner- und Spielfrei-Tausch
   innerhalb einer Runde, bewertet über den ganzen Plan) das beste Ergebnis.
   Ein zweiter Suchlauf ohne Balance stellt sicher, dass Derbys/Wiederholungen nie
   schlechter ausfallen als ohne dieses Kriterium.
3. **Zeitfenster:** Jedes Spiel kommt in das früheste Fenster, in dem beide Teams frei sind und
   ein Feld verfügbar ist. Freie Felder werden für Spiele der nächsten Runde genutzt
   (kompakter Plan). Keine Überschneidung pro Team und pro Feld.
4. **Felder:** Teams wechseln möglichst zwischen den Feldern (und damit Feldarten).
5. **Uhrzeiten:** Fenster *n* beginnt um `Start + n · (Spieldauer + Pause)`.
6. **Vorab-Analyse** (`analyzeFeasibility`) meldet unvermeidbare Konflikte, z. B.
   „Zu wenige Teams für 5 Runden ohne Doppelbegegnungen“, „Verein X stellt mehr als die
   Hälfte der Teams“, zu wenige Spielfrei-Runden bei ungerader Teamzahl oder ein kleiner
   Verein, der von den großen überbucht wird.

**Getesteter Konfigurationsraum** ([`configurations.test.ts`](src/domain/scheduler/configurations.test.ts)):
alle Kombinationen aus 1–4 Vereinen mit je 1–5 Teams und 1–6 Runden (124 Vereinskombinationen,
mehrere Seeds). Geprüft werden gültige Pläne (keine Doppelbelegung, faire Spielfrei-Verteilung),
dass die Vorab-Analyse **genau dann** warnt, wenn Derbys oder Wiederholungen im Plan auftreten,
und die Vereins-Balance von Einzelteams.

„Andere Variante“ würfelt mit neuem Seed eine alternative Verteilung bei gleichen Einstellungen.

## Architektur

```
src/
├── domain/              Reine Fachlogik, ohne UI/Browser-Abhängigkeiten
│   ├── model.ts         Zod-Schemas → TS-Typen + JSON-Schema
│   ├── scheduler/       Spielplan-Algorithmus (+ Unit-Tests)
│   ├── teams.ts         Benennung, römische Ziffern, Vereinsfarben
│   ├── time.ts          Zeitzonenfreie Zeitrechnung
│   └── factory.ts       Defaults, neues Turnier
├── data/                Datenlayer
│   ├── repository.ts    Abstraktes TournamentRepository (+ In-Memory)
│   ├── indexedDbRepository.ts
│   └── importExport.ts  Exporter-Registry, Import mit Validierung/Migration
├── state/store.ts       Zustand-Store: Aktionen, Undo, Persistenz
├── components/          React-Komponenten (settings/, schedule/, …)
├── pwa/                 Install-Button, Service-Worker-Hinweise
├── i18n/                Alle UI-Texte (de.ts) + t()-Helfer
└── theme.ts             Material-3-Theme (hell/dunkel)
schema/tournament.schema.json   Generiertes JSON-Schema (npm run schema)
```

Stack: React 19, TypeScript, Vite 8, MUI 9 (Material Design), Zustand, Zod 4,
vite-plugin-pwa/Workbox, Vitest + Testing Library.

**Erweiterbarkeit (vorbereitet, noch nicht ausgebaut):**

- *Mehrbenutzer/Backend:* Die UI kennt nur `TournamentRepository`
  (`list/get/save/delete`, optional `subscribe` für Live-Änderungen). Eine REST-/WebSocket-
  Implementierung kann in `src/data/index.ts` eingehängt werden.
- *Datenhaltung:* Das JSON-Schema beschreibt Turnier, Verein (inkl. optionalem `logo` als
  Data-URL), Team, Feld, Konfiguration, Darstellung (`display.clubMarker`) und Spiel; IDs sind stabile Strings, Zeiten lokale ISO-Strings – direkt auf SQLite/Postgres
  abbildbar. `schemaVersion` + Migrations-Hook in `importExport.ts`.
- *Weitere Exporte:* CSV oder iCal (Spieltermine) als `TournamentExporter` implementieren und
  in `exporters` eintragen – das Menü zeigt sie automatisch an.
- *Sprachen:* weitere Datei neben `src/i18n/de.ts` mit gleichen Schlüsseln.

## Entwicklung & Deployment

### Voraussetzungen

- Node.js ≥ 22 und npm
- optional: Docker mit Compose-Plugin, GitHub CLI (`gh`)

### Klonen und lokal starten

```bash
git clone https://github.com/01resa/kinderfestival-turnierplaner.git
cd kinderfestival-turnierplaner
npm ci
npm run dev          # http://localhost:5173
```

### Skripte

| Befehl              | Zweck                                                          |
| ------------------- | -------------------------------------------------------------- |
| `npm run dev`       | Entwicklungsserver mit Hot Reload                              |
| `npm test`          | Unit- und Integrationstests (Vitest)                           |
| `npm run typecheck` | TypeScript-Prüfung                                             |
| `npm run build`     | Typecheck + Produktions-Build nach `dist/` (inkl. Service Worker) |
| `npm run preview`   | Produktions-Build lokal ansehen (PWA testbar)                  |
| `npm run schema`    | `schema/tournament.schema.json` neu generieren                 |
| `npm run icons`     | PWA-Icons aus `public/favicon.svg` erzeugen                    |

### Änderungen committen und pushen

```bash
git switch -c feat/mein-feature       # Feature-Branch
# … Änderungen …
npm test && npm run build
git add -A
git commit -m "feat: kurze Beschreibung"   # Conventional Commits: feat|fix|docs|test|chore
git push -u origin feat/mein-feature
gh pr create --fill                        # Pull Request gegen main
```

### Deployment mit Docker Compose

```bash
cp .env.example .env       # optional: APP_PORT anpassen
docker compose up -d --build
# → http://localhost:8080 (bzw. APP_PORT)
docker compose logs -f     # Logs
docker compose down        # stoppen
```

Der Build ist mehrstufig: `node:22-alpine` installiert, **führt die Tests aus** und baut;
`nginxinc/nginx-unprivileged` (nginx stable, ohne root) liefert nur das statische `dist/` aus
(SPA-Fallback, Langzeit-Cache für gehashte Assets, kein Cache für `index.html`/Service Worker,
`/healthz` für Healthchecks). Beide Basis-Images sind auf Version und Digest festgelegt;
Dependabot schlägt Updates als PR vor (`.github/dependabot.yml`).

Der Container ist gehärtet: nginx läuft als UID 101, `cap_drop: [ALL]`, schreibgeschütztes
Dateisystem mit `no-new-privileges`, begrenzt auf 64 MB Speicher, 0,5 CPU und 64 Prozesse.
Docker-Logs rotieren nach Größe (3 × 1 MB). nginx schreibt kein Zugriffslog, setzt
Sicherheits-Header (CSP, Permissions-Policy, COOP, `X-Robots-Tag: noindex` u. a.) und
verrät keine Versionsnummer.

| Variable          | Wo             | Standard                  | Bedeutung                                                    |
| ----------------- | -------------- | ------------------------- | ------------------------------------------------------------ |
| `APP_PORT`        | `.env`/Shell   | `8080`                    | Port auf dem Host                                            |
| `APP_BIND`        | `.env`/Shell   | `127.0.0.1`               | Adresse für den Port; bei VPN-Variante die 10.x-IP           |
| `CSP_HEADER`      | `.env`/Shell   | `Content-Security-Policy` | zum Testen `Content-Security-Policy-Report-Only`             |
| `PROXY_NETWORK`   | `.env`/Shell   | `caddy`                   | externes Docker-Netz (Variante „Caddy in Docker“)            |
| `COMPOSE_FILE`    | `.env`/Shell   | –                         | `compose.yaml:compose.caddy-docker.yaml` für Caddy in Docker |
| `PROXY_SOURCE_IP` | `.env`         | –                         | erlaubte Quell-IP (nur `docker/docker-user-firewall.sh`)     |
| `NGINX_PORT`      | `compose.yaml` | `8080`                    | Port im Container (Mapping ggf. mit ändern)                  |

> **Hinweis HTTPS:** Service Worker und Installation funktionieren nur über HTTPS oder
> `localhost`. Für den Betrieb im Netz Caddy davorsetzen (nächster Abschnitt).

### Betrieb hinter Caddy

Die App läuft unter einer eigenen Subdomain, z. B. `turnier.example.de`. Caddy beendet TLS,
setzt HSTS und loggt; der Container ist nur für Caddy erreichbar. Einrichtung von Caddy
selbst, Zertifikate und DNS beim Anbieter sind nicht Teil dieses Projekts.

**DNS:** A- (und ggf. AAAA-)Eintrag der Subdomain auf die öffentliche IP des **Caddy-Hosts**,
nicht auf den App-Server.

**Voraussetzungen:** Docker Engine ≥ 28 und Docker Compose ≥ 2.24 (für `!reset` in Variante A).
Ältere Docker-Versionen schützen an `127.0.0.1` gebundene Ports nicht gegen Rechner im selben
Netzsegment, die Pakete gezielt an den Host routen. Die App wäre dann an Caddy vorbei erreichbar.
Prüfen mit `docker version --format '{{.Server.Version}}'`.

**Caddy:** Vorlage in [`docker/Caddyfile.example`](docker/Caddyfile.example): `reverse_proxy`
je Variante, `Strict-Transport-Security: max-age=31536000` (bewusst ohne `includeSubDomains`)
und Zugriffslog mit 7 Tagen Aufbewahrung (`roll_keep_for 168h`).

#### Variante A: Caddy in Docker

Die App veröffentlicht keinen Port, sondern hängt im externen Docker-Netz von Caddy
(Docker Compose ≥ 2.24).

```bash
# .env
PROXY_NETWORK=caddy        # Netz, in dem Caddy hängt (muss existieren)
COMPOSE_FILE=compose.yaml:compose.caddy-docker.yaml

docker compose up -d --build
docker port kinderfestival-turnierplaner   # muss leer sein
```

Caddy: `reverse_proxy kinderfestival-turnierplaner:8080`.

#### Variante B: Caddy auf dem Host

Der Port ist nur an `127.0.0.1` gebunden (Standard, `APP_BIND=127.0.0.1`).

```bash
docker compose up -d --build
```

Caddy: `reverse_proxy 127.0.0.1:8080`.

#### Variante C: Caddy im Internet, App hinter VPN-Gateway

Caddy steht im Internet und ist per VPN mit einem privaten Netz verbunden; der Tunnel endet
an einem Gateway. Die App läuft dort auf einem Server mit 10.x-IP.

1. `.env` auf dem App-Server:

   ```bash
   APP_BIND=10.0.0.5          # IPv4 des App-Servers im privaten Netz
   PROXY_SOURCE_IP=10.0.0.1   # siehe Schritt 3
   ```

2. `docker compose up -d --build`
3. **Quell-IP ermitteln:** Mit welcher Adresse Caddys Anfragen ankommen, hängt vom Gateway ab
   (LAN-IP des Gateways bei NAT, sonst Caddys VPN-IP). Einmal prüfen, während die Seite über
   Caddy aufgerufen wird:
   `sudo tcpdump -n -i <lan-interface> tcp port 8080`
4. **Firewall:** Docker umgeht für veröffentlichte Ports die normale Host-Firewall. Die Regel
   muss daher in die Kette `DOCKER-USER`:

   ```bash
   sudo docker/docker-user-firewall.sh           # setzen (idempotent)
   sudo docker/docker-user-firewall.sh --check   # prüfen
   ```

   Die Regel verwirft alle Verbindungen auf `APP_BIND:APP_PORT`, die nicht von `PROXY_SOURCE_IP`
   aufgebaut wurden; Antworten an Caddy bleiben erlaubt.
   Sie überlebt keinen Neustart; dauerhaft z. B. per systemd-Unit:

   ```ini
   # /etc/systemd/system/kinderfestival-firewall.service
   [Unit]
   Description=DOCKER-USER-Regel für den Kinderfestival-Turnierplaner
   After=docker.service
   Requires=docker.service

   [Service]
   Type=oneshot
   ExecStart=/opt/kinderfestival-turnierplaner/docker/docker-user-firewall.sh
   RemainAfterExit=yes

   [Install]
   WantedBy=multi-user.target
   ```

   `sudo systemctl enable --now kinderfestival-firewall` (Pfad anpassen).

   **Ohne systemd (z. B. Unraid):** Das Skript beim Start ausführen, sobald Docker läuft –
   unter Unraid etwa mit dem Plugin „User Scripts“ und dem Zeitplan „At Startup of Array“:

   ```bash
   #!/bin/bash
   # wartet bis zu 5 Minuten, bis Docker die Kette DOCKER-USER angelegt hat
   for i in $(seq 1 60); do iptables -n -L DOCKER-USER >/dev/null 2>&1 && break; sleep 5; done
   /mnt/user/appdata/kinderfestival-turnierplaner/docker/docker-user-firewall.sh
   ```

   Pfad anpassen. Nach einem Neustart des Docker-Dienstes oder des Servers mit `--check`
   prüfen, ob die Regel aktiv ist.

5. Caddy: `reverse_proxy 10.0.0.5:8080`.

> **Restrisiko:** Zwischen Gateway und App-Server läuft HTTP unverschlüsselt im privaten Netz.
> Das Netz muss dafür vertrauenswürdig sein. Auf dem Server liegen keine Turnierdaten (die
> bleiben im Browser), übertragen wird nur die App selbst.

#### Prüfen

```bash
docker/check-deployment.sh http://localhost:8080        # direkt (Variante B; bei C die 10.x-IP)
docker/check-deployment.sh https://turnier.example.de   # über Caddy, prüft zusätzlich HSTS
```

Das Skript prüft Sicherheits-Header, Cache-Regeln und Versionsfreiheit an `/`, einer
SPA-Route, Manifest, Service Worker und einer Datei unter `/assets/`.

**CSP testen:** Vor Änderungen an der App, die neue Quellen brauchen, `CSP_HEADER=Content-Security-Policy-Report-Only`
setzen, Container neu starten und die Browser-Konsole auf CSP-Meldungen prüfen; danach zurückstellen.

## Lizenz

[MIT](LICENSE)
