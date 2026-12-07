// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Rechtsklick-Menü: Electron bringt keins mit. Enthält Rechtschreibvorschläge,
// Bearbeiten-Funktionen, Link- und Bild-Aktionen.
// Datenschutz: Externe Links werden ohne Instagram-Weiterleitung (Tracking) geöffnet und kopiert.

const { Menu, clipboard, shell } = require('electron');
const { isWebUrl, isInstagramUrl, unwrapTrackingLink } = require('./util');
const { t } = require('./i18n');

function attachContextMenu(webContents, { openInternal } = {}) {
  webContents.on('context-menu', (_event, p) => {
    const items = [];
    const sep = () => items.length && items.at(-1).type !== 'separator' && items.push({ type: 'separator' });

    // Rechtschreibung
    if (p.misspelledWord) {
      for (const word of p.dictionarySuggestions.slice(0, 5)) {
        items.push({ label: word, click: () => webContents.replaceMisspelling(word) });
      }
      if (!p.dictionarySuggestions.length) items.push({ label: t('ctx.noSuggestions'), enabled: false });
      items.push({
        label: t('ctx.addWord', { word: p.misspelledWord }),
        click: () => webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord),
      });
      sep();
    }

    // Links
    if (p.linkURL && isWebUrl(p.linkURL)) {
      const link = unwrapTrackingLink(p.linkURL);
      if (isInstagramUrl(link) && openInternal) {
        items.push({ label: t('ctx.openLink'), click: () => openInternal(link) });
      }
      items.push({ label: t('ctx.openLinkBrowser'), click: () => shell.openExternal(link) });
      items.push({ label: t('ctx.copyLink'), click: () => clipboard.writeText(link) });
      sep();
    }

    // Bilder
    if (p.mediaType === 'image' && p.srcURL && isWebUrl(p.srcURL)) {
      items.push({ label: t('ctx.copyImage'), click: () => webContents.copyImageAt(p.x, p.y) });
      items.push({ label: t('ctx.saveImage'), click: () => webContents.downloadURL(p.srcURL) });
      items.push({ label: t('ctx.copyImageUrl'), click: () => clipboard.writeText(p.srcURL) });
      sep();
    }

    // Bearbeiten
    const f = p.editFlags;
    if (p.isEditable) {
      items.push(
        { label: t('ctx.undo'), role: 'undo', enabled: f.canUndo },
        { label: t('ctx.redo'), role: 'redo', enabled: f.canRedo },
        { type: 'separator' },
        { label: t('ctx.cut'), role: 'cut', enabled: f.canCut },
        { label: t('ctx.copy'), role: 'copy', enabled: f.canCopy },
        { label: t('ctx.paste'), role: 'paste', enabled: f.canPaste },
        { label: t('ctx.selectAll'), role: 'selectAll', enabled: f.canSelectAll },
      );
      sep();
    } else if (p.selectionText && p.selectionText.trim()) {
      items.push({ label: t('ctx.copy'), role: 'copy' });
      const q = p.selectionText.trim().slice(0, 200);
      // Nur auf ausdrücklichen Klick: markierter Text geht an DuckDuckGo (keine Profilbildung).
      items.push({
        label: t('ctx.search', { q: q.length > 30 ? q.slice(0, 30) + '…' : q }),
        click: () => shell.openExternal(`https://duckduckgo.com/?q=${encodeURIComponent(q)}`),
      });
      sep();
    }

    // Navigation
    const nav = webContents.navigationHistory;
    items.push(
      { label: t('ctx.back'), enabled: nav.canGoBack(), click: () => nav.goBack() },
      { label: t('ctx.forward'), enabled: nav.canGoForward(), click: () => nav.goForward() },
      { label: t('ctx.reload'), click: () => webContents.reload() },
    );
    if (isInstagramUrl(webContents.getURL())) {
      items.push({ label: t('ctx.copyPageUrl'), click: () => clipboard.writeText(webContents.getURL().split('?')[0]) });
    }

    Menu.buildFromTemplate(items).popup();
  });
}

module.exports = { attachContextMenu };
