// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Tray-Symbol mit Ungelesen-Zähler und Menü.

const { Tray, Menu, nativeImage } = require('electron');
const { asset } = require('./util');
const { t, locale } = require('./i18n');

function iconFor(count, paused) {
  let file = 'tray.png';
  if (paused) file = 'tray-paused.png';
  else if (count > 9) file = 'tray-9plus.png';
  else if (count > 0) file = `tray-${count}.png`;
  return nativeImage.createFromPath(asset(file)).resize({ width: 22, height: 22, quality: 'best' });
}

function fmtTime(ts) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  const hm = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return sameDay ? hm : t('time.tomorrow', { time: hm });
}

class AppTray {
  // app: Schnittstelle zum Hauptprozess (siehe main.js)
  constructor(app) {
    this.app = app;
    this.lastIconKey = '';
    this.tray = new Tray(iconFor(0, false));
    this.tray.setToolTip('Tuxlens');
    this.tray.on('click', () => app.toggleActive()); // nicht jede Linux-Tray-Implementierung meldet Klicks
    this.refresh();
  }

  refresh() {
    const a = this.app;
    const s = a.settings.get();
    const total = a.totalUnread();
    const paused = a.notifier.isPaused();
    const quiet = a.notifier.isQuiet();

    const key = `${total}|${paused || quiet}`;
    if (key !== this.lastIconKey) {
      this.tray.setImage(iconFor(total, paused || quiet));
      this.lastIconKey = key;
    }
    let tip = total > 0 ? t('tray.unread', { n: total }) : 'Tuxlens';
    if (paused) tip += ` · ${t('tray.pausedUntil', { time: fmtTime(s.pauseUntil) })}`;
    else if (quiet) tip += ` · ${t('tray.quiet')}`;
    this.tray.setToolTip(tip);
    this.tray.setContextMenu(this.buildMenu(s, paused));
  }

  buildMenu(s, paused) {
    const a = this.app;
    const multi = s.accounts.length > 1;
    const active = a.activeWindow();
    const items = [
      { label: t('tray.open'), click: () => a.showActive() },
      { label: t('tray.inbox'), click: () => a.openInbox() },
      {
        label: t('tray.messenger'), type: 'checkbox', checked: Boolean(active?.messenger),
        click: (item) => a.setMessenger(item.checked),
      },
    ];

    if (multi) {
      items.push({ type: 'separator' });
      for (const acc of s.accounts) {
        const w = a.windowFor(acc.id);
        items.push({
          label: `${acc.name}${w?.unread ? ` (${w.unread})` : ''}${w?.sleeping ? ` · ${t('tray.sleeping')}` : ''}`,
          type: 'radio',
          checked: acc.id === s.activeAccount,
          click: () => a.switchAccount(acc.id),
        });
      }
    }

    items.push(
      { type: 'separator' },
      paused
        ? { label: t('tray.resume', { time: fmtTime(s.pauseUntil) }), click: () => a.pause(0) }
        : {
          label: t('tray.pause'),
          submenu: [
            { label: t('tray.pause30'), click: () => a.pause(30 * 60 * 1000) },
            { label: t('tray.pause60'), click: () => a.pause(60 * 60 * 1000) },
            { label: t('tray.pause240'), click: () => a.pause(4 * 60 * 60 * 1000) },
            { label: t('tray.pauseMorning'), click: () => a.pauseUntilMorning() },
          ],
        },
      {
        label: t('tray.focus'), type: 'checkbox', checked: s.focusMode,
        click: (item) => a.settings.set({ focusMode: item.checked }),
      },
      {
        label: t('tray.theme'),
        submenu: [
          ['system', t('tray.themeSystem')], ['light', t('tray.themeLight')], ['dark', t('tray.themeDark')],
        ].map(([value, label]) => ({
          label, type: 'radio', checked: s.theme === value, click: () => a.settings.set({ theme: value }),
        })),
      },
      { type: 'separator' },
      { label: t('tray.settings'), click: () => a.openSettings() },
      { label: t('tray.addAccount'), click: () => a.addAccount() },
    );
    if (a.updateInfo) {
      items.push({ label: t('tray.update', { version: a.updateInfo.version }), click: () => a.openUpdate() });
    }
    items.push(
      { label: t('tray.about'), click: () => a.about() },
      { label: t('tray.quit'), click: () => a.quit() },
    );
    return Menu.buildFromTemplate(items);
  }
}

module.exports = { AppTray };
