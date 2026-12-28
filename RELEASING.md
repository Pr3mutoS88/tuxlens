# Releasing Tuxlens

## Publish a new version

1. Check for updates: `npm outdated` and `npm audit`. Raise Electron within the current major
   version (Electron only supports the latest three major versions).
2. Run `npm test`.
3. Bump `version` in `package.json`, add a `<release>` entry to
   `flatpak/io.github.tuxlens.Tuxlens.metainfo.xml` and a section to `CHANGELOG.md`.
4. Commit and push to `main`.

The **Release** workflow notices the new version and then:

- runs the tests, builds the .deb and AppImage, and verifies the Electron fuses in the package,
- creates the GitHub release and the `v<version>` tag,
- rebuilds the signed APT repository and the product page on the `gh-pages` branch.

Pushing the same version again does nothing. Changes to `site/`, `scripts/build-site.sh` or
`scripts/setup-apt-template.sh` update the product page without a new release (**Produktseite** workflow).

## One-time repository setup

- Secrets (*Settings → Secrets and variables → Actions*):
  `APT_GPG_PRIVATE_KEY` (ASCII-armored private signing key) and `APT_GPG_PASSPHRASE`.
- GitHub Pages from branch `gh-pages`, folder `/` (*Settings → Pages*).

Signing key fingerprint: `D9E5 DE68 011E A4A3 9EE8 DB08 9570 92A2 B53E A8F7` (RSA 4096, valid until 2031-12-06).
Keep an offline backup of the private key. If it is lost, every computer has to import a new key.

## Dependency updates

A weekly check prepares a pull request with new versions of Electron and the build tools. Merging a pull request
with a new `version` publishes the release.
