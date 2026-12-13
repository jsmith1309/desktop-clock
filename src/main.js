'use strict';
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, dialog, session, desktopCapturer, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const util = require('util');
const { drawClockIcon } = require('./icon');
const { DEFAULT_BREAKS, sanitizeBreaks, createBreaks } = require('./breaks');

// Dev aid: CLOCK_USER_DATA=<folder> uses a separate profile (config) for testing.
if (!app.isPackaged && process.env.CLOCK_USER_DATA) app.setPath('userData', process.env.CLOCK_USER_DATA);

// Also write log messages to <config folder>/desktop-clock.log, since the app
// normally runs without a terminal. The file is rotated at 1 MB.
(function logToFile() {
  const file = path.join(app.getPath('userData'), 'desktop-clock.log');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.statSync(file).size > 1024 * 1024) fs.renameSync(file, file + '.old');
  } catch { /* no log yet */ }
  const stream = fs.createWriteStream(file, { flags: 'a' });
  stream.on('error', () => {});
  const pad = (n) => String(n).padStart(2, '0');
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      try { original(...args); } catch { /* no console attached */ }
      const text = args.map((a) => (typeof a === 'string' ? a : util.inspect(a))).join(' ');
      const d = new Date();
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      stream.write(`${stamp} ${level.toUpperCase().padEnd(5)} ${text}
`);
    };
  }
})();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const DEFAULT_GLOBAL = {
  hoverButtons: true,     // show the button bar when hovering a clock
  requireCtrl: false,     // only show the button bar while Ctrl is held
  startWithWindows: false,
};

// Every per-clock option. The type of each default is also used to validate input.
const DEFAULT_CLOCK = {
  enabled: true,
  name: '',
  x: null,
  y: null,

  kind: 'clock',           // clock | stopwatch | timer

  design: 'text',          // text | dots | analog | binary
  show: 'both',            // both | time | date
  timeZone: '',            // '' = system time zone
  locale: '',              // '' = system language/format

  hourFormat: 'auto',      // auto | 12 | 24
  showSeconds: true,
  showAmPm: true,
  leadingZero: true,
  blinkColons: false,
  dateFormat: 'long',      // long | medium | dayMonth | short | weekday
  label: '',
  labelPosition: 'above',  // above | below

  fontFamily: 'Segoe UI Variable Display, Segoe UI',
  fontWeight: 300,
  italic: false,
  fontSize: 64,
  secondsScale: 1,
  ampmScale: 0.4,
  dateScale: 0.3,
  letterSpacing: 0,
  align: 'center',         // left | center | right

  colorMode: 'fixed',      // fixed | auto (switch between lightColor/darkColor to contrast with what is behind)
  lightColor: '#ffffff',
  darkColor: '#141414',
  autoOutline: true,       // auto mode: add an outline over busy backgrounds

  color: '#ffffff',
  useGradient: false,
  color2: '#7ad7ff',
  gradientAngle: 90,
  accentColor: '#ff5a36',
  textOpacity: 1,
  shadow: 'soft',          // none | soft | strong | glow
  dotsUnlitOpacity: 0.08,

  bgColor: '#000000',
  bgOpacity: 0,
  bgRadius: 12,
  padding: 10,

  analogTicks: 'all',      // all | hours | quarters | none
  analogFace: true,

  dimOnHover: true,
  dimOpacity: 0.15,
  alwaysOnTop: true,

  // Stopwatch
  swFraction: 'tenths',    // none | tenths | hundredths
  lapsShown: 3,            // how many recent laps to list under the time

  // Timer
  timerDuration: 300,      // seconds
  timerSound: 'Alarm01.wav', // file in C:\Windows\Media; '' = no sound
  timerShowEnd: true,      // show "Ends 14:32" while running

  // Running state of a stopwatch or timer (kept across restarts, never exported).
  swStartedAt: null,       // epoch ms while running, else null
  swElapsed: 0,            // ms counted before the current run
  laps: [],                // stopwatch reading (ms) at each lap
  timerEndsAt: null,       // epoch ms while running, else null
  timerRemaining: null,    // ms left while paused; 0 = finished; null = reset (full duration)

  quick: false,            // the one stopwatch / timer the clocks' quick buttons start
};
const RUNTIME_KEYS = ['swStartedAt', 'swElapsed', 'laps', 'timerEndsAt', 'timerRemaining'];

// Options with a fixed set of values, and numbers with limits.
const CLOCK_ENUMS = { kind: ['clock', 'stopwatch', 'timer'], swFraction: ['none', 'tenths', 'hundredths'] };
const CLOCK_RANGES = { timerDuration: [1, 99 * 3600 + 59 * 60 + 59], lapsShown: [0, 10] };

const MAX_CLOCKS = 20;
const MAX_ALARMS = 50;
let config;
let configPath;
let isFirstRun = false;

function sanitize(patch) {
  const out = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (!(k in DEFAULT_CLOCK)) continue;
    const d = DEFAULT_CLOCK[k];
    if (d === null) {
      if (v === null || Number.isFinite(v)) out[k] = v;
    } else if (Array.isArray(d)) {
      if (Array.isArray(v)) out[k] = v.filter(Number.isFinite).slice(-100);
    } else if (typeof v === typeof d && (typeof v !== 'number' || Number.isFinite(v))) {
      out[k] = v;
    }
  }
  for (const [k, allowed] of Object.entries(CLOCK_ENUMS)) if (k in out && !allowed.includes(out[k])) delete out[k];
  for (const [k, [lo, hi]] of Object.entries(CLOCK_RANGES)) if (k in out) out[k] = clamp(Math.round(out[k]), lo, hi);
  if ('timerSound' in out) out.timerSound = cleanSoundName(out.timerSound);
  return out;
}

function normalizeClock(c) {
  const id = c && typeof c.id === 'string' && c.id ? c.id : crypto.randomUUID();
  return { ...DEFAULT_CLOCK, ...sanitize(c), id };
}

// Alarms. time is local "HH:MM"; days lists weekdays (0 = Sunday), empty = once.
const DEFAULT_ALARM = {
  enabled: true,
  time: '07:00',
  days: [],
  label: '',
  sound: 'Alarm01.wav',
  snoozeMinutes: 10,
  armedAt: 0,         // epoch ms of the last change; occurrences before it are ignored
  lastFired: 0,       // epoch ms of the last occurrence handled
  snoozeUntil: null,  // epoch ms when a snoozed alarm rings again
};

