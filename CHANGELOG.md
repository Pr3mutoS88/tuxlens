# Changelog

## 1.0.7 – 2026-12-28

- The AppImage is discontinued; Tuxlens is available as `.deb`, best through the package repository
- Notices for third-party components (Electron, Chromium) are included in the package
- Uniform copyright notice: the published program may be used for private purposes

## 1.0.6 – 2026-12-28

- Security update: Electron 45.6.1 → 45.8.2 (Chromium 156.0.8078.159)
- Flatpak: runtime 25.08 replaces 24.08, which no longer receives security updates

## 1.0.5 – 2026-12-17

- Narrow windows: Instagram's floating messages button no longer covers the comment field (emoji and send buttons)
- Thin scrollbars without arrow buttons, so comments no longer overflow sideways

## 1.0.4 – 2026-12-08

- Sign-in no longer hangs at the passkey step: Electron has no passkey support on Linux, so Tuxlens now reports passkeys as unavailable and Instagram offers password, SMS or authenticator app instead

## 1.0.3 – 2026-12-08

- No open-source license any more: all rights reserved (see COPYRIGHT)

## 1.0.2 – 2026-12-07

- Automatic updates through the project's own signed APT repository
- Product page with one-command setup that verifies the signing key fingerprint
- Update notice points to the official repository

## 1.0.1 – 2026-12-07

- Security update: Electron 45.3.0 → 45.6.1 (Chromium 156.0.8078.129)
- Updated build tools
- AppStream metadata for software centers

## 1.0.0 – 2026-11-12

- First release under the name Tuxlens (formerly InstaDesk); login, settings and autostart are taken over automatically
- Encrypted login via the system keyring, debug and remote access blocked in the package
- Notification filters, quiet hours, pause, messenger mode, focus mode, multiple accounts
- English and German user interface
