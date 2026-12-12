'use strict';
const clockApi = window.api.clock;

const $root = document.getElementById('root');
const $panel = document.getElementById('panel');
const $clock = document.getElementById('clock');
const $bar = document.getElementById('bar');
const $move = document.getElementById('b-move');

let clock = null;
let global = null;
let quickTimer = 300; // seconds the quick-timer button will start
let adapt = null; // { dark, busy } from background sampling (auto color mode)
let fmt = null;
let els = {};
let timer = null;

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

function safeDTF(locale, opts) {
  const attempts = [
    [locale, opts],
    [undefined, opts],
    [undefined, { ...opts, timeZone: undefined }],
  ];
  for (const [l, o] of attempts) {
    try { return new Intl.DateTimeFormat(l, o); } catch { /* try next */ }
  }
  return new Intl.DateTimeFormat();
}

const DATE_FORMATS = {
  long: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
  medium: { weekday: 'short', month: 'short', day: 'numeric' },
  dayMonth: { weekday: 'long', day: 'numeric', month: 'long' },
  short: { year: 'numeric', month: '2-digit', day: '2-digit' },
  weekday: { weekday: 'long' },
};

function buildFormatters(c) {
  const locale = c.locale || undefined;
  const timeZone = c.timeZone || undefined;
  const timeOpts = { timeZone, hour: 'numeric', minute: '2-digit' };
  if (c.showSeconds) timeOpts.second = '2-digit';
  if (c.hourFormat === '12') timeOpts.hour12 = true;
  if (c.hourFormat === '24') timeOpts.hour12 = false;
  const time = safeDTF(locale, timeOpts);
  return {
    time,
    is12: !!time.resolvedOptions().hour12,
    date: safeDTF(locale, { timeZone, ...(DATE_FORMATS[c.dateFormat] || DATE_FORMATS.long) }),
    numeric: safeDTF('en-US', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    // Local time of day, for when a timer ends.
    endTime: safeDTF(locale, { hour: 'numeric', minute: '2-digit', ...(c.hourFormat === 'auto' ? {} : { hour12: c.hourFormat === '12' }) }),
  };
}

const isAsciiDigits = (s) => /^[0-9]+$/.test(s);
const isBlank = (p) => p && p.type === 'literal' && /^[\s‎‏]*$/.test(p.value);

function timeParts(now) {
  let parts = fmt.time.formatToParts(now).map((p) => {
    if (p.type !== 'hour' || !isAsciiDigits(p.value)) return p;
    const n = String(parseInt(p.value, 10));
    return { ...p, value: clock.leadingZero ? n.padStart(2, '0') : n };
  });
  if (!clock.showAmPm) {
    parts = parts.filter((p) => p.type !== 'dayPeriod');
    // Remove spacing left behind where the AM/PM marker was.
    while (parts.length && isBlank(parts[0])) parts.shift();
    while (parts.length && isBlank(parts[parts.length - 1])) parts.pop();
    parts = parts.filter((p, i) => !(isBlank(p) && isBlank(parts[i - 1])));
  }
  return parts;
}

function numericNow(now) {
  const o = {};
  for (const p of fmt.numeric.formatToParts(now)) o[p.type] = p.value;
  return { h: parseInt(o.hour, 10) % 24, m: parseInt(o.minute, 10), s: parseInt(o.second, 10) };
}

// ---------------------------------------------------------------------------
// Styling and DOM
// ---------------------------------------------------------------------------

function rgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

// The colors actually used right now. In auto mode they follow the background.
function ink() {
  const c = clock;
  if (c.colorMode === 'auto') {
    const col = adapt && adapt.dark ? c.darkColor : c.lightColor;
    return { color: col, color2: col, gradient: false };
  }
  return { color: c.color, color2: c.color2, gradient: c.useGradient };
}

// Shadows are drawn in the opposite tone of the text so they always add contrast.
function shadowFilter(kind, inkColor, size) {
  const rgb = luminance(inkColor) > 0.35 ? '0,0,0' : '255,255,255';
  switch (kind) {
    case 'soft': return `drop-shadow(0 1px 2px rgba(${rgb},0.55))`;
    case 'strong': return `drop-shadow(0 0 1px rgba(${rgb},0.95)) drop-shadow(0 1px 4px rgba(${rgb},0.75))`;
    case 'glow': return `drop-shadow(0 0 ${Math.max(2, size / 12)}px ${rgba(inkColor, 0.8)})`;
    default: return 'none';
  }
}
const ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' };

function applyStyles() {
  const c = clock;
  $root.style.setProperty('--align', ALIGN[c.align] || 'center');
  $root.dataset.align = c.align;
  $root.dataset.kind = c.kind || 'clock';
  $root.style.setProperty('--dim', c.dimOnHover ? String(c.dimOpacity) : '1');
  $root.classList.toggle('has-bar', !!global.hoverButtons);
  const pin = document.getElementById('b-pin');
  pin.classList.toggle('on', c.alwaysOnTop);
  pin.title = c.alwaysOnTop ? 'Always on top: on (click to turn off)' : 'Always on top: off (click to turn on)';
  const m = Math.floor(quickTimer / 60), s = quickTimer % 60, h = Math.floor(m / 60);
  const dur = h ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  document.getElementById('b-quick-tm').title = `Start quick timer (${dur})`;

  $panel.style.background = rgba(c.bgColor, c.bgOpacity);
  $panel.style.borderRadius = c.bgRadius + 'px';
  $panel.style.padding = c.padding + 'px';

  const k = ink();
  $clock.classList.toggle('gradient', k.gradient);
  $clock.style.setProperty('--c', k.color);
  $clock.style.setProperty('--c2', k.color2);
  $clock.style.setProperty('--ga', c.gradientAngle + 'deg');
  $clock.style.fontFamily = c.fontFamily || 'Segoe UI';
  $clock.style.fontWeight = String(c.fontWeight);
  $clock.style.fontStyle = c.italic ? 'italic' : 'normal';
  $clock.style.letterSpacing = c.letterSpacing + 'em';
  $clock.style.opacity = String(c.textOpacity);
  let shadow = c.shadow;
  if (c.colorMode === 'auto' && c.autoOutline && adapt && adapt.busy && shadow !== 'glow') shadow = 'strong';
  $clock.style.filter = shadowFilter(shadow, k.color, c.fontSize);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function buildDom() {
  const c = clock;
  $clock.replaceChildren();
  els = {};
  const small = Math.max(8, c.fontSize * c.dateScale) + 'px';
  const addLabel = () => {
    if (!c.label) return;
    els.label = el('div', 'label ink', c.label);
    els.label.style.fontSize = small;
    $clock.append(els.label);
  };

  if (c.labelPosition === 'above') addLabel();
  if (isWidget()) {
    if (c.design === 'dots') {
      els.time = el('canvas', 'face');
      els.ctx = els.time.getContext('2d');
    } else {
      els.time = el('div', 'time ink');
      els.time.style.fontSize = c.fontSize + 'px';
    }
    els.sub = el('div', 'sub ink');
    els.sub.style.fontSize = small;
    $clock.append(els.time, els.sub);
    if (c.labelPosition === 'below') addLabel();
    return;
  }
  if (c.show !== 'date') {
    if (c.design === 'text') {
      els.time = el('div', 'time ink');
      els.time.style.fontSize = c.fontSize + 'px';
    } else {
      els.time = el('canvas', 'face');
      els.ctx = els.time.getContext('2d');
    }
    $clock.append(els.time);
  }
  if (c.show !== 'time') {
    els.date = el('div', 'date ink');
    els.date.style.fontSize = small;
    els.date.style.marginTop = c.show === 'both' ? '0.25em' : '0';
    $clock.append(els.date);
  }
  if (c.labelPosition === 'below') addLabel();
}

// ---------------------------------------------------------------------------
// Designs
// ---------------------------------------------------------------------------

function renderText(now) {
  const frag = document.createDocumentFragment();
  for (const p of timeParts(now)) {
    const span = el('span', 'p-' + p.type, p.value);
    if (p.type === 'literal' && /[:.]/.test(p.value)) span.classList.add('sep');
    if (p.type === 'second' && clock.secondsScale !== 1) span.style.fontSize = clock.secondsScale + 'em';
    if (p.type === 'dayPeriod') span.style.fontSize = clock.ampmScale + 'em';
    frag.append(span);
  }
  els.time.replaceChildren(frag);
}

function sizeCanvas(w, h) {
  const dpr = window.devicePixelRatio || 1;
  const cv = els.time;
  const W = Math.ceil(w * dpr), H = Math.ceil(h * dpr);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
    cv.style.width = Math.ceil(w) + 'px';
    cv.style.height = Math.ceil(h) + 'px';
  }
  const ctx = els.ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

function inkStyle(ctx, w, h) {
  const k = ink();
  if (!k.gradient) return k.color;
  const a = (clock.gradientAngle * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const len = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const g = ctx.createLinearGradient(w / 2 - dx * len, h / 2 - dy * len, w / 2 + dx * len, h / 2 + dy * len);
  g.addColorStop(0, k.color);
  g.addColorStop(1, k.color2);
  return g;
}

// 5x7 dot matrix glyphs.
const GLYPHS = {
  0: [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '],
  1: ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  2: [' ### ', '#   #', '    #', '   # ', '  #  ', ' #   ', '#####'],
  3: ['#####', '   # ', '  #  ', '   # ', '    #', '#   #', ' ### '],
  4: ['   # ', '  ## ', ' # # ', '#  # ', '#####', '   # ', '   # '],
  5: ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
  6: ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '],
  7: ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
  8: [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '],
  9: [' ### ', '#   #', '#   #', ' ####', '    #', '   # ', ' ##  '],
  ':': [' ', ' ', '#', ' ', '#', ' ', ' '],
  '.': [' ', ' ', ' ', ' ', ' ', ' ', '#'],
  A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  P: ['#### ', '#   #', '#   #', '#### ', '#    ', '#    ', '#    '],
  M: ['#   #', '## ##', '# # #', '# # #', '#   #', '#   #', '#   #'],
};

function clockDigits(now) {
  const { h, m, s } = numericNow(now);
  let hh = h;
  if (fmt.is12) hh = h % 12 || 12;
  const pad = (n) => String(n).padStart(2, '0');
  return {
    h, m, s,
    hText: clock.leadingZero ? pad(hh) : String(hh),
    mText: pad(m),
    sText: pad(s),
    ampm: fmt.is12 && clock.showAmPm ? (h < 12 ? 'AM' : 'PM') : '',
  };
}

function renderDots(now) {
  const d = clockDigits(now);
  const colonOn = !(clock.blinkColons && now.getSeconds() % 2);
  const items = []; // { ch, scale } ; ch ' ' is a gap
  const push = (str, scale) => { for (const ch of str) items.push({ ch, scale }); };
  push(d.hText, 1);
  push(':', 1);
  push(d.mText, 1);
  if (clock.showSeconds) {
    push(':', clock.secondsScale);
    push(d.sText, clock.secondsScale);
  }
  if (d.ampm) {
    items.push({ ch: ' ', scale: clock.ampmScale });
    push(d.ampm, clock.ampmScale);
  }
  drawDots(items, colonOn);
}

// items: [{ ch, scale }]; ch ' ' is a gap. Characters without a glyph are skipped.
function drawDots(items, colonOn = true) {
  items = items.filter((it) => it.ch === ' ' || GLYPHS[it.ch]);
  const pitch = clock.fontSize / 7;
  let width = 0;
  const layout = items.map((it, i) => {
    const p = pitch * it.scale;
    const cols = it.ch === ' ' ? 1 : GLYPHS[it.ch][0].length;
    const x = width;
    width += cols * p + (i < items.length - 1 ? p : 0);
    return { ...it, p, x };
  });
  const height = 7 * pitch;
  const ctx = sizeCanvas(width, height);
  const lit = inkStyle(ctx, width, height);
  const unlit = rgba(ink().color, clock.dotsUnlitOpacity);

  for (const g of layout) {
    if (g.ch === ' ') continue;
    const rows = GLYPHS[g.ch];
    const y0 = height - 7 * g.p;
    const r = g.p * 0.38;
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < rows[ry].length; rx++) {
        const on = rows[ry][rx] === '#' && (g.ch !== ':' || colonOn);
        if (!on && clock.dotsUnlitOpacity <= 0) continue;
        ctx.fillStyle = on ? lit : unlit;
        ctx.beginPath();
        ctx.arc(g.x + rx * g.p + g.p / 2, y0 + ry * g.p + g.p / 2, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function renderBinary(now) {
  const d = clockDigits(now);
  const h = fmt.is12 ? d.h % 12 || 12 : d.h;
  const cols = [
    [Math.floor(h / 10), 2], [h % 10, 4],
    [Math.floor(d.m / 10), 3], [d.m % 10, 4],
  ];
  if (clock.showSeconds) cols.push([Math.floor(d.s / 10), 3], [d.s % 10, 4]);

  const dot = clock.fontSize / 4.5;
  const gap = dot * 0.35;
  const pairGap = dot * 0.9;
  const width = cols.length * dot + (cols.length - 1) * gap + (cols.length / 2 - 1) * (pairGap - gap);
  const height = 4 * dot + 3 * gap;
  const ctx = sizeCanvas(width, height);
  const lit = inkStyle(ctx, width, height);
  const unlit = rgba(ink().color, Math.max(0.12, clock.dotsUnlitOpacity));

  let x = 0;
  cols.forEach(([value, bits], i) => {
    for (let b = 0; b < bits; b++) {
      const on = (value >> b) & 1;
      const y = height - (b + 1) * dot - b * gap;
      ctx.fillStyle = on ? lit : unlit;
      ctx.beginPath();
      ctx.arc(x + dot / 2, y + dot / 2, dot * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    x += dot + (i % 2 ? pairGap : gap);
  });
}

function renderAnalog(now) {
  const { h, m, s } = numericNow(now);
  const D = clock.fontSize * 2.4;
  const R = D / 2;
  const ctx = sizeCanvas(D, D);
  const fill = inkStyle(ctx, D, D);
  ctx.save();
  ctx.translate(R, R);

  if (clock.analogFace) {
    ctx.beginPath();
    ctx.arc(0, 0, R - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(ink().color, 0.06);
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.025);
    ctx.strokeStyle = rgba(ink().color, 0.45);
    ctx.stroke();
  }

  const step = { all: 1, hours: 5, quarters: 15 }[clock.analogTicks];
  if (step) {
    ctx.strokeStyle = fill;
    ctx.lineCap = 'round';
    for (let i = 0; i < 60; i += step) {
      const major = i % 5 === 0;
      const a = (i / 60) * Math.PI * 2;
      const outer = R * 0.9;
      const inner = R * (i % 15 === 0 ? 0.74 : major ? 0.79 : 0.85);
      ctx.lineWidth = Math.max(1, R * (major ? 0.035 : 0.014));
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * inner, -Math.cos(a) * inner);
      ctx.lineTo(Math.sin(a) * outer, -Math.cos(a) * outer);
      ctx.stroke();
    }
  }

  const hand = (angle, len, width, style, tail = 0) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-Math.sin(angle) * tail, Math.cos(angle) * tail);
    ctx.lineTo(Math.sin(angle) * len, -Math.cos(angle) * len);
    ctx.stroke();
  };
  const TAU = Math.PI * 2;
  hand((((h % 12) + m / 60) / 12) * TAU, R * 0.5, R * 0.075, fill);
  hand(((m + s / 60) / 60) * TAU, R * 0.74, R * 0.05, fill);
  if (clock.showSeconds) hand((s / 60) * TAU, R * 0.82, R * 0.022, clock.accentColor, R * 0.16);

  ctx.beginPath();
  ctx.arc(0, 0, R * 0.05, 0, TAU);
  ctx.fillStyle = clock.showSeconds ? clock.accentColor : fill;
  ctx.fill();
  ctx.restore();
}

const RENDERERS = { text: renderText, dots: renderDots, binary: renderBinary, analog: renderAnalog };

// ---------------------------------------------------------------------------
// Stopwatch and timer. Their state lives in the config as wall-clock times
// (see widgetAction in main.js), so the page only has to read it.
// ---------------------------------------------------------------------------

const isWidget = () => !!clock && (clock.kind === 'stopwatch' || clock.kind === 'timer');

function widgetState(t) {
  const c = clock;
  if (c.kind === 'stopwatch') {
    const running = c.swStartedAt != null;
    return { running, ms: Math.max(0, c.swElapsed + (running ? t - c.swStartedAt : 0)) };
  }
  const full = c.timerDuration * 1000;
  const running = c.timerEndsAt != null;
  const ms = running ? Math.max(0, c.timerEndsAt - t) : (c.timerRemaining ?? full);
  return { running, ms, full, done: !running && c.timerRemaining === 0 };
}

// "H:MM:SS" or "M:SS", plus a fraction such as ".4" or ".42".
// Timers round up, so they show 5:00 at the start and 0:00 only when done.
function durationParts(ms, fraction, { roundUp = false, hours = false } = {}) {
  const total = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const showH = h > 0 || hours;
  const main = (showH ? `${clock.leadingZero ? pad(h) : h}:` : '') + `${showH || clock.leadingZero ? pad(m) : m}:${pad(s)}`;
  let frac = '';
  if (fraction === 'tenths') frac = '.' + Math.floor((ms % 1000) / 100);
  else if (fraction === 'hundredths') frac = '.' + pad(Math.floor((ms % 1000) / 10));
  return { main, frac };
}

function renderWidget(now) {
  const c = clock;
  const st = widgetState(now.getTime());
  $root.classList.toggle('running', st.running);
  $root.classList.toggle('done', !!st.done);
  const { main, frac } = c.kind === 'stopwatch'
    ? durationParts(st.ms, c.swFraction)
    : durationParts(st.ms, 'none', { roundUp: true, hours: st.full >= 3600000 }); // keep the width steady

  if (c.design === 'dots') {
    drawDots([...main].map((ch) => ({ ch, scale: 1 })).concat([...frac].map((ch) => ({ ch, scale: c.secondsScale }))));
  } else if (els.time.dataset.v !== main + frac) {
    els.time.dataset.v = main + frac;
    const f = el('span', 'p-frac', frac);
    f.style.fontSize = c.secondsScale + 'em';
    els.time.replaceChildren(el('span', null, main), f);
  }

  // The line below: recent laps, or the timer's state.
  const lines = [];
  if (c.kind === 'stopwatch') {
    for (let i = c.laps.length - 1; i >= 0 && lines.length < c.lapsShown; i--) {
      const p = durationParts(c.laps[i] - (i ? c.laps[i - 1] : 0), c.swFraction);
      lines.push([`Lap ${i + 1}`, p.main + p.frac]);
    }
  } else if (st.done) lines.push(["Time's up"]);
  else if (st.running && c.timerShowEnd) lines.push(['Ends ' + fmt.endTime.format(new Date(c.timerEndsAt))]);
  else if (!st.running && st.ms !== st.full) lines.push(['Paused']);
  const key = JSON.stringify(lines);
  if (els.sub.dataset.v !== key) {
    els.sub.dataset.v = key;
    els.sub.replaceChildren(...lines.map(([a, b]) => {
      if (b == null) return el('div', null, a);
      const row = el('div', 'lap');
      row.append(el('span', 'n', a), el('span', null, b));
      return row;
    }));
  }
}

// When the display next changes.
function nextDelay(now) {
  if (isWidget()) {
    const st = widgetState(now.getTime());
    if (st.running) {
      if (clock.kind === 'timer') return (st.ms % 1000 || 1000) + 5;
      const step = { tenths: 100, hundredths: 33 }[clock.swFraction] || 1000;
      return step - (st.ms % step) + 2;
    }
  }
  return 1000 - now.getMilliseconds() + 5;
}

function render(now) {
  if (!clock) return;
  if (isWidget()) {
    renderWidget(now);
    fit();
    return;
  }
  $clock.classList.toggle('colon-off', clock.blinkColons && now.getSeconds() % 2 === 1);
  if (els.time) (RENDERERS[clock.design] || renderText)(now);
  if (els.date) {
    const t = fmt.date.format(now);
    if (els.date.textContent !== t) els.date.textContent = t;
  }
  fit();
}

let lastW = 0, lastH = 0;
function fit() {
  const r = $root.getBoundingClientRect();
  const w = Math.ceil(r.width), h = Math.ceil(r.height);
  if (w !== lastW || h !== lastH) {
    lastW = w;
    lastH = h;
    clockApi.fit(w, h);
  }
}

function tick() {
  clearTimeout(timer);
  const now = new Date();
  render(now);
  timer = setTimeout(tick, nextDelay(now));
}

function applyConfig(p) {
  if (!p || !p.clock) return;
  clock = p.clock;
  global = p.global;
  if (Number.isFinite(p.quickTimer)) quickTimer = p.quickTimer;
  if ('adapt' in p) adapt = p.adapt;
  if (clock.colorMode !== 'auto') adapt = null;
  fmt = buildFormatters(clock);
  applyStyles();
  buildDom();
  if (!global.hoverButtons) hideBar();
  tick();
}

// ---------------------------------------------------------------------------
// Mouse: the window is click-through except while the cursor is on the bar.
// ---------------------------------------------------------------------------

let hovered = false;
let barShown = false;
let interactive = false;
let dragging = false;

function setInteractive(on) {
  if (on === interactive) return;
  interactive = on;
  clockApi.interactive(on);
}

function hideBar() {
  barShown = false;
  $root.classList.remove('show-bar');
}

document.addEventListener('mousemove', (e) => {
  if (!clock) return;
  if (!hovered) {
    hovered = true;
    $root.classList.add('hover');
    clockApi.hover();
  }
  if (!barShown && global.hoverButtons && (!global.requireCtrl || e.ctrlKey)) {
    barShown = true;
    $root.classList.add('show-bar');
  }
  if (!dragging) setInteractive(barShown && !!e.target.closest?.('#bar'));
});

clockApi.onHoverOut(() => {
  hovered = false;
  interactive = false;
  $root.classList.remove('hover');
  hideBar();
});

$move.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  dragging = true;
  $move.setPointerCapture(e.pointerId);
  clockApi.dragStart();
});
$move.addEventListener('pointermove', () => { if (dragging) clockApi.dragMove(); });
const endDrag = () => {
  if (!dragging) return;
  dragging = false;
  clockApi.dragEnd();
};
$move.addEventListener('pointerup', endDrag);
$move.addEventListener('lostpointercapture', endDrag);

document.getElementById('b-settings').addEventListener('click', () => clockApi.openSettings());
document.getElementById('b-hide').addEventListener('click', () => clockApi.hide());
document.getElementById('b-pin').addEventListener('click', () => clockApi.toggleOnTop());
document.getElementById('b-smaller').addEventListener('click', () => clockApi.resizeStep(-1));
document.getElementById('b-bigger').addEventListener('click', () => clockApi.resizeStep(1));
document.getElementById('b-start').addEventListener('click', () => clockApi.action('toggle'));
document.getElementById('b-lap').addEventListener('click', () => clockApi.action('lap'));
document.getElementById('b-reset').addEventListener('click', () => clockApi.action('reset'));
document.getElementById('b-plus').addEventListener('click', () => clockApi.action('add-minute'));
document.getElementById('b-quick-sw').addEventListener('click', () => clockApi.quick('stopwatch'));
document.getElementById('b-quick-tm').addEventListener('click', () => clockApi.quick('timer'));
$bar.addEventListener('wheel', (e) => clockApi.resizeStep(e.deltaY < 0 ? 1 : -1), { passive: true });

// Re-render when moving to a monitor with a different scale factor.
window.addEventListener('resize', () => render(new Date()));

clockApi.onConfig(applyConfig);
clockApi.onAdapt((a) => {
  adapt = a;
  if (!clock) return;
  applyStyles();
  render(new Date());
});
clockApi.get().then(applyConfig);
