# Tuxlens

Inoffizieller Desktop-Client für Instagram unter Linux auf Basis von Electron.
Zeigt instagram.com in einem eigenen Fenster, meldet Neues als Systembenachrichtigung und läuft im Tray weiter.

> Kein offizielles Produkt von Instagram oder Meta. Die App zeigt nur die offizielle Website an; sie speichert keine Zugangsdaten, nur die Sitzungs-Cookies.

## Installieren (.deb)

```bash
sudo apt install ~/Downloads/tuxlens_1.0.1_amd64.deb
```

Danach erscheint „Tuxlens“ im App-Menü. Ein Rechtsklick auf den Menüeintrag bietet zusätzlich
„Direktnachrichten“ und „Einstellungen“. Deinstallieren: `sudo apt remove tuxlens`.

## Umstieg von InstaDesk

Tuxlens ist der neue Name von InstaDesk. Beim ersten Start übernimmt Tuxlens Anmeldung, Einstellungen, Fenstergrößen
und Autostart automatisch – ohne erneutes Einloggen. Das Tuxlens-Paket ersetzt InstaDesk bei der Installation.

1. InstaDesk über das Tray-Menü beenden (*Beenden*).
2. `sudo apt install ~/Downloads/tuxlens_1.0.1_amd64.deb`
3. Tuxlens starten.

Technischer Hintergrund: Die Anmeldung ist mit einem Schlüssel aus dem Schlüsselbund verschlüsselt, der unter dem
App-Namen abgelegt ist. Übernommene Installationen nutzen deshalb intern weiter den Eintrag „InstaDesk Safe Storage“
(vermerkt in `~/.config/Tuxlens/.keyring-name`); Neuinstallationen verwenden „Tuxlens Safe Storage“.

## Datenschutz und Sicherheit

Tuxlens ist so gebaut, dass deine Anmeldedaten den Rechner nicht verlassen und lokal geschützt sind.

| Schutz | Umsetzung |
| --- | --- |
| Anmelde-Cookies verschlüsselt | Electron-Fuse `EnableCookieEncryption`; Schlüssel liegt im GNOME-Schlüsselbund bzw. KWallet. Cookies aus älteren Versionen werden beim ersten Start einmalig verschlüsselt neu geschrieben. |
| Kein Passwort gespeichert | Electron hat keinen Passwort-Manager; gespeichert wird nur die Sitzung. |
| Datenordner privat | `~/.config/Tuxlens` mit Rechten 700, eigene Dateien 600. |
| Keine Fernsteuerung | Start mit `--remote-debugging-port`, `--inspect` u. Ä. wird im installierten Paket abgelehnt; `ELECTRON_RUN_AS_NODE` und `NODE_OPTIONS` sind per Fuse deaktiviert. |
| Manipulationsschutz | Fuses `OnlyLoadAppFromAsar` und `EnableEmbeddedAsarIntegrityValidation`; Datei-Protokoll ohne Sonderrechte, eigene Seiten über `tuxlens://`. |
| Strikte Trennung | Instagram-Seite ohne Node-Zugriff (Sandbox, Context Isolation); nur drei geprüfte Funktionen für Benachrichtigungen. Jedes Konto hat eine eigene Sitzung. |
| Berechtigungen | Nur Benachrichtigungen, Mikrofon/Kamera, Vollbild und Zwischenablage – und nur für instagram.com. Keine USB-/Seriell-Geräte, keine Bildschirmfreigabe. |
| Kein Tracking über Links | Externe Links werden ohne Instagram-Weiterleitung (`l.instagram.com`) geöffnet und kopiert. |
| Keine Telemetrie | Keine Absturzberichte, keine Statistiken. Verbindungen nur zu Instagram/Meta, optional GitHub (Update-Hinweis) und einmalig zum Wörterbuch-Download der Rechtschreibprüfung (abschaltbar). |
| Protokolle ohne Inhalte | Nur technische Ereignisse; URLs ohne Parameter, keine Cookies, keine Nachrichtentexte. |
| Diagnose ohne Personenbezug | „Diagnose kopieren“ enthält keine Kontonamen, Inhalte oder Anmeldedaten. |
| Löschen heißt löschen | „Konto entfernen“ und „Alle lokalen Daten löschen“ entfernen die Sitzungsordner restlos von der Platte. |
| Entwicklerwerkzeuge | standardmäßig gesperrt, nur über die Einstellungen freischaltbar. |

**Wichtig:** Ohne Schlüsselbund (z. B. minimale Desktops) kann Chromium die Cookies nur schwach verschlüsseln.
Tuxlens warnt dann im Willkommensbildschirm und in den Einstellungen. Unter Linux Mint, Ubuntu, Fedora und KDE ist
ein Schlüsselbund vorhanden.

## Funktionen

