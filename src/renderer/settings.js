'use strict';
const settingsApi = window.api.settings;

const $list = document.getElementById('list');
const $alarms = document.getElementById('alarms');
const $breaks = document.getElementById('breaks');
const $form = document.getElementById('form');
const $global = document.getElementById('global');
const $status = document.getElementById('status');
const $preview = document.getElementById('preview');

let config = null;
let selectedId = new URLSearchParams(location.search).get('select') || null; // a clock/widget id or an alarm id
let formId = null;
let refs = [];        // { f, row, input, out }
let sectionRefs = []; // { s, el }
let actionRefs = [];  // { label, button }
let sounds = { sounds: [], urls: {} };

const DESIGN_NAMES = { text: 'Text', dots: 'Dot matrix', analog: 'Analog', binary: 'Binary' };
const WIDGET_DESIGNS = [['text', 'Text'], ['dots', 'Dot matrix']];
const KIND_NAMES = { clock: 'Clock', stopwatch: 'Stopwatch', timer: 'Timer' };

const pct = (v) => Math.round(v * 100) + '%';
const px = (v) => v + 'px';
const times = (v) => '×' + Number(v).toFixed(2);

const kindOf = (c) => c.kind || 'clock';
const isClock = (c) => kindOf(c) === 'clock';
const isStopwatch = (c) => kindOf(c) === 'stopwatch';
const isTimer = (c) => kindOf(c) === 'timer';
const isWidget = (c) => !isClock(c);
const isText = (c) => c.design === 'text' || (isWidget(c) && c.design !== 'dots');
const hasTime = (c) => isClock(c) && c.show !== 'date';
const hasDate = (c) => isClock(c) && c.show !== 'time';
const hasSmallText = (c) => hasDate(c) || !!c.label || isWidget(c); // date, caption, laps or timer status
const isAuto = (c) => c.colorMode === 'auto';

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function fmtMs(ms, tenths) {
  const base = fmtDuration(Math.floor(ms / 1000));
  return tenths ? `${base}.${Math.floor((ms % 1000) / 100)}` : base;
}

const fmtClockTime = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function fmtTimeOfDay(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// Weekdays in Monday-first order, with their getDay() numbers.
const WEEK = [1, 2, 3, 4, 5, 6, 0].map((d) => ({
  d,
  short: new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: 'short' }), // 7 Jan 2024 was a Sunday
}));

function daysText(days) {
  const set = [...days].sort().join(',');
  if (!days.length) return 'Once';
  if (set === '0,1,2,3,4,5,6') return 'Every day';
  if (set === '1,2,3,4,5') return 'Weekdays';
  if (set === '0,6') return 'Weekends';
  return WEEK.filter((w) => days.includes(w.d)).map((w) => w.short).join(' ');
}

function soundLabel(file) {
  const m = /^(Alarm|Ring)0*(\d+)\.wav$/i.exec(file);
  return m ? `${m[1]} ${m[2]}` : file.replace(/\.wav$/i, '');
}

// ---------------------------------------------------------------------------
// Form definitions
// ---------------------------------------------------------------------------

// "Set as default" and "Restore built-in default", shared by the stopwatch and timer sections.
const KIND_PLURAL = { stopwatch: 'stopwatches', timer: 'timers' };
const DEFAULT_ACTIONS = [
  null,
  ['Set as default', async (c) => {
    if (await settingsApi.setDefault(c.id)) flash(`Saved as the default for new ${KIND_PLURAL[c.kind]} and the quick button.`);
  }],
  ['Restore built-in default', async (c) => {
    await settingsApi.restoreDefault(c.kind);
    flash(`New ${KIND_PLURAL[c.kind]} use the built-in default again.`);
  }, (c) => !!config.defaults?.[c.kind]],
];

