#!/bin/sh
# Prüft eine laufende Instanz auf Sicherheits-Header, Cache-Regeln und Versionsfreiheit.
#
#   docker/check-deployment.sh http://localhost:8080       direkt gegen den Container
#   docker/check-deployment.sh https://turnier.example.de  über Caddy (prüft zusätzlich HSTS)
#
# Ausgabe je Prüfung OK/FEHLT, Exit-Code 1, sobald etwas fehlt.
set -eu

BASE="${1:-http://localhost:8080}"
BASE="${BASE%/}"
FAILS=0

ok() { echo "OK     $1"; }
fail() {
  echo "FEHLT  $1"
  FAILS=$((FAILS + 1))
}

# Header einer Antwort (nur Header, Kleinbuchstaben-Namen, ohne CR).
headers() {
  curl -sS -o /dev/null -D - "$@" | tr -d '\r' |
    awk '{ i = index($0, ":"); if (i) print tolower(substr($0, 1, i - 1)) substr($0, i); else print }'
}

# Wert eines Headers aus einer Header-Liste.
value() {
  printf '%s\n' "$1" | sed -n "s/^$2:[[:space:]]*//p" | head -n 1
}

expect_header() { # Header-Liste, Name, erwarteter Teilstring, Beschreibung
  v="$(value "$1" "$2")"
  case "$v" in
    *"$3"*) ok "$4" ;;
    *) fail "$4 (ist: ${v:-<fehlt>})" ;;
  esac
}

ASSET="$(curl -sS "$BASE/" | grep -o '/assets/[^"]*\.js' | head -n 1)"
[ -n "$ASSET" ] || {
  echo "Keine Datei unter /assets/ in index.html gefunden – läuft die App unter $BASE?" >&2
  exit 1
}

HTTPS=0
case "$BASE" in https://*) HTTPS=1 ;; esac

for path in / /irgendeine/route /manifest.webmanifest /sw.js "$ASSET"; do
  echo "--- $path"
  h="$(headers "$BASE$path")"
  status="$(printf '%s\n' "$h" | head -n 1)"
  case "$status" in
    *" 200"*) ok "Status 200" ;;
    *) fail "Status 200 (ist: $status)" ;;
  esac

  csp="$(value "$h" content-security-policy)"
  if [ -z "$csp" ]; then
    if [ -n "$(value "$h" content-security-policy-report-only)" ]; then
      fail "Content-Security-Policy (nur Report-Only aktiv)"
    else
      fail "Content-Security-Policy"
    fi
  else
    ok "Content-Security-Policy vorhanden"
    for part in "script-src 'self';" "object-src 'none'" "frame-ancestors 'none'" "connect-src 'self';" "img-src 'self' data: blob:"; do
      case "$csp" in
        *"$part"*) ok "  CSP enthält $part" ;;
        *) fail "  CSP enthält $part" ;;
      esac
    done
    case "$csp" in
      *unsafe-eval*) fail "  CSP ohne unsafe-eval" ;;
      *) ok "  CSP ohne unsafe-eval" ;;
    esac
  fi

  pp="$(value "$h" permissions-policy)"
  for feature in "camera=()" "microphone=()" "geolocation=()" "payment=()" "usb=()" "clipboard-read=(self)"; do
    case "$pp" in
      *"$feature"*) ok "Permissions-Policy $feature" ;;
      *) fail "Permissions-Policy $feature" ;;
    esac
  done

  expect_header "$h" cross-origin-opener-policy "same-origin" "Cross-Origin-Opener-Policy: same-origin"
  expect_header "$h" x-robots-tag "noindex" "X-Robots-Tag: noindex"
  expect_header "$h" x-content-type-options "nosniff" "X-Content-Type-Options: nosniff"
  expect_header "$h" referrer-policy "strict-origin-when-cross-origin" "Referrer-Policy"
  expect_header "$h" x-frame-options "DENY" "X-Frame-Options: DENY"

  case "$path" in
    /assets/*) expect_header "$h" cache-control "immutable" "Cache-Control immutable" ;;
    *) expect_header "$h" cache-control "no-cache" "Cache-Control no-cache" ;;
  esac

  hsts="$(value "$h" strict-transport-security)"
  if [ "$HTTPS" = 1 ]; then
    case "$hsts" in
      *includeSubDomains* | *includesubdomains*) fail "HSTS ohne includeSubDomains (ist: $hsts)" ;;
      *max-age=*) ok "HSTS von Caddy (ohne includeSubDomains)" ;;
      *) fail "HSTS von Caddy" ;;
    esac
  else
    if [ -z "$hsts" ]; then ok "kein HSTS von nginx"; else fail "kein HSTS von nginx (ist: $hsts)"; fi
  fi

  case "$(value "$h" server)" in
    *[0-9]*) fail "Server-Header ohne Version (ist: $(value "$h" server))" ;;
    *) ok "Server-Header ohne Version" ;;
  esac
done

# Fehlerseite von nginx: Ein DELETE auf eine statische Datei ergibt 405.
echo "--- Fehlerseite"
body="$(curl -sS -X DELETE "$BASE/manifest.webmanifest" || true)"
if printf '%s' "$body" | grep -Eqi 'nginx/[0-9]'; then
  fail "Fehlerseite ohne Versionsnummer"
else
  ok "Fehlerseite ohne Versionsnummer"
fi

echo
if [ "$FAILS" -eq 0 ]; then
  echo "Alle Prüfungen bestanden."
else
  echo "$FAILS Prüfung(en) fehlgeschlagen."
  exit 1
fi