### Fenster und Bedienung
- Eigenes Fenster, Login bleibt dauerhaft erhalten
- Fenster merkt sich Größe, Position, Maximiert und Zoom (Startgröße 1280 × 900, höchstens 90 % des Bildschirms)
- **Rechtsklick-Menü** mit Rechtschreibvorschlägen (Deutsch und Englisch), Ausschneiden/Kopieren/Einfügen,
  Link öffnen/kopieren, Bild kopieren/speichern, Websuche für markierten Text, Zurück/Vor/Neu laden
- Externe Links öffnen im Standardbrowser, Anmeldung über Facebook bleibt in der App
- **Messenger-Modus** (Strg+M oder Tray): schmales Fenster am rechten Rand, direkt in den Direktnachrichten,
  auf Wunsch immer im Vordergrund
- **Fokus-Modus** (Tray oder Einstellungen): blendet Reels und Entdecken aus und sperrt diese Bereiche
- **Erscheinungsbild** hell, dunkel oder wie System (Instagram muss unter *Einstellungen → Erscheinungsbild* auf „Automatisch“ stehen)

### Benachrichtigungen
- Systembenachrichtigungen mit Profilbild des Absenders; Klick öffnet den passenden Chat
- **Filter nach Art**: Direktnachrichten, Kommentare/Erwähnungen, Likes, Follower, Sonstige
  (die Zuordnung erfolgt anhand des Meldungstexts und kann in Einzelfällen danebenliegen)
- Nachrichtentext ausblendbar („Neue Nachricht“), Ton abschaltbar
- **Ruhezeiten**, z. B. 22:00–07:00 Uhr, auch über Mitternacht
- **Pausieren** im Tray: 30 Minuten, 1 Stunde, 4 Stunden oder bis morgen 8:00
- Sammelmeldung „n neue Aktivitäten“, falls Instagram selbst keine Meldung schickt

### Tray
- **Zähler direkt im Symbol** (1–9, ab 10 „9+“); graues Symbol mit Pause-Zeichen bei Pause oder Ruhezeit
- Menü: Öffnen, Direktnachrichten, Messenger-Modus, Konten, Pausieren, Fokus-Modus, Erscheinungsbild,
  Einstellungen, Konto hinzufügen, Update-Hinweis, Über, Beenden

### Mehrere Konten
- Jedes Konto hat eine eigene, getrennte Sitzung und ein eigenes Fenster
- Umschalten im Tray; Benachrichtigungen tragen den Kontonamen
- Hinzufügen, Umbenennen und Entfernen in den Einstellungen (Entfernen löscht die lokalen Anmeldedaten)
- Alle Konten laufen im Hintergrund mit, damit Meldungen ankommen – jedes Konto braucht dafür eigenen Arbeitsspeicher

### Stabilität
- **Speicher-Wächter:** Instagram wächst über Tage im Speicher; ab 1,5 GB wird ein verstecktes Fenster unbemerkt neu geladen
- **Schlafmodus** (optional): inaktive Konten geben nach 15 Minuten ihren Speicher komplett frei und prüfen alle 10 Minuten kurz auf Neues
- **Offline-Seite** mit Countdown und „Jetzt versuchen“, Wartezeit wächst bis 2 Minuten
- **Protokoll** unter `~/.config/Tuxlens/logs/` (rotiert bei 1 MB), „Diagnose kopieren“ für Fehlerberichte

### System
- **Willkommensbildschirm** beim ersten Start
- **Sprache** Deutsch oder Englisch (automatisch nach Systemsprache)
- **Einstellungen exportieren, importieren, zurücksetzen** – nur Einstellungen, niemals Anmeldedaten
- **Download-Meldung** nach „Bild speichern“, Klick zeigt die Datei im Ordner
- **Globales Tastenkürzel** (Standard: Super+I) blendet Tuxlens von überall ein und aus; in den Einstellungen änderbar
- Autostart beim Anmelden (startet versteckt im Tray)
- **Update-Hinweis**: Ist in den Einstellungen ein GitHub-Repository eingetragen, prüft die App täglich auf neue
  Releases und meldet sich. Installiert wird nichts automatisch.
- Kein Netz beim Start: erneute Versuche nach 5, 10, 20 … bis 120 Sekunden

### Tastenkürzel im Fenster

| Kürzel | Aktion |
| --- | --- |
| Strg+1 / 2 / 3 / 4 | Feed / Direktnachrichten / Entdecken / Profil |
| Strg+M | Messenger-Modus an/aus |
| Strg+, | Einstellungen |
| Strg+Plus / Minus / 0 | Zoom größer / kleiner / zurücksetzen |
| Strg+R | Neu laden |
| Strg+H | Über Tuxlens |
| Strg+Umschalt+I | Entwicklerwerkzeuge |
| Strg+Q | Beenden |

### Startparameter