const SECTIONS = [
  {
    title: 'General',
    fields: [
      { key: 'name', label: 'Name (this list only)', type: 'text', placeholder: 'e.g. Work clock' },
      { key: 'kind', label: 'Type', type: 'select', options: Object.entries(KIND_NAMES) },
      { key: 'design', label: 'Design', type: 'select', options: Object.entries(DESIGN_NAMES), showIf: isClock },
      { key: 'design', label: 'Design', type: 'select', options: WIDGET_DESIGNS, showIf: isWidget },
      { key: 'alwaysOnTop', label: 'Always on top', type: 'checkbox' },
      { key: 'show', label: 'Show', type: 'select', options: [['both', 'Time and date'], ['time', 'Time only'], ['date', 'Date only']], showIf: isClock },
      { key: 'timeZone', label: 'Time zone', type: 'tz', showIf: isClock },
      { key: 'locale', label: 'Language / format', type: 'locale', showIf: isClock },
      { key: 'label', label: 'Caption', type: 'text', placeholder: 'Shown with it, e.g. Tokyo or Tea' },
      { key: 'labelPosition', label: 'Caption position', type: 'select', options: [['above', 'Above'], ['below', 'Below']], showIf: (c) => !!c.label },
    ],
  },
  {
    title: 'Stopwatch',
    showIf: isStopwatch,
    fields: [
      { key: '_quick', label: 'Quick stopwatch', type: 'info', showIf: (c) => c.quick, text: () => 'Started by the clocks\' stopwatch button. It follows your default: use Set as default to keep changes.' },
      { key: '_status', label: 'Now', type: 'info', live: true, text: (c) => widgetStatus(c) },
      { key: 'swFraction', label: 'Fractions of a second', type: 'select', options: [['none', 'None'], ['tenths', 'Tenths (0.1)'], ['hundredths', 'Hundredths (0.01)']] },
      { key: 'lapsShown', label: 'Laps shown', type: 'range', min: 0, max: 10, step: 1, fmt: (v) => (v ? String(v) : 'None') },
      { key: 'leadingZero', label: 'Leading zero (05:09)', type: 'checkbox' },
    ],
    actions: [
      [(c) => (c.swStartedAt != null ? 'Pause' : 'Start'), (c) => settingsApi.widgetAction(c.id, 'toggle')],
      ['Lap', (c) => settingsApi.widgetAction(c.id, 'lap')],
      ['Reset', (c) => settingsApi.widgetAction(c.id, 'reset')],
      ...DEFAULT_ACTIONS,
    ],
  },
  {
    title: 'Timer',
    showIf: isTimer,
    fields: [
      { key: '_quick', label: 'Quick timer', type: 'info', showIf: (c) => c.quick, text: () => 'Started by the clocks\' timer button. It follows your default: use Set as default to keep changes.' },
      { key: '_status', label: 'Now', type: 'info', live: true, text: (c) => widgetStatus(c) },
      { key: 'timerDuration', label: 'Duration (h : m : s)', type: 'duration' },
      { key: 'timerSound', label: 'Sound', type: 'sound' },
      { key: 'timerShowEnd', label: 'Show when it ends', type: 'checkbox' },
      { key: 'leadingZero', label: 'Leading zero (05:00)', type: 'checkbox' },
    ],
    actions: [
      [(c) => (c.timerEndsAt != null ? 'Pause' : 'Start'), (c) => settingsApi.widgetAction(c.id, 'toggle')],
      ['+1 min', (c) => settingsApi.widgetAction(c.id, 'add-minute')],
      ['Reset', (c) => settingsApi.widgetAction(c.id, 'reset')],
      ...DEFAULT_ACTIONS,
    ],
  },
  {
    title: 'Time and date format',
    showIf: isClock,
    fields: [
      { key: 'hourFormat', label: 'Hours', type: 'select', options: [['auto', 'Follow language'], ['12', '12-hour'], ['24', '24-hour']], showIf: hasTime },
      { key: 'showSeconds', label: 'Seconds', type: 'checkbox', showIf: hasTime },
      { key: 'showAmPm', label: 'AM/PM', type: 'checkbox', showIf: (c) => hasTime(c) && c.design !== 'analog' },
      { key: 'leadingZero', label: 'Leading zero (09:05)', type: 'checkbox', showIf: (c) => hasTime(c) && c.design !== 'analog' },
      { key: 'blinkColons', label: 'Blinking colons', type: 'checkbox', showIf: (c) => hasTime(c) && (c.design === 'text' || c.design === 'dots') },
      {
        key: 'dateFormat', label: 'Date', type: 'select', showIf: hasDate,
        options: [['long', 'Long (Monday, 30 November 2026)'], ['dayMonth', 'Day and month (Monday, 30 November)'], ['medium', 'Medium (Mon, Nov 30)'], ['short', 'Short (11/30/2026)'], ['weekday', 'Weekday only']],
      },
    ],
  },
  {
    title: 'Size and type',
    fields: [
      { key: 'fontSize', label: 'Size', type: 'range', min: 10, max: 400, step: 1, fmt: px },
      { key: 'fontFamily', label: 'Font', type: 'font', showIf: (c) => isText(c) || hasSmallText(c) },
      { key: 'fontWeight', label: 'Weight', type: 'range', min: 100, max: 900, step: 100, showIf: (c) => isText(c) || hasSmallText(c) },
      { key: 'italic', label: 'Italic', type: 'checkbox', showIf: (c) => isText(c) || hasSmallText(c) },
      { key: 'letterSpacing', label: 'Letter spacing', type: 'range', min: -0.1, max: 0.5, step: 0.01, fmt: (v) => v + 'em', showIf: (c) => isText(c) || hasSmallText(c) },
      { key: 'secondsScale', label: 'Seconds size', type: 'range', min: 0.3, max: 1, step: 0.05, fmt: times, showIf: (c) => hasTime(c) && c.showSeconds && (c.design === 'text' || c.design === 'dots') },
      { key: 'secondsScale', label: 'Fraction size', type: 'range', min: 0.3, max: 1, step: 0.05, fmt: times, showIf: (c) => isStopwatch(c) && c.swFraction !== 'none' },
      { key: 'ampmScale', label: 'AM/PM size', type: 'range', min: 0.2, max: 1, step: 0.05, fmt: times, showIf: (c) => hasTime(c) && c.showAmPm && (c.design === 'text' || c.design === 'dots') },
      { key: 'dateScale', label: 'Small text size', type: 'range', min: 0.1, max: 1.5, step: 0.05, fmt: times, showIf: hasSmallText },
      { key: 'align', label: 'Alignment', type: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right (grows to the left)']] },
    ],
  },
  {
    title: 'Color',
    fields: [
      { key: 'colorMode', label: 'Color mode', type: 'select', options: [['fixed', 'Fixed color'], ['auto', 'Auto: adapt to the background']] },
      { key: '_adapt', label: 'Right now', type: 'info', text: (c) => adaptText(c), showIf: isAuto },
      { key: 'lightColor', label: 'Color on dark backgrounds', type: 'color', showIf: isAuto },
      { key: 'darkColor', label: 'Color on light backgrounds', type: 'color', showIf: isAuto },
      { key: 'autoOutline', label: 'Outline on busy backgrounds', type: 'checkbox', showIf: isAuto },
      { key: 'color', label: 'Color', type: 'color', showIf: (c) => !isAuto(c) },
      { key: 'useGradient', label: 'Gradient', type: 'checkbox', showIf: (c) => !isAuto(c) },
      { key: 'color2', label: 'Second color', type: 'color', showIf: (c) => !isAuto(c) && c.useGradient },
      { key: 'gradientAngle', label: 'Gradient angle', type: 'range', min: 0, max: 360, step: 5, fmt: (v) => v + '°', showIf: (c) => !isAuto(c) && c.useGradient },
      { key: 'accentColor', label: 'Second hand', type: 'color', showIf: (c) => hasTime(c) && c.design === 'analog' && c.showSeconds },
      { key: 'dotsUnlitOpacity', label: 'Unlit dots', type: 'range', min: 0, max: 0.5, step: 0.01, fmt: pct, showIf: (c) => c.design === 'dots' || (isClock(c) && c.design === 'binary') },
      { key: 'textOpacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.01, fmt: pct },
      { key: 'shadow', label: 'Shadow', type: 'select', options: [['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong outline'], ['glow', 'Glow']] },
    ],
  },
  {
    title: 'Analog face',
    showIf: (c) => c.design === 'analog' && hasTime(c),
    fields: [
      { key: 'analogTicks', label: 'Tick marks', type: 'select', options: [['all', 'Minutes and hours'], ['hours', 'Hours'], ['quarters', '12, 3, 6, 9'], ['none', 'None']] },
      { key: 'analogFace', label: 'Dial outline', type: 'checkbox' },
    ],
  },
  {
    title: 'Background',
    fields: [
      { key: 'bgColor', label: 'Color', type: 'color' },
      { key: 'bgOpacity', label: 'Opacity', type: 'range', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'bgRadius', label: 'Corner radius', type: 'range', min: 0, max: 100, step: 1, fmt: px },
      { key: 'padding', label: 'Padding', type: 'range', min: 0, max: 80, step: 1, fmt: px },
    ],
  },
  {
    title: 'Behavior',
    fields: [
      { key: 'enabled', label: 'Visible', type: 'checkbox' },
      { key: 'dimOnHover', label: 'Dim on mouse-over', type: 'checkbox' },
      { key: 'dimOpacity', label: 'Dimmed opacity', type: 'range', min: 0, max: 1, step: 0.01, fmt: pct, showIf: (c) => c.dimOnHover },
    ],
    actions: [
      ['Reset position', (c) => settingsApi.resetPosition(c.id)],
      ['Export this design…', (c) => doExport(c.id)],
    ],
  },
];

const ALARM_SECTIONS = [
  {
    title: 'Alarm',
    fields: [
      { key: 'enabled', label: 'On', type: 'checkbox' },
      { key: 'time', label: 'Time', type: 'timeofday' },
      { key: 'days', label: 'Repeat', type: 'days' },
      { key: 'label', label: 'Label', type: 'text', placeholder: 'e.g. Stand-up meeting' },
      { key: 'sound', label: 'Sound', type: 'sound' },
      { key: 'snoozeMinutes', label: 'Snooze for', type: 'select', number: true, options: [5, 10, 15, 20, 30].map((m) => [String(m), `${m} minutes`]) },
      { key: '_next', label: 'Next', type: 'info', live: true, text: (a) => alarmNextText(a) },
    ],
    actions: [
      ['Delete alarm', (a) => deleteAlarm(a)],
    ],
  },
];

const BREAKS_ID = 'breaks'; // selectedId of the eye-breaks page
let breakState = null;      // { state, nextAt, endsAt, away } from the main process

const BREAK_SECTIONS = [
  {
    title: 'Eye breaks',
    fields: [
      { key: 'enabled', label: 'On', type: 'checkbox' },
      { key: '_status', label: 'Now', type: 'info', live: true, text: () => breakStatusText() },
      { key: 'intervalMinutes', label: 'Every', type: 'range', min: 1, max: 120, step: 1, fmt: (v) => `${v} min` },
      { key: 'durationSeconds', label: 'For', type: 'range', min: 5, max: 300, step: 5, fmt: (v) => (v < 60 ? `${v} s` : `${Math.floor(v / 60)} min${v % 60 ? ` ${v % 60} s` : ''}`) },
      { key: 'warnSeconds', label: 'Warn before', type: 'select', number: true, options: [['0', 'No warning'], ['5', '5 seconds'], ['10', '10 seconds'], ['30', '30 seconds'], ['60', '1 minute']] },
      { key: 'allowSkip', label: 'Allow Skip and Postpone', type: 'checkbox' },
      { key: 'message', label: 'Message', type: 'text', placeholder: 'Look at something about 20 feet (6 m) away.' },
      { key: '_how', label: 'How it works', type: 'info', text: () => 'Every screen is covered for the break. Time away from the PC (5 minutes without input, locked or asleep) counts as a rest, and the count starts over when you are back.' },
    ],
    actions: [
      ['Take a break now', () => settingsApi.breakNow()],
    ],
  },
];

function breakStatusText() {
  const st = breakState;
  if (!config.breaks.enabled && (!st || st.state !== 'break')) return 'Off';
  if (!st) return '…';
  if (st.state === 'break') return 'On a break now';
  if (st.away) return 'You are away, which counts as a rest. The count starts over when you are back.';
  if (!st.nextAt) return '…';
  const left = Math.max(0, Math.ceil((st.nextAt - Date.now()) / 1000));
  return `Next break in ${fmtDuration(left)}, at ${fmtClockTime(st.nextAt)}`;
}

// Poll the break schedule while its page is open.
async function pollBreaks() {
  if (selectedId === BREAKS_ID) breakState = await settingsApi.breakStatus();
}
setInterval(pollBreaks, 1000);

const GLOBAL_FIELDS = [
  ['hoverButtons', 'Show buttons on hover'],
  ['requireCtrl', 'Require Ctrl to show buttons'],
  ['startWithWindows', 'Start with Windows'],
];

const FALLBACK_FONTS = [
  'Segoe UI', 'Segoe UI Variable Display', 'Segoe UI Semibold', 'Segoe UI Light', 'Bahnschrift', 'Cascadia Code', 'Cascadia Mono',
  'Consolas', 'Arial', 'Arial Black', 'Calibri', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Constantia', 'Corbel',
  'Courier New', 'Franklin Gothic Medium', 'Gabriola', 'Georgia', 'Impact', 'Lucida Console', 'Palatino Linotype',
  'Segoe Print', 'Segoe Script', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana',
];
const LOCALES = [
  'en-US', 'en-GB', 'en-AU', 'en-IN', 'de-DE', 'fr-FR', 'es-ES', 'es-MX', 'it-IT', 'pt-BR', 'pt-PT', 'nl-NL', 'sv-SE', 'da-DK',
  'nb-NO', 'fi-FI', 'pl-PL', 'cs-CZ', 'ru-RU', 'uk-UA', 'tr-TR', 'el-GR', 'ro-RO', 'hu-HU', 'ar-EG', 'he-IL', 'fa-IR',
  'hi-IN', 'bn-BD', 'th-TH', 'vi-VN', 'id-ID', 'ms-MY', 'zh-CN', 'zh-TW', 'ja-JP', 'ko-KR',
];

const TIMEZONES = (() => {
  const now = new Date();
  const ids = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  if (!ids.includes('UTC')) ids.unshift('UTC');
  return ids.map((id) => {
    let off = '';
    try {
      off = new Intl.DateTimeFormat('en-US', { timeZone: id, timeZoneName: 'shortOffset' })
        .formatToParts(now).find((p) => p.type === 'timeZoneName')?.value || '';
    } catch { /* ignore */ }
    return { id, label: `${id.replace(/_/g, ' ')}   (${off.replace('GMT', 'UTC') || 'UTC'})` };
  });
})();

// ---------------------------------------------------------------------------

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

function flash(msg) {
  $status.textContent = msg;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => { $status.textContent = ''; }, 4000);
}

const sel = () => config?.clocks.find((c) => c.id === selectedId) || null;
const selAlarm = () => config?.alarms.find((a) => a.id === selectedId) || null;

// What the form is showing: a clock/widget or an alarm.
function current() {
  if (selectedId === BREAKS_ID && config?.breaks) {
    return { obj: config.breaks, sections: BREAK_SECTIONS, update: (_id, patch) => settingsApi.updateBreaks(patch) };
  }
  const c = sel();
  if (c) return { obj: c, sections: SECTIONS, update: settingsApi.updateClock };
  const a = selAlarm();
  if (a) return { obj: a, sections: ALARM_SECTIONS, update: settingsApi.updateAlarm };
  return null;
}

function clockTitle(c, i) {
  if (c.name || c.label) return c.name || c.label;
  if (isStopwatch(c)) return 'Stopwatch';
  if (isTimer(c)) return `Timer (${fmtDuration(c.timerDuration)})`;
  return c.timeZone ? c.timeZone.split('/').pop().replace(/_/g, ' ') : `Clock ${i + 1} (local)`;
}

function widgetStatus(c) {
  const now = Date.now();
  if (isStopwatch(c)) {
    const running = c.swStartedAt != null;
    const ms = c.swElapsed + (running ? now - c.swStartedAt : 0);
    const laps = c.laps.length ? ` · ${c.laps.length} lap${c.laps.length === 1 ? '' : 's'}` : '';
    if (running) return `Running: ${fmtMs(ms, true)}${laps}`;
    return ms ? `Paused at ${fmtMs(ms, true)}${laps}` : 'Ready';
  }
  if (isTimer(c)) {
    const full = c.timerDuration * 1000;
    if (c.timerEndsAt != null) return `Running: ${fmtDuration(Math.ceil(Math.max(0, c.timerEndsAt - now) / 1000))} left, ends at ${fmtClockTime(c.timerEndsAt)}`;
    if (c.timerRemaining === 0) return "Time's up";
    if (c.timerRemaining != null && c.timerRemaining !== full) return `Paused: ${fmtDuration(Math.ceil(c.timerRemaining / 1000))} left`;
    return `Ready: ${fmtDuration(c.timerDuration)}`;
  }
  return '';
}

// Same rule as nextOccurrence() in main.js.
function alarmNext(a) {
  const times = [];
  if (a.snoozeUntil) times.push(a.snoozeUntil);
  if (a.enabled) {
    const after = Math.max(Date.now(), a.armedAt, a.lastFired);
    const [hh, mm] = a.time.split(':').map(Number);
    const start = new Date(after);
    for (let d = 0; d <= 8; d++) {
      const t = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, hh, mm, 0, 0);
      if (t.getTime() <= after || (a.days.length && !a.days.includes(t.getDay()))) continue;
      times.push(t.getTime());
      break;
    }
  }
  return times.length ? Math.min(...times) : null;
}