function sanitizeAlarm(patch) {
  const out = {};
  const p = patch || {};
  if (typeof p.enabled === 'boolean') out.enabled = p.enabled;
  if (typeof p.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) out.time = p.time;
  if (Array.isArray(p.days)) out.days = [...new Set(p.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (typeof p.label === 'string') out.label = p.label.slice(0, 100);
  if (typeof p.sound === 'string') out.sound = cleanSoundName(p.sound);
  if (Number.isFinite(p.snoozeMinutes)) out.snoozeMinutes = clamp(Math.round(p.snoozeMinutes), 1, 60);
  for (const k of ['armedAt', 'lastFired']) if (Number.isFinite(p[k])) out[k] = p[k];
  if (p.snoozeUntil === null || Number.isFinite(p.snoozeUntil)) out.snoozeUntil = p.snoozeUntil;
  return out;
}

function normalizeAlarm(a) {
  const id = a && typeof a.id === 'string' && a.id ? a.id : crypto.randomUUID();
  return { ...DEFAULT_ALARM, ...sanitizeAlarm(a), id };
}

// Alert sounds come from the Windows sound folder.
const SOUND_DIR = path.join(process.env.SystemRoot || 'C:\\Windows', 'Media');

function cleanSoundName(name) {
  const base = path.basename(String(name || ''));
  return /\.wav$/i.test(base) ? base : '';
}

function listSounds() {
  try {
    const files = fs.readdirSync(SOUND_DIR).filter((f) => /^(Alarm|Ring)\d+\.wav$/i.test(f));
    return files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  } catch {
    return [];
  }
}

function soundUrl(name) {
  const file = cleanSoundName(name);
  if (!file) return '';
  const full = path.join(SOUND_DIR, file);
  return fs.existsSync(full) ? require('url').pathToFileURL(full).href : '';
}

function loadConfig() {
  configPath = path.join(app.getPath('userData'), 'config.json');
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    isFirstRun = !fs.existsSync(configPath);
  }
  const clocks = Array.isArray(raw?.clocks) ? raw.clocks : [{}];
  const global = { ...DEFAULT_GLOBAL };
  for (const k of Object.keys(DEFAULT_GLOBAL)) {
    if (typeof raw?.global?.[k] === 'boolean') global[k] = raw.global[k];
  }
  const alarms = Array.isArray(raw?.alarms) ? raw.alarms : [];
  config = {
    global,
    clocks: clocks.slice(0, MAX_CLOCKS).map(normalizeClock),
    alarms: alarms.slice(0, MAX_ALARMS).map(normalizeAlarm),
    defaults: { stopwatch: null, timer: null }, // templates for new stopwatches / timers; null = built-in
    breaks: { ...DEFAULT_BREAKS, ...sanitizeBreaks(raw?.breaks) },
  };
  for (const kind of Object.keys(config.defaults)) {
    const d = raw?.defaults?.[kind];
    if (d && typeof d === 'object') config.defaults[kind] = asTemplate(d);
  }
}

let saveTimer = null;
function saveConfig() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeConfig, 300);
}
function writeConfig() {
  clearTimeout(saveTimer);
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    const tmp = configPath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(config, null, 2));
    fs.renameSync(tmp, configPath);
  } catch (e) {
    console.error('Could not save config:', e);
  }
}

const getClock = (id) => config.clocks.find((c) => c.id === id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------------------
// Clock windows
// ---------------------------------------------------------------------------

const clockWins = new Map(); // id -> { win, hoverTimer, drag }

function defaultPosition(index) {
  const wa = screen.getPrimaryDisplay().workArea;
  const i = Math.max(0, index);
  return {
    x: wa.x + wa.width - 380 - Math.floor(i / 5) * 360,
    y: wa.y + 40 + (i % 5) * 150,
  };
}

function payload(id) {
  return { clock: getClock(id), global: config.global, quickTimer: templateFor('timer').timerDuration };
}

function createClockWindow(clock) {
  if (clockWins.has(clock.id)) return;
  if (clock.x == null || clock.y == null) {
    Object.assign(clock, defaultPosition(config.clocks.indexOf(clock)));
    saveConfig();
  }
  const win = new BrowserWindow({
    x: clock.x,
    y: clock.y,
    width: 320,
    height: 140,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    // "On top" is applied with setOnTop() once the window is shown.
    title: 'Desktop Clock',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  // fitted: the page has sized the window at least once. displaced: the clock
  // is not at its saved position because that spot is not on any monitor now.
  const entry = { win, hoverTimer: null, drag: null, fitted: false, displaced: false };
  clockWins.set(clock.id, entry);

  win.setIgnoreMouseEvents(true, { forward: true });
  win.setContentProtection(clock.colorMode === 'auto');
  win.loadFile(path.join(__dirname, 'renderer', 'clock.html'), { query: { id: clock.id } });
  win.once('ready-to-show', () => {
    placeClock(clock.id);
    win.showInactive();
    setOnTop(win, clock.alwaysOnTop);
    scheduleAdapt();
  });
  win.on('closed', () => {
    stopHoverWatch(entry);
    clockWins.delete(clock.id);
  });
}

function closeClockWindow(id) {
  const entry = clockWins.get(id);
  if (entry && !entry.win.isDestroyed()) entry.win.destroy();
  clockWins.delete(id);
}

function pushClock(id) {
  const entry = clockWins.get(id);
  if (entry && !entry.win.isDestroyed()) entry.win.webContents.send('clock:config', payload(id));
}

// ---------------------------------------------------------------------------
// Keeping clocks in place and on top
//
// clock.x / clock.y is where the user put the clock, and only the user changes
// it (dragging, Reset position). When a monitor sleeps or is unplugged, Windows
// moves its windows to another monitor and does not move them back. So the
// window is put back at the saved spot whenever that spot is on a monitor again.
// While it isn't, the clock waits at the nearest visible spot, and that
// temporary spot is never saved.
//
// "Always on top" uses a level that really makes the window topmost (see
// setOnTop), and is re-applied every few seconds in case Windows or another
// app takes it away (display changes, waking up, full-screen apps).
// ---------------------------------------------------------------------------

const KEEP_INTERVAL_MS = 5000;   // how often to check positions and re-apply "on top"
const DISPLAY_SETTLE_MS = 1500;  // monitors report several changes while waking; wait for them to settle

// On Windows, Electron's default "floating" level does not make a window
// topmost: it only places it just behind the taskbar, so the next window that is
// activated covers it. "screen-saver" sets the real topmost flag (WS_EX_TOPMOST).
function setOnTop(win, on) {
  if (on) win.setAlwaysOnTop(true, 'screen-saver');
  else win.setAlwaysOnTop(false);
}

function centerIsOnScreen(r) {
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const wa = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) }).workArea;
  return cx >= wa.x && cx < wa.x + wa.width && cy >= wa.y && cy < wa.y + wa.height;
}

function placeClock(id) {
  const entry = clockWins.get(id);
  const clock = getClock(id);
  if (!entry || entry.win.isDestroyed() || !clock || entry.drag) return;
  if (clock.x == null || clock.y == null) return;
  const b = entry.win.getBounds();
  const home = { x: clock.x, y: clock.y, width: b.width, height: b.height };
  let target = home;
  const displaced = !centerIsOnScreen(home);
  if (displaced) {
    // Its monitor is off or gone: wait at the closest spot on a monitor that is there.
    const wa = screen.getDisplayNearestPoint({ x: Math.round(home.x + home.width / 2), y: Math.round(home.y + home.height / 2) }).workArea;
    target = {
      x: Math.round(clamp(home.x, wa.x, wa.x + wa.width - b.width)),
      y: Math.round(clamp(home.y, wa.y, wa.y + wa.height - b.height)),
    };
  }
  if (displaced !== entry.displaced) {
    entry.displaced = displaced;
    console.log(`[place] ${clockTitle(clock, config.clocks.indexOf(clock))}: ${displaced
      ? `saved position ${clock.x},${clock.y} is not on any monitor; showing it at ${target.x},${target.y} for now`
      : `back at saved position ${clock.x},${clock.y}`}`);
  }
  // A pixel of rounding is normal on monitors with different scaling.
  if (Math.abs(b.x - target.x) > 1 || Math.abs(b.y - target.y) > 1) entry.win.setPosition(target.x, target.y);
}