| Parameter | Wirkung |
| --- | --- |
| `--hidden` | startet versteckt im Tray (für Autostart) |
| `--inbox` | öffnet die Direktnachrichten |
| `--settings` | öffnet die Einstellungen |

Im installierten Paket werden Debug-Parameter (`--remote-debugging-port`, `--inspect` …) aus Sicherheitsgründen abgelehnt.

## Entwicklung

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
npm start
npm test        # Tests der Kernlogik (Filter, Ruhezeiten, Einstellungen, Datenschutz-Funktionen)
```

Daten liegen unter `~/.config/Tuxlens/` (`settings.json`, `window-state*.json`, Sitzungen unter `Partitions/`).

## Pakete bauen

```bash
npm run build:deb        # .deb
npm run build:appimage   # AppImage
npm run build            # .deb und AppImage
npm run build:flatpak    # Flatpak (benötigt flatpak-builder und die Flathub-Runtimes)
```

Für das Flatpak einmalig:

```bash
flatpak install flathub org.freedesktop.Platform//24.08 org.freedesktop.Sdk//24.08 org.electronjs.Electron2.BaseApp//24.08
```

Im Flatpak funktioniert der Autostart-Schalter der App noch nicht (dafür ist das Hintergrund-Portal nötig);
stattdessen Tuxlens in den Startprogrammen des Systems eintragen.


## Automatische Updates auf allen PCs

Produktseite: https://pr3mutos88.github.io/tuxlens/

Einmal pro PC im Terminal – das Skript prüft den Fingerprint des Signierschlüssels, bindet die Paketquelle ein und installiert Tuxlens:

```bash
wget -qO /tmp/tuxlens-setup.sh https://pr3mutos88.github.io/tuxlens/setup.sh
sudo bash /tmp/tuxlens-setup.sh
```

Danach erscheinen Updates in der Aktualisierungsverwaltung. Ganz ohne Klick: `sudo mintupdate-automation upgrade enable`.

Fingerprint des Signierschlüssels: `D9E5 DE68 011E A4A3 9EE8 DB08 9570 92A2 B53E A8F7`

## Neue Version veröffentlichen

1. Version in `package.json` und Release-Eintrag in `flatpak/io.github.tuxlens.Tuxlens.metainfo.xml` erhöhen.
2. Committen und auf `main` hochladen.
3. GitHub Actions erkennt die neue Version, testet, baut .deb und AppImage, prüft die Sicherheitsschalter,
   erstellt Release und Tag und aktualisiert die Paketquelle (Branch `gh-pages`). Gleiche Version = kein neues Release.

Einmalige Einrichtung im Repository:
- Signierschlüssel als Secrets `APT_GPG_PRIVATE_KEY` und `APT_GPG_PASSPHRASE` (*Settings → Secrets and variables → Actions*)
- GitHub Pages aus Branch `gh-pages` (*Settings → Pages*)

## Updates der Abhängigkeiten

`renovate.json` sorgt dafür, dass Renovate automatisch einen Pull Request öffnet, sobald eine neue
Electron-Version erscheint. Electron unterstützt nur die letzten drei Hauptversionen, deshalb sollten
diese Updates zeitnah übernommen werden.

## Projektstruktur

```
src/main.js            Hauptprozess: verbindet alle Teile, Einstellungs-IPC, Hotkey, Updates
src/privacy.js         Datenschutz: Verschlüsselung, Debug-Sperre, Cookie-Migration, Löschen
src/protocol.js        internes Protokoll tuxlens:// für eigene Seiten
src/logger.js          Protokolldatei mit Schwärzung
src/i18n.js            Texte Deutsch/Englisch
src/account-window.js  ein Fenster pro Konto: Navigation, Zoom, Messenger- und Fokus-Modus
src/notifications.js   Benachrichtigungen: Typ-Erkennung, Filter, Pause, Ruhezeiten
src/tray.js            Tray-Symbol mit Zähler und Menü
src/contextmenu.js     Rechtsklick-Menü
src/settings.js        Einstellungsspeicher mit Prüfung aller Werte
src/updates.js         Update-Prüfung über GitHub Releases
src/util.js            gemeinsame Hilfsfunktionen
src/preload.js         Brücke zwischen Instagram-Seite und App (Notification-Hülle)
src/ui/                Einstellungen, Willkommen, Offline-Seite
site/                  Produktseite (Vorlage und Bilder), erzeugt von scripts/build-site.sh
test/                  automatische Tests (npm test)
scripts/               APT-Paketquelle bauen
.github/workflows/     CI und Release-Automatisierung
assets/                Symbole (App, Tray mit Zählern)
flatpak/               Flatpak-Manifest, Desktop-Datei, Metainfo
```

## Lizenz

Copyright © 2026 Maximilian Baumbach. Veröffentlicht unter der MIT-Lizenz, siehe `LICENSE`.
