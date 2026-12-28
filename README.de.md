# Tuxlens

Inoffizieller Desktop-Client für Instagram unter Linux, gebaut mit Electron.

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten · [English](README.md) · [Änderungen](CHANGELOG.md) · [Neueste Version](https://github.com/Pr3mutoS88/tuxlens/releases/latest)

**[Produktseite & Installation](https://pr3mutos88.github.io/tuxlens/)**

![Tuxlens auf dem Linux-Desktop: Willkommensfenster, eine Systembenachrichtigung zu einer neuen Direktnachricht und das Tray-Symbol mit drei ungelesenen Meldungen](docs/banner-de.png)

> **Hinweis:** Dies ist ein unabhängiges, inoffizielles Projekt. Es ist nicht mit Meta Platforms, Inc.
> oder Instagram verbunden und wird von ihnen weder unterstützt noch gesponsert. „Instagram“ ist eine Marke
> der Meta Platforms, Inc. Die App zeigt nur die normale Instagram-Website (instagram.com) in einem eigenen
> Fenster an. Sie nutzt keine privaten Schnittstellen, sammelt keine Daten und automatisiert keine Aktionen.

Die Oberfläche gibt es auf Deutsch und Englisch.

## Funktionen

- **Systembenachrichtigungen:** Direktnachrichten, Kommentare, Likes und neue Follower als echte
  Desktop-Meldungen mit Profilbild. Ein Klick öffnet den passenden Chat.
- **Filter:** jede Art von Meldung einzeln an- oder abschaltbar, Nachrichtentext verbergen, Ton aus.
- **Ruhezeiten und Pause:** nachts keine Meldungen (z. B. 22–7 Uhr) oder im Tray pausieren –
  30 Minuten bis „bis morgen 8:00“.
- **Tray-App mit Zähler:** Schließen versteckt nur das Fenster; das Panel-Symbol zeigt ungelesene Meldungen.
- **Messenger-Modus** (`Strg+M`): schmales Chat-Fenster am Bildschirmrand, auf Wunsch immer im Vordergrund.
- **Fokus-Modus:** blendet Reels und Entdecken aus, nur Feed und Nachrichten bleiben.
- **Mehrere Konten:** getrennte Sitzungen, im Tray umschaltbar; inaktive Konten können schlafen und sparen Speicher.
- **Globales Tastenkürzel** (`Super+I`, änderbar) blendet die App von überall ein und aus.
- **Rechtsklick-Menü** mit Rechtschreibvorschlägen (Deutsch und Englisch), Kopieren/Einfügen, Link- und Bild-Aktionen.
- **Robust:** Speicher-Wächter, Offline-Seite mit automatischem Neuversuch, Absturz-Erholung, Protokoll zur Fehlersuche.

| Benachrichtigungen | Datenschutz |
|---|---|
| ![Einstellungen: Benachrichtigungen nach Art, Nachrichtentext, Ton und Ruhezeiten](site/img/einstellungen.png) | ![Datenschutz-Einstellungen: Anmeldedaten verschlüsselt, Rechtschreibprüfung, Entwicklerwerkzeuge gesperrt, alle lokalen Daten löschen](site/img/datenschutz.png) |

## Installieren

Für Linux Mint, Ubuntu und Debian (64 Bit). Einmal pro Rechner im Terminal:

```bash
wget -qO /tmp/tuxlens-setup.sh https://pr3mutos88.github.io/tuxlens/setup.sh
sudo bash /tmp/tuxlens-setup.sh
```

Das Skript prüft den Signierschlüssel anhand seines Fingerprints, bindet die Paketquelle ein und
installiert Tuxlens. Neue Versionen kommen danach über die Aktualisierungsverwaltung. Ganz ohne Klick:

```bash
sudo mintupdate-automation upgrade enable
```

Danach Tuxlens öffnen, im Fenster bei Instagram anmelden und in Instagram unter
*Einstellungen → Benachrichtigungen* die Browser-Benachrichtigungen aktivieren.

Fingerprint des Signierschlüssels: `D9E5 DE68 011E A4A3 9EE8 DB08 9570 92A2 B53E A8F7`

Einzelpakete (.deb) gibt es unter [Releases](https://github.com/Pr3mutoS88/tuxlens/releases) –
so installiert gibt es keine automatischen Updates. Umstieg von **InstaDesk** (früherer Name): Tuxlens ersetzt
es automatisch und übernimmt Anmeldung, Einstellungen und Autostart.

## Datenschutz und Sicherheit

Deine Anmeldung verlässt den Rechner nicht.

| Schutz | Umsetzung |
|---|---|
| Verschlüsselte Anmeldung | Cookies werden mit einem Schlüssel aus dem System-Schlüsselbund (GNOME-Schlüsselbund / KWallet) verschlüsselt. Ein Passwort wird nie gespeichert. |
| Keine Telemetrie | Keine Absturzberichte, keine Statistiken. Verbindungen nur zu Instagram/Meta, optional GitHub (Update-Hinweis) und einmalig zum Wörterbuch-Download der Rechtschreibprüfung. |
| Kein Fernzugriff | `--remote-debugging-port`, `--inspect`, `ELECTRON_RUN_AS_NODE` und `NODE_OPTIONS` sind im Paket abgeschaltet (Electron-Fuses). |
| Abgeschottet | Instagram läuft in einer Sandbox ohne Node.js-Zugriff; Berechtigungen nur für Benachrichtigungen, Mikrofon/Kamera, Vollbild und Zwischenablage – und nur für instagram.com. |
| Kein Link-Tracking | Externe Links öffnen ohne Instagrams Weiterleitung über `l.instagram.com`. |
| Private Dateien | `~/.config/Tuxlens` ist nur für dich lesbar; Protokolle enthalten keine Nachrichten, Cookies oder vollständigen Adressen. |
| Löschen heißt löschen | „Konto entfernen“ und „Alle lokalen Daten löschen“ entfernen die Sitzungsordner restlos. |
| Signierte Updates | apt nimmt nur Pakete mit der Signatur dieses Projekts an. |

Ohne Schlüsselbund (z. B. auf minimalen Desktops) sind die Anmeldedaten nur schwach geschützt; Tuxlens
warnt dann im Willkommensbildschirm und in den Einstellungen. Sicherheitslücken bitte wie in
[SECURITY.md](SECURITY.md) beschrieben melden.

## Tastenkürzel

| Kürzel | Aktion |
|---|---|
| `Super+I` | Tuxlens ein-/ausblenden (global, änderbar) |
| `Strg+1` … `Strg+4` | Feed, Direktnachrichten, Entdecken, Profil |
| `Strg+M` | Messenger-Modus an/aus |
| `Strg+,` | Einstellungen |
| `Strg+Plus` / `Strg+Minus` / `Strg+0` | Zoom |
| `Strg+R` | Neu laden |
| `Strg+Q` | Beenden |

Startparameter: `--hidden` (versteckt im Tray), `--inbox` (Direktnachrichten), `--settings` (Einstellungen).

## Entwicklung

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
npm start
npm test           # Tests: Filter, Ruhezeiten, Einstellungen, Datenschutz-Funktionen, Übernahme
npm run build:deb  # .deb bauen (außerdem: build)
```

Releases, Paketquelle und Produktseite baut GitHub Actions automatisch – siehe [RELEASING.md](RELEASING.md).

<details>
<summary>Projektstruktur</summary>

```
src/main.js            Hauptprozess: verbindet alle Teile, Einstellungs-IPC, Hotkey, Updates
src/migrate.js         Übernahme von InstaDesk (Datenordner, Schlüsselbund-Name)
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
site/                  Produktseite (Vorlagen DE/EN und Bilder)
docs/                  Titelbilder für die READMEs
test/                  automatische Tests (npm test)
scripts/               Paketquelle, Produktseite und Einrichtungsskript erzeugen
.github/workflows/     CI, Release, Produktseite
assets/                Symbole (App, Tray mit Zählern)
flatpak/               Flatpak-Manifest, Desktop-Datei, Metainfo
```

</details>

## Urheberrecht

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten – siehe [COPYRIGHT](COPYRIGHT).

Eigentümer und Ersteller von Programm, Skripten, Produktseite und Grafiken ist Maximilian Baumbach. Das veröffentlichte Programm darf zum privaten Gebrauch genutzt werden. Der Quellcode ist zur Ansicht veröffentlicht; eine weitergehende Lizenz wird nicht erteilt. Vervielfältigung, Weitergabe oder Veränderung – auch auszugsweise – nur mit schriftlicher Zustimmung des Eigentümers.

Für enthaltene Bausteine Dritter gelten deren eigene Lizenzen, siehe [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
