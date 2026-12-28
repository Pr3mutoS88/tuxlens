'use strict';

// Erzeugt THIRD-PARTY-NOTICES.md aus den Dateien, die wirklich mitgeliefert werden. electron-builder ruft das bei jedem
// Paketbau auf (build.afterPack in package.json): Die Datei liegt danach neben dem Programm und im Projektordner.
// © 2026 Maximilian Baumbach

const fs = require('fs');
const path = require('path');

const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim();

function erzeugen(ordner, name, version) {
  const electron = fs.readFileSync(path.join(ordner, 'LICENSE.electron.txt'), 'utf8').replace(/\r\n/g, '\n').trim();
  const chromium = fs.readFileSync(path.join(ordner, 'LICENSES.chromium.html'), 'utf8');
  const bausteine = chromium.split('<div class="product">').slice(1)
    .map((b) => ({ titel: text((b.match(/class="title">([\s\S]*?)</) || [])[1] || ''), lgpl: /Lesser General Public|LGPL/.test(b) }))
    .filter((b) => b.titel);
  if (bausteine.length < 100) throw new Error(`LICENSES.chromium.html: nur ${bausteine.length} Bausteine erkannt`);
  const liste = (l) => [...new Set(l.map((b) => b.titel))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), 'en')).join(', ');
  return `# Hinweise zu Bausteinen Dritter

${name} enthält die folgenden Bausteine Dritter. Für sie gelten ausschließlich deren eigene Lizenzen; der Urheberhinweis von ${name} erstreckt sich nicht auf sie. Für ${name} selbst wird dadurch keine Lizenz erteilt.

| Baustein | Version | Lizenz | Lizenztext |
|---|---|---|---|
| Electron | ${version} | MIT | unten, im Paket \`LICENSE.electron.txt\` |
| Chromium und dessen Bausteine (u. a. ffmpeg, Node.js, ICU) | mit Electron ${version} | verschiedene, u. a. BSD, MIT, Apache-2.0, MPL-2.0, LGPL-2.1 | im Paket \`LICENSES.chromium.html\` |

## Electron

Quelle: https://www.electronjs.org

\`\`\`
${electron}
\`\`\`

## Chromium (in Electron)

Electron enthält Chromium mit ${bausteine.length} Bausteinen. Die vollständigen Copyright-Vermerke und Lizenztexte liegen in der Datei \`LICENSES.chromium.html\` neben dem Programm.

In den Lizenztexten folgender Bausteine kommt die GNU Lesser General Public License vor: ${liste(bausteine.filter((b) => b.lgpl))}. ffmpeg ist als eigene, austauschbare Bibliothek \`libffmpeg.so\` eingebunden.

<details><summary>Alle Bausteine</summary>

${liste(bausteine)}

</details>
`;
}

exports.default = async function afterPack({ appOutDir, packager }) {
  const inhalt = erzeugen(appOutDir, packager.appInfo.productName, require('electron/package.json').version);
  for (const ziel of [appOutDir, packager.projectDir]) fs.writeFileSync(path.join(ziel, 'THIRD-PARTY-NOTICES.md'), inhalt);
};
exports.erzeugen = erzeugen;
