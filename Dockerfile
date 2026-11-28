# syntax=docker/dockerfile:1

# Basis-Images sind auf Version und Digest festgelegt; Dependabot schlägt Updates als PR vor
# (.github/dependabot.yml).

# ---- Stage 1: Build -------------------------------------------------------
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Tests laufen im Build mit – ein roter Algorithmus wird nie ausgeliefert.
RUN npm test && npm run build

# ---- Stage 2: Auslieferung ------------------------------------------------
# nginx stable ohne root: Master und Worker laufen als UID 101, PID-Datei und
# Temp-Verzeichnisse liegen unter /tmp, gelauscht wird auf 8080.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS runtime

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