function keepOnTop(id) {
  const entry = clockWins.get(id);
  const clock = getClock(id);
  if (!entry || entry.win.isDestroyed() || !clock || !clock.alwaysOnTop) return;
  // Calling this again re-applies the flag in Windows and raises the clock above
  // other always-on-top windows, without activating it.
  setOnTop(entry.win, true);
}

function keepAllClocks() {
  for (const id of clockWins.keys()) {
    placeClock(id);
    if (!breaks?.isActive()) keepOnTop(id); // an eye break covers the clocks too
  }
}

let settleTimer = null;
function keepAllClocksSoon() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(keepAllClocks, DISPLAY_SETTLE_MS);
}

// While the cursor is over a clock we poll its position, because a click-through
// window does not reliably get a "mouse left" event.
function startHoverWatch(entry) {
  if (entry.hoverTimer) return;
  entry.hoverTimer = setInterval(() => {
    if (entry.win.isDestroyed()) return stopHoverWatch(entry);
    if (entry.drag) return;
    const p = screen.getCursorScreenPoint();
    const b = entry.win.getBounds();
    const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
    if (!inside) {
      stopHoverWatch(entry);
      entry.win.setIgnoreMouseEvents(true, { forward: true });
      entry.win.webContents.send('clock:hover-out');
    }
  }, 120);
}
function stopHoverWatch(entry) {
  clearInterval(entry.hoverTimer);
  entry.hoverTimer = null;
}

function entryFor(sender) {
  for (const [id, entry] of clockWins) {
    if (!entry.win.isDestroyed() && entry.win.webContents === sender) return { id, entry };
  }
  return null;
}

function onClock(channel, fn) {
  ipcMain.on(channel, (e, ...args) => {
    const found = entryFor(e.sender);
    if (found) fn(found.id, found.entry, ...args);
  });
}

ipcMain.handle('clock:get', (e) => {
  const found = entryFor(e.sender);
  return found ? { ...payload(found.id), adapt: found.entry.adapt || null } : null;
});

onClock('clock:hover', (_id, entry) => startHoverWatch(entry));

onClock('clock:interactive', (_id, entry, on) => {
  entry.win.setIgnoreMouseEvents(!on, { forward: true });
});

onClock('clock:fit', (id, entry, w, h) => {
  const clock = getClock(id);
  const W = clamp(Math.ceil(Number(w) || 0), 20, 8000);
  const H = clamp(Math.ceil(Number(h) || 0), 20, 8000);
  const b = entry.win.getContentBounds();
  const first = !entry.fitted;
  entry.fitted = true;
  if (first && entry.anchor && clock) {
    placeBelow(entry, clock, W, H);
    return;
  }
  if (b.width === W && b.height === H) return;
  // Right-aligned clocks grow to the left so they can sit against the right edge.
  // Not on the first fit: the window starts at a placeholder size, and the saved
  // position already belongs to the fitted size (shifting here would make the
  // clock creep sideways on every start).
  const dx = clock && clock.align === 'right' && !first ? b.width - W : 0;
  entry.win.setContentBounds({ x: b.x + dx, y: b.y, width: W, height: H });
  if (dx && clock.x != null) {
    clock.x += dx; // move the saved position along, even while the clock is shown elsewhere
    saveConfig();
  }
});

onClock('clock:drag-start', (_id, entry) => {
  const p = screen.getCursorScreenPoint();
  const [x, y] = entry.win.getPosition();
  entry.drag = { dx: p.x - x, dy: p.y - y };
});
onClock('clock:drag-move', (_id, entry) => {
  if (!entry.drag) return;
  const p = screen.getCursorScreenPoint();
  entry.win.setPosition(p.x - entry.drag.dx, p.y - entry.drag.dy);
});
onClock('clock:drag-end', (id, entry) => {
  entry.drag = null;
  const clock = getClock(id);
  if (!clock) return;
  const b = entry.win.getBounds();
  if (!centerIsOnScreen(b)) {
    // Dropped (mostly) off-screen, e.g. in a gap between monitors: pull it onto the nearest one.
    const wa = screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }).workArea;
    entry.win.setPosition(Math.round(clamp(b.x, wa.x, wa.x + wa.width - b.width)), Math.round(clamp(b.y, wa.y, wa.y + wa.height - b.height)));
  }
  [clock.x, clock.y] = entry.win.getPosition();
  saveConfig();
  notifySettings();
  scheduleAdapt();
});

onClock('clock:open-settings', (id) => openSettings(id));
onClock('clock:hide', (id) => updateClock(id, { enabled: false }));
onClock('clock:toggle-on-top', (id) => {
  const c = getClock(id);
  if (c) updateClock(id, { alwaysOnTop: !c.alwaysOnTop });
});
onClock('clock:resize-step', (id, _entry, dir) => {
  const c = getClock(id);
  if (!c) return;
  const factor = dir > 0 ? 1.1 : 1 / 1.1;
  updateClock(id, { fontSize: clamp(Math.round(c.fontSize * factor), 8, 600) });
});
onClock('clock:action', (id, _entry, action) => widgetAction(id, action));
onClock('clock:quick', (id, _entry, kind) => quickStart(kind, id));

// Start / pause / lap / reset for stopwatches and timers. All times are wall-clock
// epoch ms, so they keep counting while the app is closed or the PC sleeps.
function widgetAction(id, action) {
  const c = getClock(id);
  if (!c) return;
  const now = Date.now();
  if (c.kind === 'stopwatch') {
    const running = c.swStartedAt != null;
    const elapsed = c.swElapsed + (running ? now - c.swStartedAt : 0);
    if (action === 'toggle') updateClock(id, running ? { swStartedAt: null, swElapsed: elapsed } : { swStartedAt: now });
    else if (action === 'lap' && elapsed > 0) updateClock(id, { laps: [...c.laps, elapsed] });
    else if (action === 'reset') updateClock(id, { swStartedAt: null, swElapsed: 0, laps: [], ...(c.quick ? { enabled: false } : {}) });
  } else if (c.kind === 'timer') {
    const full = c.timerDuration * 1000;
    const running = c.timerEndsAt != null;
    const left = running ? Math.max(0, c.timerEndsAt - now) : (c.timerRemaining ?? full);
    if (['toggle', 'restart', 'reset'].includes(action)) closeAlert('timer:' + id); // a "Time's up" alert is over
    if (action === 'toggle') {
      if (running) updateClock(id, { timerEndsAt: null, timerRemaining: left });
      else {
        const run = left > 0 ? left : full; // a finished timer starts over
        updateClock(id, { timerEndsAt: now + run, timerRemaining: run });
      }
    } else if (action === 'reset') {
      updateClock(id, { timerEndsAt: null, timerRemaining: null, ...(c.quick ? { enabled: false } : {}) });
    } else if (action === 'restart') {
      updateClock(id, { timerEndsAt: now + full, timerRemaining: full });
    } else if (action === 'add-minute') {
      if (running) updateClock(id, { timerEndsAt: c.timerEndsAt + 60000 });
      else updateClock(id, { timerRemaining: left + 60000 });
    }
  }
}

