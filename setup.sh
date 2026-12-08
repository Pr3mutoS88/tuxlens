#!/usr/bin/env bash
# Tuxlens – Paketquelle einrichten und App installieren.
# Copyright © 2026 Maximilian Baumbach. Alle Rechte vorbehalten.
#
# Aufruf: sudo bash tuxlens-setup.sh
# Lädt den Signierschlüssel, prüft seinen Fingerprint, trägt die Paketquelle ein
# und installiert Tuxlens. Danach kommen Updates über die Aktualisierungsverwaltung.
set -euo pipefail

BASE="https://pr3mutos88.github.io/tuxlens/apt"
FPR="D9E5DE68011EA4A39EE8DB08957092A2B53EA8F7"
KEYRING=/usr/share/keyrings/tuxlens.gpg
LIST=/etc/apt/sources.list.d/tuxlens.list

if [ "$(id -u)" -ne 0 ]; then
  echo "Bitte mit sudo ausführen: sudo bash $0" >&2
  exit 1
fi
if [ "$(dpkg --print-architecture)" != "amd64" ]; then
  echo "Tuxlens gibt es nur für 64-Bit-PCs (amd64)." >&2
  exit 1
fi
for cmd in wget gpg; do
  command -v "$cmd" >/dev/null || apt-get install -y "$( [ "$cmd" = gpg ] && echo gnupg || echo "$cmd" )"
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export GNUPGHOME="$tmp/gnupg"
mkdir -m 700 "$GNUPGHOME"

echo "Lade Signierschlüssel …"
wget -qO "$tmp/key.gpg" "$BASE/tuxlens.gpg"

keys="$(gpg --batch --show-keys --with-colons "$tmp/key.gpg" | grep -c '^pub:' || true)"
got="$(gpg --batch --show-keys --with-colons "$tmp/key.gpg" | awk -F: '/^fpr:/ {print $10; exit}')"
if [ "$keys" != "1" ] || [ "$got" != "$FPR" ]; then
  echo "FEHLER: Der heruntergeladene Schlüssel stimmt nicht mit dem erwarteten Fingerprint überein." >&2
  echo "  erwartet: $FPR" >&2
  echo "  erhalten: ${got:-keiner}" >&2
  echo "Abbruch – es wurde nichts verändert." >&2
  exit 1
fi
echo "Schlüssel geprüft: $FPR"

install -m 0644 "$tmp/key.gpg" "$KEYRING"
echo "deb [arch=amd64 signed-by=$KEYRING] $BASE ./" > "$LIST"
chmod 0644 "$LIST"

echo "Aktualisiere Paketliste …"
apt-get update -o Dir::Etc::sourcelist="$LIST" -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0
echo "Installiere Tuxlens …"
apt-get install -y tuxlens

echo
echo "Fertig. Tuxlens ist installiert – Updates kommen ab jetzt über die Aktualisierungsverwaltung."
echo "Optional ganz ohne Klick: sudo mintupdate-automation upgrade enable"
