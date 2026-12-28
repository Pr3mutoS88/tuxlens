# Tuxlens

An unofficial desktop client for Instagram on Linux, built with Electron.

© 2026 Maximilian Baumbach · All rights reserved · [Deutsch](README.de.md) · [Changelog](CHANGELOG.md) · [Latest release](https://github.com/Pr3mutoS88/tuxlens/releases/latest)

**[Product page & installation](https://pr3mutos88.github.io/tuxlens/en/)**

![Tuxlens on the Linux desktop: welcome window, a system notification for a new direct message and the tray icon with three unread items](docs/banner-en.png)

> **Disclaimer:** This is an independent, unofficial project. It is not affiliated with,
> endorsed by, or sponsored by Meta Platforms, Inc. or Instagram. "Instagram" is a trademark
> of Meta Platforms, Inc. The app simply displays the regular Instagram website
> (instagram.com) in its own window. It does not use private APIs, scrape data, or automate
> any actions.

The user interface is available in English and German.

## Features

- **System notifications:** direct messages, comments, likes and new followers as real desktop
  notifications with the sender's profile picture. Clicking one opens the right chat.
- **Notification filters:** turn each type on or off, hide message text, mute the sound.
- **Quiet hours and pause:** no notifications at night (e.g. 10 pm–7 am), or pause for 30 minutes
  up to "until tomorrow 8:00" from the tray.
- **Tray app with unread count:** closing hides the window; the panel icon shows unread items.
- **Messenger mode** (`Ctrl+M`): a narrow chat window at the edge of the screen, optionally always on top.
- **Focus mode:** hides Reels and Explore so only your feed and messages remain.
- **Multiple accounts:** separate sessions, switchable from the tray; inactive accounts can sleep to save memory.
- **Global shortcut** (`Super+I`, configurable) to show or hide the app from anywhere.
- **Right-click menu** with spell-check suggestions (English and German), copy/paste, link and image actions.
- **Robust:** memory watchdog, offline page with automatic reconnect, crash recovery, log file for troubleshooting.

| Notification settings | Privacy settings |
|---|---|
| ![Settings: notifications by type, message text, sound and quiet hours](site/img/settings-en.png) | ![Privacy settings: login encrypted, spell checking, developer tools blocked, delete all local data](site/img/privacy-en.png) |

## Installation

For Linux Mint, Ubuntu and Debian (64-bit). Run once per computer:

```bash
wget -qO /tmp/tuxlens-setup.sh https://pr3mutos88.github.io/tuxlens/setup.sh
sudo bash /tmp/tuxlens-setup.sh
```

The script verifies the signing key by its fingerprint, adds the package repository and installs
Tuxlens. New versions then arrive through the Update Manager. For fully automatic updates:

```bash
sudo mintupdate-automation upgrade enable
```

Then open Tuxlens, sign in to Instagram in its window, and enable browser notifications in
Instagram under *Settings → Notifications*.

Signing key fingerprint: `D9E5 DE68 011E A4A3 9EE8 DB08 9570 92A2 B53E A8F7`

Single packages (.deb) are available on the [releases page](https://github.com/Pr3mutoS88/tuxlens/releases);
installed that way there are no automatic updates. Coming from **InstaDesk** (the former name)? Tuxlens replaces it
automatically and keeps your login and settings.

## Privacy and security

Your login never leaves your computer.

| Protection | How |
|---|---|
| Encrypted login | Cookies are encrypted with a key from the system keyring (GNOME Keyring / KWallet). No password is ever stored. |
| No telemetry | No crash reports, no statistics. Connections go only to Instagram/Meta, optionally GitHub (update check) and once to the spell-check dictionary download. |
| No remote access | `--remote-debugging-port`, `--inspect`, `ELECTRON_RUN_AS_NODE` and `NODE_OPTIONS` are disabled in the package (Electron fuses). |
| Isolated | Instagram runs sandboxed without Node.js access; permissions only for notifications, microphone/camera, fullscreen and clipboard – and only for instagram.com. |
| No link tracking | External links open without Instagram's `l.instagram.com` redirect. |
| Private files | `~/.config/Tuxlens` is readable only by you; logs contain no message content, cookies or full URLs. |
| Delete means delete | "Remove account" and "Delete all local data" wipe the session folders from disk. |
| Signed updates | apt only accepts packages signed with this project's key. |

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Super+I` | Show or hide Tuxlens (global, configurable) |
| `Ctrl+1` … `Ctrl+4` | Feed, direct messages, Explore, profile |
| `Ctrl+M` | Toggle messenger mode |
| `Ctrl+,` | Settings |
| `Ctrl+Plus` / `Ctrl+Minus` / `Ctrl+0` | Zoom |
| `Ctrl+R` | Reload |
| `Ctrl+Q` | Quit |

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm start
npm test           # unit tests for filters, quiet hours, settings, privacy functions, migration
npm run build:deb  # build a .deb (also: build)
```

Releases, the APT repository and the product page are built automatically by GitHub Actions –
see [RELEASING.md](RELEASING.md).

## Copyright

© 2026 Maximilian Baumbach · All rights reserved – see [COPYRIGHT](COPYRIGHT).

Maximilian Baumbach is the owner and author of the program, scripts, product page and graphics. The published program may be used for private purposes. The source code is published for viewing only; no further license is granted. Copying, redistributing or modifying it, even in part, requires the owner's written permission.

Third-party components are covered by their own licenses, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
