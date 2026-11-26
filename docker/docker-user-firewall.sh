#!/bin/sh
# Variante „Caddy über VPN-Gateway“: lässt auf APP_BIND:APP_PORT nur PROXY_SOURCE_IP zu.
#
# Docker umgeht für veröffentlichte Ports die normale Host-Firewall (eigene
# iptables-Regeln, DNAT vor INPUT). Eigene Regeln gehören deshalb in die Kette
# DOCKER-USER. Weil dort schon auf die Container-Adresse umgeschrieben ist, wird
# über conntrack auf die ursprüngliche Ziel-Adresse und den ursprünglichen Port geprüft.
# Auch die Quelle wird über conntrack geprüft (--ctorigsrc statt -s): Die Bedingungen
# gelten für Pakete beider Richtungen, und die Antworten des Containers haben die
# Container-IP als Quelle – mit -s würden sie verworfen und auch Caddy käme nicht durch.
#
#   sudo docker/docker-user-firewall.sh            Regel setzen (idempotent)
#   sudo docker/docker-user-firewall.sh --check    nur prüfen, Exit-Code 0 = aktiv
#   sudo docker/docker-user-firewall.sh --remove   Regel entfernen
#
# Werte kommen aus der Umgebung oder aus .env im Projektverzeichnis:
#   APP_BIND         10.x-IP des App-Servers, an die der Port gebunden ist
#   APP_PORT         Port auf dem Host (Standard 8080)
#   PROXY_SOURCE_IP  Quell-IP, mit der Caddys Anfragen hier ankommen (Gateway-LAN-IP
#                    bei NAT, sonst Caddys VPN-IP)
#
# Die Regel überlebt keinen Neustart – siehe README zum Persistieren (systemd-Unit).
set -eu

ENV_FILE="${ENV_FILE:-$(dirname "$0")/../.env}"

# Einzelnen Wert aus .env lesen, ohne die Datei auszuführen. Wie bei Docker Compose
# gilt bei Werten ohne Anführungszeichen ein " #" als Beginn eines Kommentars;
# Werte in "…" oder '…' werden ohne die Anführungszeichen übernommen.
env_value() {
  [ -f "$ENV_FILE" ] || return 0
  v="$(sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$ENV_FILE" | tail -n 1)"
  case "$v" in
    \"*) v="${v#\"}"; v="${v%%\"*}" ;;
    \'*) v="${v#\'}"; v="${v%%\'*}" ;;
    *) v="$(printf '%s\n' "$v" | sed 's/[[:space:]]#.*$//; s/[[:space:]]*$//')" ;;
  esac
  printf '%s\n' "$v"
}

APP_BIND="${APP_BIND:-$(env_value APP_BIND)}"
APP_PORT="${APP_PORT:-$(env_value APP_PORT)}"
APP_PORT="${APP_PORT:-8080}"
PROXY_SOURCE_IP="${PROXY_SOURCE_IP:-$(env_value PROXY_SOURCE_IP)}"

die() {
  echo "Fehler: $*" >&2
  exit 1
}

is_ipv4() {
  echo "$1" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}(/[0-9]{1,2})?$'
}

[ -n "$APP_BIND" ] || die "APP_BIND ist nicht gesetzt (10.x-IP des App-Servers)."
[ -n "$PROXY_SOURCE_IP" ] || die "PROXY_SOURCE_IP ist nicht gesetzt (Quell-IP von Caddy bzw. Gateway)."
is_ipv4 "$APP_BIND" || die "APP_BIND muss eine IPv4-Adresse sein: $APP_BIND"
case "$APP_BIND" in
  127.*|0.0.0.0) die "APP_BIND=$APP_BIND – für diese Variante die 10.x-IP des Servers eintragen." ;;
esac
is_ipv4 "$PROXY_SOURCE_IP" || die "PROXY_SOURCE_IP muss eine IPv4-Adresse sein: $PROXY_SOURCE_IP"
echo "$APP_PORT" | grep -Eq '^[0-9]+$' || die "APP_PORT muss eine Zahl sein: $APP_PORT"

command -v iptables >/dev/null 2>&1 || die "iptables nicht gefunden."
iptables -n -L DOCKER-USER >/dev/null 2>&1 ||
  die "Kette DOCKER-USER fehlt – läuft Docker? (Skript als root ausführen)"

# Alle Verbindungen auf APP_BIND:APP_PORT verwerfen, die nicht von PROXY_SOURCE_IP
# aufgebaut wurden (in beide Richtungen, Antworten an Caddy bleiben erlaubt).
RULE="-p tcp -m conntrack --ctorigdst $APP_BIND --ctorigdstport $APP_PORT ! --ctorigsrc $PROXY_SOURCE_IP -m comment --comment kinderfestival-turnierplaner -j DROP"

# shellcheck disable=SC2086 # RULE soll in einzelne Argumente zerfallen
case "${1:-}" in
  --check)
    if iptables -C DOCKER-USER $RULE 2>/dev/null; then
      echo "aktiv: nur $PROXY_SOURCE_IP erreicht $APP_BIND:$APP_PORT"
    else
      echo "NICHT aktiv: $APP_BIND:$APP_PORT ist für alle Geräte im Netz erreichbar" >&2
      exit 1
    fi
    ;;
  --remove)
    while iptables -C DOCKER-USER $RULE 2>/dev/null; do iptables -D DOCKER-USER $RULE; done
    echo "entfernt"
    ;;
  '')
    iptables -C DOCKER-USER $RULE 2>/dev/null || iptables -I DOCKER-USER $RULE
    echo "gesetzt: nur $PROXY_SOURCE_IP erreicht $APP_BIND:$APP_PORT"
    ;;
  *)
    die "unbekannte Option: $1 (erlaubt: --check, --remove)"
    ;;
esac
