#!/usr/bin/env bash
# Erzeugt eine signierte, flache APT-Paketquelle aus den .deb-Dateien in einem Ordner.
# Behält die letzten 3 Versionen. Aufruf: scripts/build-apt-repo.sh <ordner>
# Benötigt: dpkg-scanpackages (dpkg-dev), apt-ftparchive (apt-utils), gpg mit importiertem Schlüssel.
# Copyright © 2026 Maximilian Baumbach. Alle Rechte vorbehalten.
set -euo pipefail
dir="${1:?Ordner angeben}"
cd "$dir"

# Nur die neuesten 3 Versionen behalten
ls -1 tuxlens_*_amd64.deb | sort -V | head -n -3 | xargs -r rm -f

dpkg-scanpackages --multiversion . /dev/null > Packages
gzip -9kf Packages
apt-ftparchive \
  -o APT::FTPArchive::Release::Origin="Tuxlens" \
  -o APT::FTPArchive::Release::Label="Tuxlens" \
  -o APT::FTPArchive::Release::Suite="stable" \
  -o APT::FTPArchive::Release::Architectures="amd64" \
  release . > Release

key="$(gpg --list-secret-keys --with-colons | awk -F: '/^sec/ {print $5; exit}')"
pass=(); [ -n "${GPG_PASSPHRASE:-}" ] && pass=(--pinentry-mode loopback --passphrase "$GPG_PASSPHRASE")
gpg --batch --yes "${pass[@]}" --default-key "$key" -abs -o Release.gpg Release
gpg --batch --yes "${pass[@]}" --default-key "$key" --clearsign -o InRelease Release
gpg --export "$key" > tuxlens.gpg   # öffentlicher Schlüssel zum Einbinden
echo "Paketquelle aktualisiert: $(grep -c '^Package:' Packages) Paket(e), Schlüssel $key"