function alarmNextText(a) {
  const t = alarmNext(a);
  if (!t) return 'Off';
  const mins = Math.round((t - Date.now()) / 60000);
  const inText = mins < 60 ? `in ${mins} min` : mins < 48 * 60 ? `in ${Math.floor(mins / 60)} h ${mins % 60} min` : '';
  const when = new Date(t).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  return `${when}${inText ? ` (${inText})` : ''}${a.snoozeUntil === t ? ', snoozed' : ''}`;
}

function renderList() {
  $list.replaceChildren(...config.clocks.map((c, i) => {
    const li = el('li', { class: [c.id === selectedId && 'active', !c.enabled && 'off'].filter(Boolean).join(' ') });
    const cb = el('input', { type: 'checkbox', title: 'Visible' });
    cb.checked = c.enabled;
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => settingsApi.updateClock(c.id, { enabled: cb.checked }));
    const sw = el('span', { class: 'swatch' });
    sw.style.background = isAuto(c) ? `linear-gradient(135deg, ${c.lightColor} 50%, ${c.darkColor} 50%)` : c.color;
    const meta = isClock(c) ? DESIGN_NAMES[c.design] || '' : (c.quick ? 'Quick ' + KIND_NAMES[kindOf(c)].toLowerCase() : KIND_NAMES[kindOf(c)]);
    li.append(cb, sw, el('span', { class: 'name' }, clockTitle(c, i)), el('span', { class: 'meta' }, (c.alwaysOnTop ? '📌 ' : '') + meta));
    li.addEventListener('click', () => select(c.id));
    return li;
  }));

  $alarms.replaceChildren(...config.alarms.map((a) => {
    const li = el('li', { class: [a.id === selectedId && 'active', !a.enabled && !a.snoozeUntil && 'off'].filter(Boolean).join(' ') });
    const cb = el('input', { type: 'checkbox', title: 'On' });
    cb.checked = a.enabled;
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => settingsApi.updateAlarm(a.id, { enabled: cb.checked }));
    const name = el('span', { class: 'name' }, el('b', {}, fmtTimeOfDay(a.time)), a.label ? '  ' + a.label : '');
    li.append(cb, name, el('span', { class: 'meta' }, a.snoozeUntil ? 'Snoozed' : daysText(a.days)));
    li.addEventListener('click', () => select(a.id));
    return li;
  }));
  if (!config.alarms.length) $alarms.append(el('li', { class: 'none' }, 'No alarms'));

  const b = config.breaks;
  const li = el('li', { class: [selectedId === BREAKS_ID && 'active', !b.enabled && 'off'].filter(Boolean).join(' ') });
  const cb = el('input', { type: 'checkbox', title: 'On' });
  cb.checked = b.enabled;
  cb.addEventListener('click', (e) => e.stopPropagation());
  cb.addEventListener('change', () => settingsApi.updateBreaks({ enabled: cb.checked }));
  const forText = b.durationSeconds < 60 ? `${b.durationSeconds} s` : fmtDuration(b.durationSeconds);
  li.append(cb, el('span', { class: 'name' }, `Every ${b.intervalMinutes} min for ${forText}`), el('span', { class: 'meta' }, b.enabled ? 'On' : 'Off'));
  li.addEventListener('click', () => select(BREAKS_ID));
  $breaks.replaceChildren(li);

  document.getElementById('dup').disabled = !sel();
  document.getElementById('del').disabled = !sel();
}