function updateClock(id, patch) {
  const c = getClock(id);
  if (!c) return;
  const prevTop = c.alwaysOnTop;
  const prevEnabled = c.enabled;
  const prevKind = c.kind;
  Object.assign(c, sanitize(patch));
  if (c.kind !== prevKind) c.quick = false;
  if (c.enabled !== prevEnabled) {
    if (c.enabled) createClockWindow(c);
    else closeClockWindow(id);
  }
  const entry = clockWins.get(id);
  if (entry && !entry.win.isDestroyed() && c.alwaysOnTop !== prevTop) setOnTop(entry.win, c.alwaysOnTop);
  if (entry && !entry.win.isDestroyed()) {
    entry.win.setContentProtection(c.colorMode === 'auto');
    if (['colorMode', 'bgColor', 'bgOpacity', 'lightColor', 'darkColor'].some((k) => k in patch)) entry.adapt = null;
  }
  scheduleAdapt();
  pushClock(id);
  saveConfig();
  notifySettings();
  updateTrayMenu();
}

// Built-in settings for new widgets; a default saved with "Set as default" goes on top.
const KIND_DEFAULTS = {
  stopwatch: { kind: 'stopwatch', fontSize: 56 },
  timer: { kind: 'timer', fontSize: 56 },
};

// What a template (a saved default) leaves out: where a widget is, what it is
// called, whether it is shown, and its running state.
const NOT_IN_TEMPLATE = ['id', 'x', 'y', 'name', 'enabled', 'quick', 'kind', ...RUNTIME_KEYS];

function asTemplate(c) {
  const t = sanitize(c);
  for (const k of NOT_IN_TEMPLATE) delete t[k];
  return t;
}

// Settings for a new stopwatch or timer: every standard setting, the kind's
// built-in tweaks, then the saved default. Complete, so re-applying it to the
// quick widget also undoes edits made only to that widget.
function templateFor(kind) {
  return { ...asTemplate(DEFAULT_CLOCK), ...KIND_DEFAULTS[kind], ...(config.defaults[kind] || {}), kind };
}

function setDefault(id) {
  const c = getClock(id);
  if (!c || !(c.kind in config.defaults)) return false;
  config.defaults[c.kind] = asTemplate(c);
  defaultsChanged();
  return true;
}

function restoreDefault(kind) {
  if (!(kind in config.defaults)) return;
  config.defaults[kind] = null;
  defaultsChanged();
}

function defaultsChanged() {
  saveConfig();
  notifySettings();
  updateTrayMenu();
  for (const id of clockWins.keys()) pushClock(id); // the quick-timer button's tooltip shows the duration
}

// The clocks' quick buttons (and the tray): start the quick stopwatch or timer.
// fromId is the clock whose button was clicked; a new quick widget appears below it.
function quickStart(kind, fromId) {
  if (!(kind in config.defaults)) return;
  let c = config.clocks.find((x) => x.quick && x.kind === kind);
  if (!c) {
    const id = addClock(null, kind, { quick: true, anchorTo: fromId });
    if (!id) return;
    c = getClock(id);
    widgetAction(c.id, kind === 'timer' ? 'restart' : 'toggle');
    return;
  }
  const running = kind === 'stopwatch' ? c.swStartedAt != null : c.timerEndsAt != null;
  const paused = kind === 'stopwatch'
    ? !running && c.swElapsed > 0
    : !running && c.timerRemaining != null && c.timerRemaining > 0;
  if (!c.enabled) updateClock(c.id, { enabled: true });
  if (running) return;                            // leave a running one alone
  if (paused) return widgetAction(c.id, 'toggle'); // resume
  // Reset or finished: take up the current default, then a full run.
  updateClock(c.id, templateFor(kind));
  widgetAction(c.id, kind === 'timer' ? 'restart' : 'toggle');
}

// Put a new widget just below the clock it was started from, lined up the same
// way as that clock, and on screen. Called once the widget knows its size.
function placeBelow(entry, clock, W, H) {
  const { rect, align } = entry.anchor;
  entry.anchor = null;
  let x = rect.x;
  if (align === 'center') x = rect.x + Math.round((rect.width - W) / 2);
  else if (align === 'right') x = rect.x + rect.width - W;
  let y = rect.y + rect.height;
  const wa = screen.getDisplayNearestPoint({ x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }).workArea;
  x = Math.round(clamp(x, wa.x, wa.x + wa.width - W));
  y = Math.round(clamp(y, wa.y, wa.y + wa.height - H));
  entry.win.setContentBounds({ x, y, width: W, height: H });
  clock.x = x;
  clock.y = y;
  saveConfig();
}

function addClock(base, kind, { quick = false, anchorTo = null } = {}) {
  if (config.clocks.length >= MAX_CLOCKS) return null;
  const copy = { ...(base || (kind in config.defaults ? templateFor(kind) : {})) };
  for (const k of RUNTIME_KEYS) delete copy[k]; // a copy starts stopped and reset
  delete copy.quick;                             // and is never the quick one
  const c = normalizeClock({ ...copy, id: undefined, enabled: true, quick });
  if (base && Number.isFinite(base.x) && Number.isFinite(base.y)) {
    c.x = base.x + 30;
    c.y = base.y + 30;
  } else {
    c.x = null;
    c.y = null;
  }
  // Started from a clock's button: begin at that clock, then move below it once sized.
  const from = anchorTo && clockWins.get(anchorTo);
  const fromClock = anchorTo && getClock(anchorTo);
  const anchor = from && !from.win.isDestroyed() && fromClock ? { rect: from.win.getBounds(), align: fromClock.align } : null;
  if (anchor) {
    c.x = anchor.rect.x;
    c.y = anchor.rect.y + anchor.rect.height;
  }
  config.clocks.push(c);
  createClockWindow(c);
  if (anchor) clockWins.get(c.id).anchor = anchor;
  saveConfig();
  notifySettings();
  updateTrayMenu();
  return c.id;
}

function removeClock(id) {
  closeClockWindow(id);
  config.clocks = config.clocks.filter((c) => c.id !== id);
  saveConfig();
  notifySettings();
  updateTrayMenu();
}

// ---------------------------------------------------------------------------
// Alarms
// ---------------------------------------------------------------------------

const getAlarm = (id) => config.alarms.find((a) => a.id === id);

function addAlarm() {
  if (config.alarms.length >= MAX_ALARMS) return null;
  // Default to the next full hour.
  const t = new Date(Date.now() + 3600 * 1000);
  const a = normalizeAlarm({ time: `${String(t.getHours()).padStart(2, '0')}:00`, armedAt: Date.now() });
  config.alarms.push(a);
  alarmsChanged();
  return a.id;
}

