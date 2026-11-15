# syntax=docker/dockerfile:1

# ---- Stage 1: Build -------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Tests laufen im Build mit – ein roter Algorithmus wird nie ausgeliefert.
RUN npm test && npm run build

# ---- Stage 2: Auslieferung ------------------------------------------------
FROM nginx:1.27-alpine AS runtime

# Port im Container (per compose.yaml über APP_PORT nach außen gemappt)
ENV NGINX_PORT=8080

# Default-Site des Images entfernen, eigene Konfiguration als Template einspielen
RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${NGINX_PORT}/healthz" >/dev/null || exit 1