function makeInput(f) {
  switch (f.type) {
    case 'select': {
      const s = el('select');
      for (const [v, t] of f.options) s.append(new Option(t, v));
      return s;
    }
    case 'tz': {
      const s = el('select');
      s.append(new Option('Local (system time zone)', ''));
      for (const z of TIMEZONES) s.append(new Option(z.label, z.id));
      return s;
    }
    case 'sound': {
      const s = el('select');
      s.append(new Option('No sound', ''));
      for (const name of sounds.sounds) s.append(new Option(soundLabel(name), name));
      return s;
    }
    case 'duration': {
      const box = el('span', { class: 'duration' });
      for (const [max, title] of [[99, 'Hours'], [59, 'Minutes'], [59, 'Seconds']]) {
        if (box.childElementCount) box.append(el('span', { class: 'colon' }, ':'));
        box.append(el('input', { type: 'number', min: 0, max, step: 1, title }));
      }
      return box;
    }
    case 'days': {
      const box = el('span', { class: 'days' });
      for (const w of WEEK) {
        const cb = el('input', { type: 'checkbox', 'data-day': w.d });
        box.append(el('label', { class: 'day' }, cb, w.short));
      }
      return box;
    }
    case 'timeofday': return el('input', { type: 'time', required: '' });
    case 'checkbox': return el('input', { type: 'checkbox' });
    case 'range': return el('input', { type: 'range', min: f.min, max: f.max, step: f.step });
    case 'color': return el('input', { type: 'color' });
    case 'font': return el('input', { type: 'text', list: 'fonts', spellcheck: 'false', placeholder: 'Segoe UI' });
    case 'locale': return el('input', { type: 'text', list: 'locales', spellcheck: 'false', placeholder: 'System default (e.g. en-US, de-DE, ja-JP)' });
    case 'info': return el('span', { class: 'info' });
    default: return el('input', { type: 'text', placeholder: f.placeholder || '' });
  }
}