function updateAlarm(id, patch) {
  const a = getAlarm(id);
  if (!a) return;
  const clean = sanitizeAlarm(patch);
  // Only these fields come from the settings page; the rest is internal state.
  for (const k of ['armedAt', 'lastFired', 'snoozeUntil']) delete clean[k];
  // A new time, new days or switching it on starts the schedule afresh,
  // so an occurrence earlier today does not ring right away.
  if (['time', 'days', 'enabled'].some((k) => k in clean && JSON.stringify(clean[k]) !== JSON.stringify(a[k]))) {
    clean.armedAt = Date.now();
    clean.snoozeUntil = null;
  }
  Object.assign(a, clean);
  alarmsChanged();
}

function removeAlarm(id) {
  config.alarms = config.alarms.filter((a) => a.id !== id);
  closeAlert('alarm:' + id);
  alarmsChanged();
}

function alarmsChanged() {
  saveConfig();
  notifySettings();
  updateTrayMenu();
  updateTrayTooltip();
}

// The first time the alarm is due after `after` (epoch ms), or null.
function nextOccurrence(a, after) {
  const [hh, mm] = a.time.split(':').map(Number);
  const start = new Date(after);
  for (let d = 0; d <= 8; d++) {
    const t = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, hh, mm, 0, 0);
    if (t.getTime() <= after) continue;
    if (a.days.length && !a.days.includes(t.getDay())) continue;
    return t.getTime();
  }
  return null;
}

function nextRing(a) {
  const times = [];
  if (a.snoozeUntil) times.push(a.snoozeUntil);
  if (a.enabled) {
    const t = nextOccurrence(a, Math.max(Date.now(), a.armedAt, a.lastFired));
    if (t) times.push(t);
  }
  return times.length ? Math.min(...times) : null;
}

// ---------------------------------------------------------------------------
// Checking timers and alarms, and the alert window
// ---------------------------------------------------------------------------

const CHECK_INTERVAL_MS = 1000;
const ALARM_GRACE_MS = 30 * 60 * 1000; // ring for an alarm missed by up to this much (PC asleep, app closed)
const SOUND_MAX_MS = 10 * 60 * 1000;   // stop the sound after this long; the alert stays open

function checkTimersAndAlarms() {
  const now = Date.now();
  for (const c of config.clocks) {
    if (c.kind === 'timer' && c.timerEndsAt != null && now >= c.timerEndsAt) {
      const endedAt = c.timerEndsAt;
      updateClock(c.id, { timerEndsAt: null, timerRemaining: 0 });
      console.log(`[timer] ${clockTitle(c, config.clocks.indexOf(c))} finished`);
      showAlert({ key: 'timer:' + c.id, type: 'timer', id: c.id, at: endedAt });
    }
  }
  for (const a of config.alarms) {
    if (a.snoozeUntil && now >= a.snoozeUntil) {
      const at = a.snoozeUntil;
      a.snoozeUntil = null;
      alarmsChanged();
      showAlert({ key: 'alarm:' + a.id, type: 'alarm', id: a.id, at, snoozed: true });
      continue;
    }
    if (!a.enabled) continue;
    // Look back at most a week (missed ones are skipped one per check).
    const due = nextOccurrence(a, Math.max(a.armedAt, a.lastFired, now - 7 * 86400000));
    if (due == null || due > now) continue;
    a.lastFired = due;
    if (!a.days.length) a.enabled = false; // a one-time alarm switches itself off
    alarmsChanged();
    if (now - due <= ALARM_GRACE_MS) {
      console.log(`[alarm] ${a.time} ${a.label} ringing`);
      showAlert({ key: 'alarm:' + a.id, type: 'alarm', id: a.id, at: due });
    } else {
      console.log(`[alarm] ${a.time} ${a.label}: missed (due ${new Date(due).toLocaleString()}), not ringing`);
    }
  }
}

const alerts = new Map(); // key -> { win, info }

// ---------------------------------------------------------------------------
// Eye breaks (see breaks.js)
// ---------------------------------------------------------------------------

let breaks = null; // created when the app is ready

function updateBreaks(patch) {
  const b = config.breaks;
  const before = JSON.stringify([b.enabled, b.intervalMinutes]);
  Object.assign(b, sanitizeBreaks(patch));
  // Switching on or changing the interval starts the count afresh.
  if (JSON.stringify([b.enabled, b.intervalMinutes]) !== before) breaks.reschedule();
  saveConfig();
  notifySettings();
  updateTrayMenu();
  updateTrayTooltip();
}

function breakStatusText() {
  const st = breaks?.status();
  if (!st || st.state === 'off') return '';
  if (st.state === 'break') return 'Eye break now';
  if (st.away) return 'Eye breaks: you are away (counts as a rest)';
  const mins = Math.max(0, Math.ceil((st.nextAt - Date.now()) / 60000));
  return `Next eye break: in ${mins} min`;
}

function alertPayload(info) {
  if (info.type === 'timer') {
    const c = getClock(info.id);
    return {
      ...info,
      title: c ? c.label || c.name || 'Timer' : 'Timer',
      heading: "Time's up",
      duration: c ? c.timerDuration : 0,
      soundUrl: c ? soundUrl(c.timerSound) : '',
      soundMaxMs: SOUND_MAX_MS,
    };
  }
  const a = getAlarm(info.id);
  return {
    ...info,
    title: a ? a.label || 'Alarm' : 'Alarm',
    heading: info.snoozed ? 'Alarm (snoozed)' : 'Alarm',
    time: a ? a.time : '',
    snoozeMinutes: a ? a.snoozeMinutes : 10,
    soundUrl: a ? soundUrl(a.sound) : '',
    soundMaxMs: SOUND_MAX_MS,
  };
}

