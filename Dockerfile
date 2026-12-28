# ---- Bauphase: Pakete aus dem Lockfile ----
FROM node:22-bookworm-slim AS builder
WORKDIR /app
# Nur fuer den Fall, dass es kein Fertigpaket des SQLite-Treibers gibt; npm ci uebersetzt ihn dann.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# npm ci statt npm install: nur so gelten die Versionen aus dem Lockfile.
RUN npm ci --omit=dev
# npm 10 legt die Fassungen von sharp fuer musl und wasm dazu; deps/ und src/ sind Quelltext des Treibers.
RUN rm -rf node_modules/@img/*linuxmusl* node_modules/@img/sharp-wasm32 node_modules/@emnapi \
      node_modules/better-sqlite3-multiple-ciphers/deps node_modules/better-sqlite3-multiple-ciphers/src

# ---- ffmpeg fuer die Proxys: liest alle Formate, schreibt nur H.264, AAC und MP4 ----
FROM node:22-bookworm-slim AS ffbuild
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential nasm pkg-config xz-utils \
      libx264-dev libva-dev libdrm-dev libdav1d-dev zlib1g-dev \
 && rm -rf /var/lib/apt/lists/*
# Eine neue Version: FFMPEG, die Pruefsumme von ffmpeg.org und THIRD-PARTY.md zusammen aendern.
ARG FFMPEG=9.0.2
ADD --checksum=sha256:8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e \
    https://ffmpeg.org/releases/ffmpeg-${FFMPEG}.tar.xz /src/
WORKDIR /src
RUN tar xf ffmpeg-${FFMPEG}.tar.xz && cd ffmpeg-${FFMPEG} \
 && ./configure --prefix=/opt/ff --disable-debug --disable-doc --disable-ffplay --disable-ffprobe \
      --disable-autodetect --enable-gpl --enable-libx264 --enable-libdav1d --enable-vaapi --enable-libdrm --enable-zlib \
      --disable-encoders --enable-encoder=libx264,h264_vaapi,aac \
      --disable-muxers --enable-muxer=mp4,mov,null \
      --disable-filters --enable-filter=scale,scale_vaapi,format,hwupload,null,anull,aresample,aformat,testsrc2 \
      --disable-devices --enable-indev=lavfi \
      --disable-protocols --enable-protocol=file,pipe,http,tcp \
 && make -j"$(nproc)" && make install && strip /opt/ff/bin/ffmpeg \
 && mkdir -p /opt/ff/doc && cp COPYING.GPLv2 COPYING.GPLv3 LICENSE.md /opt/ff/doc/

# ---- Laufzeit: ohne Uebersetzungswerkzeuge ----
FROM node:22-bookworm-slim
LABEL org.opencontainers.image.title="Kriterion" \
      org.opencontainers.image.source="https://github.com/fardem/kriterion" \
      org.opencontainers.image.licenses="MIT AND GPL-2.0-or-later AND LGPL-3.0-or-later"
WORKDIR /app
# Schrift fuer das Vorschaubild von Textdateien; ohne sie zeichnet sharp nur Kaesten.
# Den Treiber fuer Quick Sync gibt es bei Debian nur fuer amd64.
# npm und yarn aus dem Basis-Image braucht der Betrieb nicht.
RUN apt-get update \
 && apt-get install -y --no-install-recommends fonts-dejavu-core fontconfig-config libx264-164 libva2 libva-drm2 libdrm2 libdav1d6 \
 && if [ "$(dpkg --print-architecture)" = amd64 ]; then \
      apt-get install -y --no-install-recommends intel-media-va-driver; fi \
 && rm -rf /var/lib/apt/lists/* /usr/local/lib/node_modules /opt/yarn-* \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=ffbuild /opt/ff/bin/ffmpeg /usr/local/bin/ffmpeg
COPY --from=ffbuild /opt/ff/doc /usr/share/doc/ffmpeg
# XDG_CACHE_HOME: Fontconfig schreibt seinen Cache nach /tmp, auch in einem schreibgeschuetzten Container.
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data XDG_CACHE_HOME=/tmp
# Getrennt vom Quelltext: ein Update ohne neue Pakete laedt diese Schicht nicht noch einmal.
COPY --from=builder /app/node_modules ./node_modules
COPY . .
RUN mkdir -p /app/data
EXPOSE 3000
# Ohne diese Zeile weiss Docker nur, dass der Prozess laeuft -- nicht, ob er
# antwortet. /api/config antwortet vor der Anmeldung und verraet nichts ueber den Bestand.
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