let adaptById = {};

function adaptText(c) {
  if (!c.enabled) return 'It is hidden.';
  const a = adaptById[c.id];
  if (!a) return 'Measuring the background…';
  return a.dark
    ? `Background is light, so using the "on light backgrounds" color${a.busy ? ', plus an outline (busy background)' : ''}.`
    : `Background is dark, so using the "on dark backgrounds" color${a.busy ? ', plus an outline (busy background)' : ''}.`;
}

function setValue(ref, v) {
  const { f, input, out } = ref;
  const obj = current()?.obj;
  if (f.type === 'info') {
    if (obj) input.textContent = f.text(obj);
    return;
  }
  if (f.type === 'duration') {
    const [h, m, s] = input.querySelectorAll('input');
    if (![h, m, s].includes(document.activeElement)) {
      h.value = Math.floor(v / 3600);
      m.value = Math.floor((v % 3600) / 60);
      s.value = v % 60;
    }
    return;
  }
  if (f.type === 'days') {
    for (const cb of input.querySelectorAll('input')) cb.checked = v.includes(Number(cb.dataset.day));
    return;
  }
  if (f.type === 'checkbox') input.checked = !!v;
  else {
    const s = v == null ? '' : String(v);
    if (input.tagName === 'SELECT' && ![...input.options].some((o) => o.value === s)) input.append(new Option(s, s));
    input.value = s;
  }
  if (out) out.textContent = f.fmt ? f.fmt(v) : String(v);
}

