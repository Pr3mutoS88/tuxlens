#!/bin/sh
# Startet Tuxlens im Flatpak; zypak stellt Chromiums Sandbox in Flatpak bereit.
exec zypak-wrapper /app/tuxlens/tuxlens "$@"
