# syntax=docker/dockerfile:1

# Basis-Images sind auf Version und Digest festgelegt; Dependabot schlägt Updates als PR vor
# (.github/dependabot.yml).

# ---- Stage 1: Build -------------------------------------------------------
FROM node:22.23.5-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Tests laufen im Build mit – ein roter Algorithmus wird nie ausgeliefert.
RUN npm test && npm run build

# ---- Stage 2: Auslieferung ------------------------------------------------
# nginx stable ohne root: Master und Worker laufen als UID 101, PID-Datei und
# Temp-Verzeichnisse liegen unter /tmp, gelauscht wird auf 8080.
FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e AS runtime

# Port im Container (per compose.yaml über APP_PORT nach außen gemappt)
ENV NGINX_PORT=8080
# Name des CSP-Headers; zum Testen Content-Security-Policy-Report-Only setzen.
ENV CSP_HEADER=Content-Security-Policy

# Default-Site des Images entfernen (conf.d gehört im Image UID 101), eigene
# Konfiguration als Template einspielen. Template und App gehören root und sind
# für nginx nur lesbar.
RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${NGINX_PORT}/healthz" >/dev/null || exit 1