function getValue(ref) {
  const { f, input } = ref;
  if (f.type === 'checkbox') return input.checked;
  if (f.type === 'range' || f.number) return Number(input.value);
  if (f.type === 'duration') {
    const [h, m, s] = [...input.querySelectorAll('input')].map((i) => Math.max(0, Math.floor(Number(i.value) || 0)));
    return h * 3600 + m * 60 + s;
  }
  if (f.type === 'days') return [...input.querySelectorAll('input:checked')].map((cb) => Number(cb.dataset.day));
  return f.type === 'text' || f.type === 'font' || f.type === 'locale' ? input.value.trim() : input.value;
}

function renderForm() {
  stopPreview();
  const cur = current();
  formId = cur ? selectedId : null;
  refs = [];
  sectionRefs = [];
  actionRefs = [];
  $form.replaceChildren();
  if (!cur) {
    $form.append(el('p', { class: 'empty' }, 'Nothing selected. Add a clock, stopwatch, timer or alarm on the left.'));
    return;
  }
  for (const s of cur.sections) {
    const sec = el('div', { class: 'section' }, el('h3', {}, s.title));
    sectionRefs.push({ s, el: sec });
    for (const f of s.fields) {
      const input = makeInput(f);
      const out = f.type === 'range' ? el('output') : null;
      const control = el('div', { class: 'control' }, input);
      if (out) control.append(out);
      if (f.type === 'sound') control.append(previewButton(input));
      // Days and durations hold several inputs, so they can't sit inside a <label>.
      const row = el(['days', 'duration'].includes(f.type) ? 'div' : 'label', { class: 'row' }, el('span', { class: 'lbl' }, f.label), control);
      const ref = { f, row, input, out };
      refs.push(ref);
      setValue(ref, cur.obj[f.key]);
      input.addEventListener(f.type === 'checkbox' || f.type === 'days' ? 'change' : 'input', () => onFieldChange(ref));
      sec.append(row);
    }
    if (s.actions) {
      const newBar = () => el('div', { class: 'buttons', style: 'padding: 8px 0 4px' });
      let bar = newBar();
      for (const action of s.actions) {
        if (!action) { // start a new row
          if (bar.childElementCount) sec.append(bar);
          bar = newBar();
          continue;
        }
        const [label, fn, enabledIf] = action;
        const b = el('button', {}, typeof label === 'function' ? label(cur.obj) : label);
        if (enabledIf) b.disabled = !enabledIf(cur.obj);
        b.addEventListener('click', () => { const c = current(); if (c) fn(c.obj); });
        actionRefs.push({ label, enabledIf, button: b });
        bar.append(b);
      }
      sec.append(bar);
    }
    $form.append(sec);
  }
  updateVisibility();
}

