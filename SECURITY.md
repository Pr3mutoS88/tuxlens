# Security policy

## Supported versions

Only the latest release receives security updates. Installations from the APT repository
update automatically through the Update Manager.

## Reporting a vulnerability

Please do **not** open a public issue for security problems.
Use GitHub's private reporting instead: [Report a vulnerability](https://github.com/Pr3mutoS88/tuxlens/security/advisories/new).

Please include the Tuxlens version (*Settings*, top of the window) and, if helpful, the output of
*Settings → System → Copy diagnostics*. The diagnostics contain no account names, message content
or login data.

## What Tuxlens protects

- Login cookies are encrypted with a key from the system keyring; no password is stored.
- Remote debugging, `--inspect`, `ELECTRON_RUN_AS_NODE` and `NODE_OPTIONS` are disabled in the package.
- Instagram runs sandboxed without Node.js access and with a minimal set of permissions.
- Packages in the APT repository are signed; the setup script verifies the key fingerprint
  `D9E5 DE68 011E A4A3 9EE8 DB08 9570 92A2 B53E A8F7`.
