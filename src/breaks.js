'use strict';
// Eye breaks: every few minutes, cover every screen for a few seconds so the
// eyes get a rest. A small notice warns a few seconds before. Time away from
// the PC (no input for a while, locked, asleep) counts as a rest, so the count
// starts over when the user comes back.

const { BrowserWindow, screen, powerMonitor, ipcMain } = require('electron');
const path = require('path');

const DEFAULT_BREAKS = {
  enabled: false,
  intervalMinutes: 20,
  durationSeconds: 20,
  warnSeconds: 10,      // 0 = no warning
  allowSkip: false,     // show Skip (during a break) and Postpone (in the warning)
  message: 'Look at something about 20 feet (6 m) away.',
};
const LIMITS = { intervalMinutes: [1, 240], durationSeconds: [5, 600], warnSeconds: [0, 120] };
const AWAY_SECONDS = 300;          // no input for this long counts as a rest
const POSTPONE_MS = 5 * 60 * 1000;

function sanitizeBreaks(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const k of ['enabled', 'allowSkip']) if (typeof p[k] === 'boolean') out[k] = p[k];
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    if (Number.isFinite(p[k])) out[k] = Math.min(hi, Math.max(lo, Math.round(p[k])));
  }
  if (typeof p.message === 'string') out.message = p.message.slice(0, 200);
  return out;
}

// settings(): the live config.breaks object.
// changed(): called when the schedule or state changes (tray, settings).
// setOnTop(win, on): makes a window really topmost.
// raiseAbove(): raises windows that must stay above a break (alarm alerts).
function createBreaks({ settings, changed, setOnTop, raiseAbove, preload, icon }) {
  let state = 'off';  // off | waiting | warning | break
  let nextAt = null;  // when the next break starts (epoch ms)
  let endsAt = null;  // when the current break ends
  let away = false;   // the user is away; the count restarts on return
  let overlays = [];
  let pills = [];     // the warning notice, one per screen

  const intervalMs = () => settings().intervalMinutes * 60000;

  function reschedule() {
    closePill();
    if (state === 'break') return; // the break in progress finishes first
    if (settings().enabled) {
      state = 'waiting';
      nextAt = Date.now() + intervalMs();
    } else {
      state = 'off';
      nextAt = null;
    }
    changed();
  }

  function tick() {
    const s = settings();
    const now = Date.now();
    if (state === 'break') {
      if (now >= endsAt) endBreak();
      else keepOverlaysOnTop();
      return;
    }
    if (!s.enabled) {
      if (state !== 'off') reschedule();
      return;
    }
    if (state === 'off') return reschedule();

    const idle = powerMonitor.getSystemIdleState(AWAY_SECONDS);
    if (idle === 'idle' || idle === 'locked') {
      if (!away) {
        away = true;
        closePill();
        state = 'waiting';
      }
      return;
    }
    if (away) { // back from a rest: a full interval from now
      away = false;
      return reschedule();
    }
    if (now >= nextAt) return startBreak();
    if (state === 'waiting' && s.warnSeconds && now >= nextAt - s.warnSeconds * 1000) {
      state = 'warning';
      showPill();
    }
  }

  // ---- the warning notice ----

  function showPill() {
    closePill();
    pills = screen.getAllDisplays().map((d) => makePill(d.workArea));
  }

  // The notice at the top centre of one screen.
  function makePill(wa) {
    const W = 360, H = 64;
    const bounds = { x: Math.round(wa.x + (wa.width - W) / 2), y: wa.y + 16, width: W, height: H };
    const win = new BrowserWindow({
      ...bounds,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false, // never take the keyboard from what the user is typing
      skipTaskbar: true,
      hasShadow: false,
      show: false,
      title: 'Eye break soon',
      backgroundColor: '#00000000',
      webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.on('page-title-updated', (e) => e.preventDefault());
    win.setBounds(bounds); // again after creation: right on monitors with different scaling
    win.loadFile(path.join(__dirname, 'renderer', 'break.html'), { query: { mode: 'pill' } });
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return;
      setOnTop(win, true);
      win.showInactive();
    });
    return win;
  }

  function closePill() {
    for (const w of pills) if (!w.isDestroyed()) w.destroy();
    pills = [];
  }

  // ---- the break itself ----

  function startBreak() {
    closePill();
    state = 'break';
    endsAt = Date.now() + settings().durationSeconds * 1000;
    const cursorDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    overlays = screen.getAllDisplays().map((d) => {
      const win = new BrowserWindow({
        ...d.bounds,
        frame: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        show: false,
        title: 'Eye break',
        icon,
        backgroundColor: '#0b0c10',
        webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      win.allowClose = false;
      win.on('close', (e) => { if (!win.allowClose) e.preventDefault(); }); // Alt+F4 doesn't end a break
      win.on('page-title-updated', (e) => e.preventDefault());
      win.setBounds(d.bounds); // again after creation: right on monitors with different scaling
      win.loadFile(path.join(__dirname, 'renderer', 'break.html'), { query: { mode: 'overlay' } });
      // Show the dark screen right away; the text fades in once the page has loaded.
      setOnTop(win, true);
      win.show();
      return win;
    });
    // Keystrokes go to the break screen on the monitor in use, not to the app that was in use.
    const main = overlays[screen.getAllDisplays().findIndex((d) => d.id === cursorDisplay.id)] || overlays[0];
    if (main) main.focus();
    raiseAbove();
    console.log(`[breaks] break started (${settings().durationSeconds} s)`);
    changed();
  }

  function keepOverlaysOnTop() {
    for (const w of overlays) if (!w.isDestroyed() && w.isVisible()) setOnTop(w, true);
    raiseAbove();
  }

  function endBreak() {
    for (const w of overlays) {
      if (w.isDestroyed()) continue;
      w.allowClose = true;
      w.destroy();
    }
    overlays = [];
    endsAt = null;
    state = 'off';
    reschedule(); // next break a full interval after this one ended
  }

  // ---- actions ----

  function skip() {
    if (state === 'break') endBreak();
  }

  function postpone() {
    if (state !== 'warning' && state !== 'waiting') return;
    closePill();
    state = 'waiting';
    nextAt = Math.max(nextAt, Date.now()) + POSTPONE_MS;
    changed();
  }

  function breakNow() {
    if (state !== 'break') startBreak();
  }

  // Asleep counts as away.
  function onSuspend() {
    away = true;
    closePill();
    if (state === 'warning') state = 'waiting';
  }

  const isWindow = (sender) => overlays.some((w) => !w.isDestroyed() && w.webContents === sender)
    || pills.some((w) => !w.isDestroyed() && w.webContents === sender);

  ipcMain.handle('break:get', (e) => {
    if (!isWindow(e.sender)) return null;
    const s = settings();
    return { startsAt: nextAt, endsAt, durationSeconds: s.durationSeconds, message: s.message, allowSkip: s.allowSkip };
  });
  ipcMain.on('break:action', (e, action) => {
    if (!isWindow(e.sender)) return;
    const allowSkip = settings().allowSkip;
    if (action === 'skip' && allowSkip) skip();
    else if (action === 'postpone' && allowSkip) postpone();
    else if (action === 'now') breakNow();
  });

  return {
    tick,
    reschedule,
    breakNow,
    onSuspend,
    isActive: () => state === 'break',
    status: () => ({ state, nextAt, endsAt, away }),
  };
}

module.exports = { DEFAULT_BREAKS, sanitizeBreaks, createBreaks };