function updateVisibility() {
  const cur = current();
  if (!cur) return;
  for (const { s, el: sec } of sectionRefs) sec.hidden = !!s.showIf && !s.showIf(cur.obj);
  for (const { f, row } of refs) row.hidden = !!f.showIf && !f.showIf(cur.obj);
}

function onFieldChange(ref) {
  const cur = current();
  if (!cur) return;
  const c = cur.obj;
  const v = getValue(ref);
  if (ref.f.type === 'duration' && v < 1) return; // wait until it is at least a second
  if (ref.f.type === 'timeofday' && !v) return;    // half-typed time
  const patch = { [ref.f.key]: v };
  // Switching to Auto: keep the current color as one of the two auto colors.
  if (ref.f.key === 'colorMode' && v === 'auto' && c.colorMode !== 'auto') {
    if (hexLuminance(c.color) > 0.18) patch.lightColor = c.color;
    else patch.darkColor = c.color;
    delete adaptById[c.id];
  }
  // Stopwatches and timers only come as text or dot matrix.
  if (ref.f.key === 'kind' && v !== 'clock' && !['text', 'dots'].includes(c.design)) patch.design = 'text';
  Object.assign(c, patch);
  if (ref.out) ref.out.textContent = ref.f.fmt ? ref.f.fmt(v) : String(v);
  cur.update(c.id, patch);
  if (Object.keys(patch).length > 1) refreshValues();
  updateVisibility();
  renderList();
}

function refreshValues() {
  const cur = current();
  if (!cur) return;
  for (const ref of refs) {
    if (ref.input === document.activeElement && ref.f.type !== 'checkbox') continue;
    setValue(ref, cur.obj[ref.f.key]);
  }
  for (const { label, enabledIf, button } of actionRefs) {
    if (typeof label === 'function') button.textContent = label(cur.obj);
    if (enabledIf) button.disabled = !enabledIf(cur.obj);
  }
  updateVisibility();
}

// Live lines ("Running: 3:12 left", "Next: …") tick while the window is open.
setInterval(() => {
  if (!current()) return;
  for (const ref of refs) if (ref.f.live) setValue(ref);
}, 250);

// ---------------------------------------------------------------------------
// Sound preview
// ---------------------------------------------------------------------------

let previewing = null; // the button that is playing

function previewButton(select) {
  const b = el('button', { type: 'button', class: 'test' }, 'Test');
  b.addEventListener('click', (e) => {
    e.preventDefault();
    if (previewing === b) return stopPreview();
    stopPreview();
    const url = sounds.urls[select.value];
    if (!url) return;
    $preview.src = url;
    $preview.play().catch(() => flash('Could not play that sound.'));
    previewing = b;
    b.textContent = 'Stop';
  });
  return b;
}

