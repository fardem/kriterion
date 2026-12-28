#!/bin/sh
# Aufruf unter `unshare -m`: tmpfs auf /tmp wie im Docker-Container (sonst erzeugt Kriterion keine Proxys).
# $1 ist das Datenverzeichnis, das sichtbar bleibt, danach der Befehl.
set -e
KEEP="$1"; shift
HOLD=/run/kriterion-ux-oldtmp
mkdir -p "$HOLD"
mount --make-rprivate /
mount --bind /tmp "$HOLD"
mount -t tmpfs -o size=2g,mode=1777 tmpfs /tmp
case "$KEEP" in /tmp/*) mkdir -p "$KEEP"; mount --bind "$HOLD${KEEP#/tmp}" "$KEEP" ;; esac
umount -l "$HOLD"
exec "$@"
