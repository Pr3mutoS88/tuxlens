#!/usr/bin/env bash
# Erzeugt Produktseite und Einrichtungsskript im GitHub-Pages-Ordner.
# Aufruf: scripts/build-site.sh <pages-ordner> <basis-url> <repo-url> <version>
# Erwartet <pages-ordner>/apt/tuxlens.gpg (öffentlicher Schlüssel der Paketquelle).
# Copyright © 2026 Maximilian Baumbach. Alle Rechte vorbehalten.
set -euo pipefail
out="${1:?Pages-Ordner}"; base="${2:?Basis-URL}"; repo="${3:?Repo-URL}"; version="${4:?Version}"
here="$(cd "$(dirname "$0")/.." && pwd)"

export GNUPGHOME="$(mktemp -d)"
trap 'rm -rf "$GNUPGHOME"' EXIT
fpr="$(gpg --batch --show-keys --with-colons "$out/apt/tuxlens.gpg" | awk -F: '/^fpr:/ {print $10; exit}')"
[ -n "$fpr" ] || { echo "Kein Schlüssel in $out/apt/tuxlens.gpg" >&2; exit 1; }
fpr_pretty="$(echo "$fpr" | sed 's/.\{4\}/& /g; s/ $//')"

mkdir -p "$out/img"
cp "$here"/site/img/* "$out/img/"

render() {
  sed -e "s|@BASE_URL@|$base|g" -e "s|@REPO_URL@|$repo|g" -e "s|@VERSION@|$version|g" -e "s|@FINGERPRINT@|$1|g" "$2"
}
render "$fpr_pretty" "$here/site/index.template.html" > "$out/index.html"
mkdir -p "$out/en"
render "$fpr_pretty" "$here/site/en/index.template.html" > "$out/en/index.html"
render "$fpr" "$here/scripts/setup-apt-template.sh" > "$out/setup.sh"
chmod 0644 "$out/index.html" "$out/en/index.html" "$out/setup.sh"
touch "$out/.nojekyll"

if grep -q '@[A-Z_]*@' "$out/index.html" "$out/en/index.html" "$out/setup.sh"; then
  echo "Nicht ersetzte Platzhalter gefunden" >&2; exit 1
fi
echo "Produktseite erzeugt: Version $version, Schlüssel $fpr"
