# Build Stage for PHP dependencies
FROM php:8.5-cli-alpine AS composer
WORKDIR /app
COPY --from=composer/composer:2-bin /composer /usr/local/bin/composer
RUN apk add --no-cache git unzip
COPY . .
# --no-dev : PHPUnit, Faker, Mockery… n'ont rien à faire dans l'image de production
RUN composer install --no-dev --no-interaction --no-progress --optimize-autoloader

# Build Stage for Node.js dependencies and assets
FROM node:24-alpine AS node
WORKDIR /app
COPY . .

RUN npm ci --no-audit --no-fund && \
    npx vite build \
    && rm -rf node_modules

# tusd, built from the source of its release with the latest Go fixes: the release binaries keep
# the Go of their day (2.10.4: Go 1.27.4 and golang.org/x/net 0.62.0, 8 high vulnerabilities).
# Compiled on the build platform for the target one, without emulation.
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS tusd
ARG TARGETARCH
ARG TUSD_VERSION=2.10.4
# The commit of the v2.10.4 tag: a tag moved elsewhere fails the build
ARG TUSD_COMMIT=773a31ce8c7a14275044713f2022b96cdb7a5be1
ENV GOTOOLCHAIN=local CGO_ENABLED=0
RUN apk add --no-cache git
WORKDIR /src
RUN git -c advice.detachedHead=false clone --quiet --depth 1 --branch "v${TUSD_VERSION}" https://github.com/tus/tusd.git . && \
    test "$(git rev-parse HEAD)" = "$TUSD_COMMIT" && \
    go get golang.org/x/net@v0.65.0 && \
    GOOS=linux GOARCH="$TARGETARCH" go build -trimpath \
      -ldflags="-X github.com/tus/tusd/v2/cmd/tusd/cli.VersionName=v${TUSD_VERSION} -X github.com/tus/tusd/v2/cmd/tusd/cli.GitCommit=${TUSD_COMMIT} -X 'github.com/tus/tusd/v2/cmd/tusd/cli.BuildDate=$(date -u)'" \
      -o /out/tusd ./cmd/tusd

# Final production image
FROM alpine:3.24

LABEL org.opencontainers.image.title="OpenTransfer" \
      org.opencontainers.image.description="Plateforme auto-hébergée de partage de fichiers (fork maintenu d'Erugo)" \
      org.opencontainers.image.source="https://github.com/JuzoSuzuya20/OpenTransfer" \
      org.opencontainers.image.licenses="MIT"

# Multi-arch support - TARGETARCH is automatically set by Docker buildx
ARG TARGETARCH

# Version passed from build system (CI)
ARG VERSION=unknown
ENV APP_VERSION=${VERSION}

WORKDIR /var/www/html

ENV TZ=UTC
# The port Caddy listens on inside the container (non-root: Docker allows binding 80) is
# OPENTRANSFER_PORT, 80 by default: start-container sets it
# Caddy keeps its state in /tmp: nothing outside storage and /tmp is written at runtime
ENV XDG_CONFIG_HOME=/tmp/caddy/config XDG_DATA_HOME=/tmp/caddy/data

# The packages of the base image brought up to date first: alpine:3.24 can lag behind the fixes
# already in its repositories (busybox, openssl), and apk add does not upgrade what is installed
RUN apk upgrade --no-cache

# Install production requirements
# (imap, mongodb, soap et ldap retirés : aucune utilisation dans le code)
RUN apk add --no-cache \
    curl \
    su-exec \
    supervisor \
    ffmpeg \
    php85 \
    php85-pdo_pgsql \
    php85-pdo_sqlite \
    php85-gd \
    php85-curl \
    php85-pdo_mysql \
    php85-mbstring \
    php85-xml \
    php85-zip \
    php85-bcmath \
    php85-intl \
    php85-pecl-redis \
    php85-pecl-memcached \
    php85-phar \
    php85-openssl \
    php85-dom \
    php85-tokenizer \
    php85-fileinfo \
    php85-ctype \
    php85-session \
    php85-simplexml \
    php85-xmlwriter \
    php85-sodium \
    tzdata \
    php85-fpm \
    caddy \
    && ln -sf /usr/bin/php85 /usr/bin/php \
    && rm -rf /var/cache/apk/*

# tusd, from its build stage above
COPY --from=tusd /out/tusd /usr/local/bin/tusd

# Create necessary directories
RUN mkdir -p /var/www/html/public /etc/php85/php-fpm.d /etc/caddy

COPY ./docker/alpine/www.conf /etc/php85/php-fpm.d/www.conf
COPY ./docker/alpine/php-fpm-opentransfer.conf /etc/php85/php-fpm-opentransfer.conf
COPY ./docker/alpine/Caddyfile /etc/caddy/Caddyfile

# Set timezone
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

# The application user and group, uid/gid 1000 as in Erugo: existing volumes keep their owner
RUN addgroup -g 1000 opentransfer && \
    adduser -D -u 1000 -G opentransfer opentransfer

# Copy necessary files from build stages and local context.
# The code stays owned by root: the opentransfer user can read it, not change it.
COPY . /var/www/html/
COPY --from=composer /app/vendor /var/www/html/vendor
COPY --from=node /app/public/build /var/www/html/public/build
RUN rm -rf /var/www/html/.env /var/www/html/.git /var/www/html/node_modules /var/www/html/storage \
    # Owned by opentransfer before VOLUME, so a new named volume starts writable for uid 1000
    && mkdir -p /var/www/html/storage && chown opentransfer:opentransfer /var/www/html/storage \
    # Public links into storage, made here because public/ is read-only at runtime
    && cd /var/www/html/public && rm -rf storage backgrounds images \
    && ln -s ../storage/app/public storage \
    && ln -s ../storage/app/backgrounds backgrounds \
    && ln -s ../storage/app/public/images images \
    # Package manifests pre-built: bootstrap/cache is not writable at runtime
    && cd /var/www/html && php artisan package:discover --no-ansi > /dev/null

# Copy configuration files
COPY ./docker/alpine/start-container /usr/local/bin/start-container
COPY ./docker/alpine/ot-artisan /usr/local/bin/ot-artisan
COPY ./docker/alpine/opentransfer-env /usr/local/lib/opentransfer-env
COPY ./docker/alpine/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY ./docker/alpine/php.ini /etc/php85/conf.d/99-opentransfer.ini
RUN chmod +x /usr/local/bin/start-container /usr/local/bin/ot-artisan

# Shares, database, keys and logs live here: mount it to keep them across upgrades
VOLUME ["/var/www/html/storage"]

EXPOSE 80/tcp

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS "http://localhost:${OPENTRANSFER_PORT:-${ERUGO_PORT:-80}}/up" || exit 1

ENTRYPOINT ["start-container"]
