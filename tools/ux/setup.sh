#!/bin/sh
# Einmal je Container, als root: Microsoft Edge, Roboto und Noto Color Emoji.
# Edge spielt H.264, das Chromium von Playwright nicht; die Schriften entsprechen Android.
set -e
if [ ! -x /opt/microsoft/msedge/msedge ]; then
  curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor --yes -o /usr/share/keyrings/microsoft-edge.gpg
  echo 'deb [arch=amd64 signed-by=/usr/share/keyrings/microsoft-edge.gpg] https://packages.microsoft.com/repos/edge stable main' \
    > /etc/apt/sources.list.d/microsoft-edge.list
fi
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq microsoft-edge-stable fonts-roboto fonts-noto-color-emoji >/dev/null
cat > /etc/fonts/local.conf <<'XML'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <alias><family>sans-serif</family><prefer><family>Roboto</family><family>Noto Color Emoji</family></prefer></alias>
  <alias><family>system-ui</family><prefer><family>Roboto</family><family>Noto Color Emoji</family></prefer></alias>
  <alias><family>emoji</family><prefer><family>Noto Color Emoji</family></prefer></alias>
</fontconfig>
XML
fc-cache -f >/dev/null
/opt/microsoft/msedge/msedge --version