function showAlert(info) {
  closeAlert(info.key); // the same alarm or timer replaces its previous alert
  const W = 380, H = 200;
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const n = alerts.size;
  const win = new BrowserWindow({
    width: W,
    height: H,
    x: Math.round(wa.x + (wa.width - W) / 2 + n * 24),
    y: Math.round(wa.y + (wa.height - H) / 3 + n * 24),
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    title: 'Desktop Clock alert',
    icon: iconImage(64),
    backgroundColor: '#1b1b21',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  alerts.set(info.key, { win, info });
  win.loadFile(path.join(__dirname, 'renderer', 'alert.html'));
  win.once('ready-to-show', () => {
    setOnTop(win, true);
    win.showInactive(); // don't take the keyboard from whatever the user is typing in
    win.flashFrame(true);
  });
  win.on('closed', () => {
    if (alerts.get(info.key)?.win === win) alerts.delete(info.key);
  });
}

function closeAlert(key) {
  const a = alerts.get(key);
  alerts.delete(key);
  if (a && !a.win.isDestroyed()) a.win.destroy();
}

function alertFor(sender) {
  for (const [key, a] of alerts) if (!a.win.isDestroyed() && a.win.webContents === sender) return { key, ...a };
  return null;
}

ipcMain.handle('alert:get', (e) => {
  const found = alertFor(e.sender);
  return found ? alertPayload(found.info) : null;
});

ipcMain.on('alert:action', (e, action) => {
  const found = alertFor(e.sender);
  if (!found) return;
  const { info } = found;
  if (info.type === 'timer') {
    const c = getClock(info.id);
    if (c && action === 'restart') widgetAction(info.id, 'restart');
    else if (c && c.timerEndsAt == null && c.timerRemaining === 0) widgetAction(info.id, 'reset'); // dismissed: back to full time
  } else if (info.type === 'alarm' && action === 'snooze') {
    const a = getAlarm(info.id);
    if (a) {
      a.snoozeUntil = Date.now() + a.snoozeMinutes * 60000;
      alarmsChanged();
    }
  }
  closeAlert(found.key);
});

function setStartWithWindows(on) {
  const opts = { openAtLogin: on };
  if (!app.isPackaged) {
    opts.path = process.execPath;
    opts.args = [app.getAppPath()];
  }
  app.setLoginItemSettings(opts);
}

function updateGlobal(patch) {
  for (const k of Object.keys(DEFAULT_GLOBAL)) {
    if (typeof patch?.[k] === 'boolean') config.global[k] = patch[k];
  }
  if (typeof patch?.startWithWindows === 'boolean') setStartWithWindows(patch.startWithWindows);
  for (const id of clockWins.keys()) pushClock(id);
  saveConfig();
  notifySettings();
  updateTrayMenu();
}

// ---------------------------------------------------------------------------
// Adaptive color: look at the screen behind each "auto" clock and tell it
// whether to use its light or dark color. Auto clocks are excluded from screen
// capture (WDA_EXCLUDEFROMCAPTURE), so the capture shows what is really behind them.
// ---------------------------------------------------------------------------

const ADAPT_INTERVAL_MS = 1500;       // normal sampling cadence
const ADAPT_IDLE_INTERVAL_MS = 10000; // cadence when nobody has touched mouse/keyboard for a while
const ADAPT_IDLE_AFTER_S = 120;
const ADAPT_MAX_BACKOFF_MS = 30000;   // longest wait between retries while capture keeps failing
let adaptTimer = null;
let adaptBusy = false;
let adaptPaused = false;  // screen locked or system asleep
let adaptFailures = 0;    // consecutive failed captures

function adaptiveEntries() {
  const out = [];
  for (const [id, entry] of clockWins) {
    const c = getClock(id);
    if (c && c.colorMode === 'auto' && !entry.win.isDestroyed() && entry.win.isVisible()) out.push({ c, entry });
  }
  return out;
}

function nextAdaptDelay() {
  if (adaptFailures) return Math.min(ADAPT_INTERVAL_MS * 2 ** adaptFailures, ADAPT_MAX_BACKOFF_MS);
  return powerMonitor.getSystemIdleTime() >= ADAPT_IDLE_AFTER_S ? ADAPT_IDLE_INTERVAL_MS : ADAPT_INTERVAL_MS;
}

// (Re)arm the sampling loop. With no delay it samples right away, e.g. after a
// clock moved or its settings changed. Stops by itself when no clock is in auto mode.
function scheduleAdapt(delay = 0) {
  clearTimeout(adaptTimer);
  adaptTimer = null;
  if (adaptPaused || !config.clocks.some((c) => c.enabled && c.colorMode === 'auto')) return;
  adaptTimer = setTimeout(adaptTick, delay);
}

async function adaptTick() {
  adaptTimer = null;
  const result = await sampleBackgrounds();
  if (result === 'failed') {
    if (adaptFailures++ === 0) console.warn('[adapt] Screen capture is unavailable (display off or desktop not readable); retrying less often.');
  } else if (result === 'ok' && adaptFailures) {
    adaptFailures = 0;
    console.log('[adapt] Screen capture is working again.');
  }
  if (!adaptTimer) scheduleAdapt(nextAdaptDelay());
}

function setAdaptPaused(paused) {
  if (adaptPaused === paused) return;
  adaptPaused = paused;
  if (paused) {
    clearTimeout(adaptTimer);
    adaptTimer = null;
  } else {
    adaptFailures = 0;
    scheduleAdapt(1500); // give the desktop a moment to come back
  }
}

// A capture that failed silently comes back empty or completely black.
function isBlankCapture(img) {
  if (img.isEmpty()) return true;
  const bmp = img.toBitmap();
  for (let i = 0; i + 2 < bmp.length; i += 4 * 97) {
    if (bmp[i] || bmp[i + 1] || bmp[i + 2]) return false;
  }
  return true;
}

const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LIN = Array.from({ length: 256 }, (_, v) => srgbToLinear(v / 255));
function hexLuminance(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  return 0.2126 * LIN[(n >> 16) & 255] + 0.7152 * LIN[(n >> 8) & 255] + 0.0722 * LIN[n & 255];
}
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Mean relative luminance and "busyness" (spread of perceived lightness) of a BGRA bitmap.
function measure(bmp) {
  let sumY = 0, sumL = 0, sumL2 = 0, n = 0;
  for (let i = 0; i + 3 < bmp.length; i += 4) {
    const y = 0.2126 * LIN[bmp[i + 2]] + 0.7152 * LIN[bmp[i + 1]] + 0.0722 * LIN[bmp[i]];
    const l = Math.cbrt(y); // roughly perceptual lightness, 0..1
    sumY += y; sumL += l; sumL2 += l * l; n++;
  }
  if (!n) return null;
  const meanL = sumL / n;
  return { y: sumY / n, spread: Math.sqrt(Math.max(0, sumL2 / n - meanL * meanL)) };
}

// Returns 'ok', 'failed' (capture unusable) or 'skipped' (nothing to do right now).
async function sampleBackgrounds() {
  if (adaptBusy || adaptPaused) return 'skipped';
  const list = adaptiveEntries();
  if (!list.length) return 'skipped';
  if (powerMonitor.getSystemIdleState(ADAPT_IDLE_AFTER_S) === 'locked') return 'skipped';
  adaptBusy = true;
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 960, height: 960 } });
    const blank = new Map(); // source id -> capture is unusable
    const isBlank = (s) => {
      if (!blank.has(s.id)) blank.set(s.id, isBlankCapture(s.thumbnail));
      return blank.get(s.id);
    };
    let used = 0;
    for (const { c, entry } of list) {
      if (entry.win.isDestroyed()) continue;
      const b = entry.win.getContentBounds();
      const barSpace = config.global.hoverButtons ? 30 : 0; // transparent strip reserved for the button bar
      const area = { x: b.x, y: b.y + barSpace, width: b.width, height: Math.max(1, b.height - barSpace) };
      const d = screen.getDisplayMatching(area);
      const src = sources.find((s) => s.display_id === String(d.id)) || (sources.length === 1 ? sources[0] : null);
      if (!src || isBlank(src)) continue; // keep the current color rather than react to a bad frame
      used++;
      const { width: tw, height: th } = src.thumbnail.getSize();
      const sx = tw / d.bounds.width, sy = th / d.bounds.height;
      const x0 = clamp(Math.floor((area.x - d.bounds.x) * sx), 0, tw - 1);
      const y0 = clamp(Math.floor((area.y - d.bounds.y) * sy), 0, th - 1);
      const x1 = clamp(Math.ceil((area.x + area.width - d.bounds.x) * sx), x0 + 1, tw);
      const y1 = clamp(Math.ceil((area.y + area.height - d.bounds.y) * sy), y0 + 1, th);
      const m = measure(src.thumbnail.crop({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }).toBitmap());
      if (!m) continue;

      // A background panel covers part of the screen; blend it in.
      const bgY = c.bgOpacity * hexLuminance(c.bgColor) + (1 - c.bgOpacity) * m.y;
      const spread = m.spread * (1 - c.bgOpacity);
      const cLight = contrast(hexLuminance(c.lightColor), bgY);
      const cDark = contrast(hexLuminance(c.darkColor), bgY);

      const prev = entry.adapt;
      let dark = cDark > cLight;
      // Hysteresis: only switch when the other color is clearly better, so it doesn't flicker.
      if (prev && prev.dark !== dark && Math.max(cLight, cDark) / Math.min(cLight, cDark) < 1.25) dark = prev.dark;
      const busy = prev && prev.busy ? spread > 0.13 : spread > 0.17;

      if (process.env.CLOCK_ADAPT_DEBUG) {
        console.log(`adapt ${c.design}@${area.x},${area.y}: bgY=${bgY.toFixed(3)} spread=${spread.toFixed(3)} dark=${dark} busy=${busy}`);
      }
      if (!prev || prev.dark !== dark || prev.busy !== busy) {
        entry.adapt = { dark, busy };
        entry.win.webContents.send('clock:adapt', entry.adapt);
        if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('cfg:adapt', c.id, entry.adapt);
      }
    }
    return used ? 'ok' : 'failed';
  } catch (e) {
    if (process.env.CLOCK_ADAPT_DEBUG) console.error('[adapt] capture error:', e.message);
    return 'failed';
  } finally {
    adaptBusy = false;
  }
}

