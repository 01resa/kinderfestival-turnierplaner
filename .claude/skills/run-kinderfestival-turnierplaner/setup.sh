#!/usr/bin/env bash
# Richtet einen Headless-Browser zum Fahren der App ein – ohne Root-Rechte.
#
# Alles landet unter $RUN_HOME (Standard: ~/.cache/run-kinderfestival):
#   node_modules/playwright   Playwright (nicht im Projekt installiert)
#   debs/root/...             fehlende Systembibliotheken, aus .deb entpackt
#   debs/root/usr/share/fonts Schriften (ohne Schriften hängt Chromium!)
#   fonts.conf                eigene fontconfig-Konfiguration
#   env.sh                    `source` vor dem Treiberaufruf
#
# Idempotent: zweiter Aufruf ist schnell.
set -euo pipefail

RUN_HOME="${RUN_HOME:-$HOME/.cache/run-kinderfestival}"
PLAYWRIGHT_VERSION=1.49.1
D="$RUN_HOME/debs"
mkdir -p "$RUN_HOME" "$D/root" "$D/lists/partial" "$D/cache/archives/partial" "$D/fccache"

# 1) Playwright + Headless-Chromium (Download ~150 MB beim ersten Mal)
if [ ! -d "$RUN_HOME/node_modules/playwright" ]; then
  (cd "$RUN_HOME" && [ -f package.json ] || (cd "$RUN_HOME" && npm init -y >/dev/null))
  (cd "$RUN_HOME" && npm i --silent "playwright@$PLAYWRIGHT_VERSION")
fi
# Meldet fehlende Host-Bibliotheken als Fehler, lädt den Browser aber trotzdem.
(cd "$RUN_HOME" && npx playwright install chromium >/dev/null 2>&1) || true

# 2) Fehlende Bibliotheken + Schriften als .deb holen und lokal entpacken.
#    apt-get mit eigenen Listen-/Cache-Verzeichnissen läuft ohne Root.
if [ ! -e "$D/.done" ]; then
  O=(-o "Dir::State::Lists=$D/lists" -o "Dir::Cache=$D/cache" -o Debug::NoLocking=1)
  apt-get "${O[@]}" update -qq
  (cd "$D" && apt-get "${O[@]}" download \
    libglib2.0-0 libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 \
    libx11-6 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxrandr2 libgbm1 libdrm2 libxcb1 \
    libxkbcommon0 libasound2 libxau6 libxdmcp6 libwayland-server0 libxi6 libxrender1 \
    libsystemd0 libavahi-client3 libavahi-common3 \
    fonts-liberation2 fonts-dejavu-core fonts-noto-color-emoji libfontconfig1 libfreetype6)
  for f in "$D"/*.deb; do dpkg-deb -x "$f" "$D/root"; done
  touch "$D/.done"
fi

cat > "$RUN_HOME/fonts.conf" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>$D/root/usr/share/fonts</dir>
  <cachedir>$D/fccache</cachedir>
  <alias><family>sans-serif</family><prefer><family>Liberation Sans</family><family>DejaVu Sans</family></prefer></alias>
  <alias><family>serif</family><prefer><family>Liberation Serif</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>Liberation Mono</family></prefer></alias>
</fontconfig>
EOF

cat > "$RUN_HOME/env.sh" <<EOF
export RUN_HOME="$RUN_HOME"
export LD_LIBRARY_PATH="$D/root/usr/lib/x86_64-linux-gnu:$D/root/lib/x86_64-linux-gnu\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}"
export FONTCONFIG_FILE="$RUN_HOME/fonts.conf"
export NODE_PATH="$RUN_HOME/node_modules"
EOF

# 3) Prüfen: alle Bibliotheken auflösbar?
source "$RUN_HOME/env.sh"
SHELL_BIN=$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/headless_shell | head -1)
if ldd "$SHELL_BIN" | grep -q "not found"; then
  ldd "$SHELL_BIN" | grep "not found"
  echo "FEHLER: Bibliotheken fehlen weiterhin" >&2
  exit 1
fi
echo "OK – vor dem Treiber: source $RUN_HOME/env.sh"