function stopPreview() {
  $preview.pause();
  if (previewing) previewing.textContent = 'Test';
  previewing = null;
}
$preview.addEventListener('ended', stopPreview);

// ---------------------------------------------------------------------------

function renderGlobal() {
  $global.replaceChildren(...GLOBAL_FIELDS.map(([key, label]) => {
    const cb = el('input', { type: 'checkbox', 'data-key': key });
    cb.checked = !!config.global[key];
    cb.addEventListener('change', () => settingsApi.updateGlobal({ [key]: cb.checked }));
    return el('label', { class: 'check' }, cb, label);
  }));
}

function select(id) {
  selectedId = id;
  if (id === BREAKS_ID) pollBreaks();
  renderList();
  renderForm();
}

function firstId() {
  return config.clocks[0]?.id || config.alarms[0]?.id || null;
}

function onConfig(cfg) {
  config = cfg;
  if (!current()) selectedId = firstId();
  renderList();
  if (formId !== selectedId) renderForm();
  else refreshValues();
  for (const cb of $global.querySelectorAll('input[data-key]')) cb.checked = !!config.global[cb.dataset.key];
}

async function doExport(id) {
  const res = await settingsApi.exportConfig(id);
  if (res?.ok) flash('Saved to ' + res.path);
}

async function deleteAlarm(a) {
  if (!confirm(`Delete the ${fmtTimeOfDay(a.time)} alarm${a.label ? ` "${a.label}"` : ''}?`)) return;
  const i = config.alarms.indexOf(a);
  await settingsApi.removeAlarm(a.id);
  config = await settingsApi.get();
  select(config.alarms[Math.min(i, config.alarms.length - 1)]?.id || firstId());
}

async function loadFonts() {
  let families = FALLBACK_FONTS;
  try {
    if (typeof window.queryLocalFonts === 'function') {
      const fonts = await window.queryLocalFonts();
      const set = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
      if (set.length) families = set;
    }
  } catch { /* fall back to the built-in list */ }
  document.getElementById('fonts').replaceChildren(...families.map((f) => new Option(f, f)));
  document.getElementById('locales').replaceChildren(...LOCALES.map((l) => {
    let name = l;
    try { name = new Intl.DisplayNames([l], { type: 'language' }).of(l) || l; } catch { /* ignore */ }
    return new Option(name, l);
  }));
}

async function addWidget(kind) {
  const id = await settingsApi.addClock(null, kind);
  if (!id) return flash('Limit reached (20 clocks, stopwatches and timers).');
  config = await settingsApi.get();
  select(id);
}

document.getElementById('add').addEventListener('click', () => addWidget('clock'));
document.getElementById('add-sw').addEventListener('click', () => addWidget('stopwatch'));
document.getElementById('add-tm').addEventListener('click', () => addWidget('timer'));
document.getElementById('add-alarm').addEventListener('click', async () => {
  const id = await settingsApi.addAlarm();
  if (!id) return flash('Alarm limit reached.');
  config = await settingsApi.get();
  select(id);
});
document.getElementById('dup').addEventListener('click', async () => {
  const c = sel();
  if (!c) return;
  const id = await settingsApi.addClock(c.id);
  if (!id) return flash('Limit reached (20 clocks, stopwatches and timers).');
  config = await settingsApi.get();
  select(id);
});
document.getElementById('del').addEventListener('click', async () => {
  const c = sel();
  if (!c) return;
  const i = config.clocks.indexOf(c);
  if (!confirm(`Remove "${clockTitle(c, i)}"?`)) return;
  await settingsApi.removeClock(c.id);
  config = await settingsApi.get();
  select(config.clocks[Math.min(i, config.clocks.length - 1)]?.id || firstId());
});
document.getElementById('import').addEventListener('click', async () => {
  const res = await settingsApi.importConfig();
  if (res?.error) flash(res.error);
  else if (res?.ok) {
    flash(`Imported ${res.added} item${res.added === 1 ? '' : 's'}.`);
    config = await settingsApi.get();
    select(config.clocks[config.clocks.length - 1]?.id || null);
  }
});
document.getElementById('export-all').addEventListener('click', () => doExport(null));

settingsApi.onChanged(onConfig);
settingsApi.onSelect((id) => select(id));
settingsApi.onAdapt((id, a) => {
  adaptById[id] = a;
  if (id === selectedId) for (const ref of refs) if (ref.f.key === '_adapt') setValue(ref);
});

function hexLuminance(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

(async () => {
  [config, adaptById, sounds] = await Promise.all([settingsApi.get(), settingsApi.getAdapt(), settingsApi.getSounds()]);
  if (!current()) selectedId = firstId();
  renderGlobal();
  renderList();
  renderForm();
  loadFonts();
})();