// ---------------------------------------------------------------------------
// Settings window
// ---------------------------------------------------------------------------

let settingsWin = null;

function openSettings(selectId) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.show();
    settingsWin.focus();
    if (selectId) settingsWin.webContents.send('cfg:select', selectId);
    return;
  }
  settingsWin = new BrowserWindow({
    width: 980,
    height: 740,
    minWidth: 760,
    minHeight: 520,
    title: 'Desktop Clock Settings',
    icon: iconImage(64),
    backgroundColor: '#17171b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWin.setMenu(null);
  settingsWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'), { query: { select: selectId || '' } });
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

function notifySettings() {
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('cfg:changed', config);
}

function exportable(c) {
  const { id, x, y, enabled, ...rest } = c;
  for (const k of RUNTIME_KEYS) delete rest[k];
  delete rest.quick;
  return rest;
}

ipcMain.handle('cfg:get', () => config);
ipcMain.handle('cfg:get-adapt', () => {
  const out = {};
  for (const [id, entry] of clockWins) if (entry.adapt) out[id] = entry.adapt;
  return out;
});
ipcMain.handle('cfg:update-clock', (_e, id, patch) => updateClock(id, patch));
ipcMain.handle('cfg:add-clock', (_e, copyFromId, kind) => addClock(copyFromId ? getClock(copyFromId) : null, kind));
ipcMain.handle('cfg:remove-clock', (_e, id) => removeClock(id));
ipcMain.handle('cfg:widget-action', (_e, id, action) => widgetAction(id, action));
ipcMain.handle('cfg:set-default', (_e, id) => setDefault(id));
ipcMain.handle('cfg:restore-default', (_e, kind) => restoreDefault(kind));
ipcMain.handle('cfg:add-alarm', () => addAlarm());
ipcMain.handle('cfg:update-alarm', (_e, id, patch) => updateAlarm(id, patch));
ipcMain.handle('cfg:remove-alarm', (_e, id) => removeAlarm(id));
ipcMain.handle('cfg:update-breaks', (_e, patch) => updateBreaks(patch));
ipcMain.handle('cfg:break-now', () => breaks.breakNow());
ipcMain.handle('cfg:break-status', () => breaks.status());
ipcMain.handle('cfg:sounds', () => ({ sounds: listSounds(), urls: Object.fromEntries(listSounds().map((s) => [s, soundUrl(s)])) }));
ipcMain.handle('cfg:update-global', (_e, patch) => updateGlobal(patch));
ipcMain.handle('cfg:reset-position', (_e, id) => {
  const c = getClock(id);
  if (!c) return;
  const p = defaultPosition(config.clocks.indexOf(c));
  Object.assign(c, p);
  placeClock(id);
  saveConfig();
  notifySettings();
});

ipcMain.handle('cfg:export', async (_e, id) => {
  const single = id ? getClock(id) : null;
  const data = single
    ? { app: 'desktop-clock', version: 1, clocks: [exportable(single)] }
    : { app: 'desktop-clock', version: 1, clocks: config.clocks.map(exportable) };
  const res = await dialog.showSaveDialog(settingsWin, {
    title: single ? 'Export clock design' : 'Export all clocks',
    defaultPath: single ? 'clock-design.json' : 'desktop-clocks.json',
    filters: [{ name: 'Clock design', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  fs.writeFileSync(res.filePath, JSON.stringify(data, null, 2));
  return { ok: true, path: res.filePath };
});

ipcMain.handle('cfg:import', async () => {
  const res = await dialog.showOpenDialog(settingsWin, {
    title: 'Import clock designs',
    properties: ['openFile'],
    filters: [{ name: 'Clock design', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePaths[0]) return { canceled: true };
  try {
    const data = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
    let list = null;
    if (Array.isArray(data?.clocks)) list = data.clocks;
    else if (data && typeof data === 'object' && ('design' in data || 'fontSize' in data)) list = [data];
    if (!list || !list.length) return { error: 'No clocks found in that file.' };
    let added = 0;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      if (addClock({ ...item, x: undefined, y: undefined })) added++;
    }
    return { ok: true, added };
  } catch (e) {
    return { error: 'Could not read that file: ' + e.message };
  }
});

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------

let tray = null;

function iconImage(size, scaleFactor = 1) {
  return nativeImage.createFromBitmap(drawClockIcon(size), { width: size, height: size, scaleFactor });
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function clockTitle(c, i) {
  if (c.name || c.label) return c.name || c.label;
  if (c.kind === 'stopwatch') return 'Stopwatch';
  if (c.kind === 'timer') return `Timer (${formatDuration(c.timerDuration)})`;
  return c.timeZone ? c.timeZone.split('/').pop().replace(/_/g, ' ') : `Clock ${i + 1} (local)`;
}

const fmtAlarmTime = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

function updateTrayTooltip() {
  if (!tray) return;
  const next = config.alarms.map(nextRing).filter(Boolean).sort((a, b) => a - b)[0];
  const lines = ['Desktop Clock'];
  if (next) lines.push(`Next alarm: ${fmtAlarmTime(next)}`);
  const brk = breakStatusText();
  if (brk) lines.push(brk);
  const text = lines.join('\n');
  if (text !== updateTrayTooltip.last) tray.setToolTip(text);
  updateTrayTooltip.last = text;
}

function updateTrayMenu() {
  if (!tray) return;
  const full = config.clocks.length >= MAX_CLOCKS;
  const add = (kind) => () => { const id = addClock(null, kind); if (id) openSettings(id); };
  const menu = Menu.buildFromTemplate([
    { label: 'Settings…', click: () => openSettings() },
    { type: 'separator' },
    { label: 'Start quick stopwatch', click: () => quickStart('stopwatch') },
    { label: `Start quick timer (${formatDuration(templateFor('timer').timerDuration)})`, click: () => quickStart('timer') },
    { type: 'separator' },
    { label: 'Add clock', enabled: !full, click: add('clock') },
    { label: 'Add stopwatch', enabled: !full, click: add('stopwatch') },
    { label: 'Add timer', enabled: !full, click: add('timer') },
    { label: 'Add alarm…', enabled: config.alarms.length < MAX_ALARMS, click: () => { const id = addAlarm(); if (id) openSettings(id); } },
    { type: 'separator' },
    { label: 'Eye breaks', type: 'checkbox', checked: config.breaks.enabled, click: (item) => updateBreaks({ enabled: item.checked }) },
    { label: 'Take an eye break now', click: () => breaks?.breakNow() },
    { label: 'Eye break settings…', click: () => openSettings('breaks') },
    { type: 'separator' },
    ...config.clocks.map((c, i) => ({
      label: clockTitle(c, i),
      type: 'checkbox',
      checked: c.enabled,
      click: (item) => updateClock(c.id, { enabled: item.checked }),
    })),
    { type: 'separator' },
    { label: 'Show buttons on hover', type: 'checkbox', checked: config.global.hoverButtons, click: (item) => updateGlobal({ hoverButtons: item.checked }) },
    { label: 'Require Ctrl for buttons', type: 'checkbox', checked: config.global.requireCtrl, click: (item) => updateGlobal({ requireCtrl: item.checked }) },
    { label: 'Start with Windows', type: 'checkbox', checked: config.global.startWithWindows, click: (item) => updateGlobal({ startWithWindows: item.checked }) },
    { type: 'separator' },
    { label: 'Open config folder', click: () => require('electron').shell.openPath(path.dirname(configPath)) },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.on('second-instance', () => openSettings());
app.on('window-all-closed', () => { /* keep running in the tray */ });
app.on('before-quit', () => writeConfig());

// During development, print renderer errors in the terminal.
app.on('web-contents-created', (_e, wc) => {
  if (app.isPackaged) return;
  wc.on('console-message', (ev) => {
    if (ev.level === 'warning' || ev.level === 'error') console.log(`[renderer ${ev.level}] ${ev.message} (${ev.sourceId}:${ev.lineNumber})`);
  });
  wc.on('render-process-gone', (_ev, d) => console.log('[renderer gone]', d.reason));
});

app.whenReady().then(() => {
  if (!gotLock) return;
  if (process.platform === 'win32') app.setAppUserModelId('local.desktop-clock');

  // Allow the settings page to list installed fonts.
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'local-fonts');
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'local-fonts'));

  loadConfig();

  tray = new Tray(iconImage(32, 2));
  tray.setToolTip('Desktop Clock');
  tray.on('click', () => openSettings());
  updateTrayMenu();

  for (const c of config.clocks) if (c.enabled) createClockWindow(c);

  // Put clocks back in place and on top after monitors change, sleep or wake.
  // The timer also catches changes that come without an event.
  screen.on('display-added', keepAllClocksSoon);
  screen.on('display-removed', keepAllClocksSoon);
  screen.on('display-metrics-changed', keepAllClocksSoon);
  setInterval(keepAllClocks, KEEP_INTERVAL_MS);

  breaks = createBreaks({
    settings: () => config.breaks,
    changed: () => updateTrayTooltip(),
    setOnTop,
    raiseAbove: () => { for (const a of alerts.values()) if (!a.win.isDestroyed()) setOnTop(a.win, true); }, // alarms stay visible
    preload: path.join(__dirname, 'preload.js'),
    icon: iconImage(64),
  });

  // Timers, alarms and eye breaks. Checking every second also catches up after sleep.
  checkTimersAndAlarms();
  setInterval(() => {
    checkTimersAndAlarms();
    breaks.tick();
    updateTrayTooltip();
  }, CHECK_INTERVAL_MS);
  updateTrayTooltip();

  // Pause background sampling while the desktop can't be captured.
  powerMonitor.on('lock-screen', () => setAdaptPaused(true));
  powerMonitor.on('suspend', () => { setAdaptPaused(true); breaks.onSuspend(); });
  powerMonitor.on('unlock-screen', () => { setAdaptPaused(false); keepAllClocksSoon(); });
  powerMonitor.on('resume', () => { setAdaptPaused(false); keepAllClocksSoon(); });

  if (isFirstRun) {
    writeConfig();
    openSettings();
  }

  // Dev aid: restart automatically when a source file changes, so the running
  // app never lags behind the code. Off in packaged builds; CLOCK_NO_RELOAD=1 disables it.
  if (!app.isPackaged && !process.env.CLOCK_NO_RELOAD && !process.env.CLOCK_SNAPSHOT) {
    // Windows reports metadata-only touches (indexing, antivirus, waking from sleep)
    // as changes too, so compare file contents before restarting.
    const isSource = (f) => /\.(js|html|css)$/.test(f);
    const hashOf = (f) => {
      try { return crypto.createHash('sha1').update(fs.readFileSync(path.join(__dirname, f))).digest('hex'); } catch { return 'missing'; }
    };
    const known = new Map();
    for (const f of fs.readdirSync(__dirname, { recursive: true })) {
      if (isSource(String(f))) known.set(path.normalize(String(f)), hashOf(String(f)));
    }
    let reloadTimer = null;
    fs.watch(__dirname, { recursive: true }, (_ev, name) => {
      if (!name || !isSource(name)) return;
      const file = path.normalize(name);
      const h = hashOf(file);
      if (known.get(file) === h) return;
      known.set(file, h);
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        console.log(`[dev] ${file} changed, restarting…`);
        writeConfig();
        app.relaunch();
        app.exit(0);
      }, 400);
    });
  }

  // Dev aid: CLOCK_SNAPSHOT=<folder> saves a PNG of every window, then quits.
  const snapDir = !app.isPackaged && process.env.CLOCK_SNAPSHOT;
  if (snapDir) {
    if (!settingsWin) openSettings();
    setTimeout(async () => {
      fs.mkdirSync(snapDir, { recursive: true });
      let i = 0;
      const snap = async (win, name) => {
        try {
          fs.writeFileSync(path.join(snapDir, name), (await win.webContents.capturePage()).toPNG());
        } catch (e) {
          console.log(`snapshot ${name} failed: ${e.message}`);
        }
      };
      for (const [id, { win }] of clockWins) {
        console.log(`clock ${i} ${getClock(id).design} bounds=${JSON.stringify(win.getBounds())}`);
        await snap(win, `clock-${i++}.png`);
      }
      let n = 0;
      for (const { win } of alerts.values()) await snap(win, `alert-${n++}.png`);
      if (settingsWin) {
        // CLOCK_SNAPSHOT_SECTION=<title> scrolls the settings form to that section first.
        const section = process.env.CLOCK_SNAPSHOT_SECTION;
        if (section) {
          await settingsWin.webContents.executeJavaScript(
            `[...document.querySelectorAll('.section')].find((s) => s.querySelector('h3').textContent === ${JSON.stringify(section)})?.scrollIntoView()`);
          await new Promise((r) => setTimeout(r, 200));
        }
        await snap(settingsWin, 'settings.png');
      }
      app.quit();
    }, 3000);
  }
});
