'use strict';
const settingsApi = window.api.settings;

const $list = document.getElementById('list');
const $form = document.getElementById('form');
const $global = document.getElementById('global');
const $status = document.getElementById('status');

let config = null;
let selectedId = new URLSearchParams(location.search).get('select') || null;
let formClockId = null;
let refs = [];        // { f, row, input, out }
let sectionRefs = []; // { s, el }

const DESIGN_NAMES = { text: 'Text', dots: 'Dot matrix', analog: 'Analog', binary: 'Binary' };

const pct = (v) => Math.round(v * 100) + '%';
const px = (v) => v + 'px';
const times = (v) => '×' + Number(v).toFixed(2);

const isText = (c) => c.design === 'text';
const hasTime = (c) => c.show !== 'date';
const hasDate = (c) => c.show !== 'time';
const isAuto = (c) => c.colorMode === 'auto';

const SECTIONS = [
  {
    title: 'Clock',
    fields: [
      { key: 'name', label: 'Name (this list only)', type: 'text', placeholder: 'e.g. Work clock' },
      { key: 'design', label: 'Design', type: 'select', options: Object.entries(DESIGN_NAMES) },
      { key: 'alwaysOnTop', label: 'Always on top', type: 'checkbox' },
      { key: 'show', label: 'Show', type: 'select', options: [['both', 'Time and date'], ['time', 'Time only'], ['date', 'Date only']] },
      { key: 'timeZone', label: 'Time zone', type: 'tz' },
      { key: 'locale', label: 'Language / format', type: 'locale' },
      { key: 'label', label: 'Caption', type: 'text', placeholder: 'Shown with the clock, e.g. Tokyo' },
      { key: 'labelPosition', label: 'Caption position', type: 'select', options: [['above', 'Above'], ['below', 'Below']], showIf: (c) => !!c.label },
    ],
  },
  {
    title: 'Time and date format',
    fields: [
      { key: 'hourFormat', label: 'Hours', type: 'select', options: [['auto', 'Follow language'], ['12', '12-hour'], ['24', '24-hour']], showIf: hasTime },
      { key: 'showSeconds', label: 'Seconds', type: 'checkbox', showIf: hasTime },
      { key: 'showAmPm', label: 'AM/PM', type: 'checkbox', showIf: (c) => hasTime(c) && c.design !== 'analog' },
      { key: 'leadingZero', label: 'Leading zero (09:05)', type: 'checkbox', showIf: (c) => hasTime(c) && c.design !== 'analog' },
      { key: 'blinkColons', label: 'Blinking colons', type: 'checkbox', showIf: (c) => hasTime(c) && (isText(c) || c.design === 'dots') },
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
      { key: 'fontFamily', label: 'Font', type: 'font', showIf: (c) => isText(c) || hasDate(c) || !!c.label },
      { key: 'fontWeight', label: 'Weight', type: 'range', min: 100, max: 900, step: 100, showIf: (c) => isText(c) || hasDate(c) || !!c.label },
      { key: 'italic', label: 'Italic', type: 'checkbox', showIf: (c) => isText(c) || hasDate(c) || !!c.label },
      { key: 'letterSpacing', label: 'Letter spacing', type: 'range', min: -0.1, max: 0.5, step: 0.01, fmt: (v) => v + 'em', showIf: (c) => isText(c) || hasDate(c) || !!c.label },
      { key: 'secondsScale', label: 'Seconds size', type: 'range', min: 0.3, max: 1, step: 0.05, fmt: times, showIf: (c) => hasTime(c) && c.showSeconds && (isText(c) || c.design === 'dots') },
      { key: 'ampmScale', label: 'AM/PM size', type: 'range', min: 0.2, max: 1, step: 0.05, fmt: times, showIf: (c) => hasTime(c) && c.showAmPm && (isText(c) || c.design === 'dots') },
      { key: 'dateScale', label: 'Date and caption size', type: 'range', min: 0.1, max: 1.5, step: 0.05, fmt: times, showIf: (c) => hasDate(c) || !!c.label },
      { key: 'align', label: 'Alignment', type: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right (grows to the left)']] },
    ],
  },
  {
    title: 'Color',
    fields: [
      { key: 'colorMode', label: 'Color mode', type: 'select', options: [['fixed', 'Fixed color'], ['auto', 'Auto: adapt to the background']] },
      { key: '_adapt', label: 'Right now', type: 'info', showIf: isAuto },
      { key: 'lightColor', label: 'Color on dark backgrounds', type: 'color', showIf: isAuto },
      { key: 'darkColor', label: 'Color on light backgrounds', type: 'color', showIf: isAuto },
      { key: 'autoOutline', label: 'Outline on busy backgrounds', type: 'checkbox', showIf: isAuto },
      { key: 'color', label: 'Color', type: 'color', showIf: (c) => !isAuto(c) },
      { key: 'useGradient', label: 'Gradient', type: 'checkbox', showIf: (c) => !isAuto(c) },
      { key: 'color2', label: 'Second color', type: 'color', showIf: (c) => !isAuto(c) && c.useGradient },
      { key: 'gradientAngle', label: 'Gradient angle', type: 'range', min: 0, max: 360, step: 5, fmt: (v) => v + '°', showIf: (c) => !isAuto(c) && c.useGradient },
      { key: 'accentColor', label: 'Second hand', type: 'color', showIf: (c) => c.design === 'analog' && c.showSeconds },
      { key: 'dotsUnlitOpacity', label: 'Unlit dots', type: 'range', min: 0, max: 0.5, step: 0.01, fmt: pct, showIf: (c) => c.design === 'dots' || c.design === 'binary' },
      { key: 'textOpacity', label: 'Clock opacity', type: 'range', min: 0.05, max: 1, step: 0.01, fmt: pct },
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

function clockTitle(c, i) {
  return c.name || c.label || (c.timeZone ? c.timeZone.split('/').pop().replace(/_/g, ' ') : `Clock ${i + 1} (local)`);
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
    li.append(cb, sw, el('span', { class: 'name' }, clockTitle(c, i)), el('span', { class: 'meta' }, (c.alwaysOnTop ? '📌 ' : '') + (DESIGN_NAMES[c.design] || '')));
    li.addEventListener('click', () => select(c.id));
    return li;
  }));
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
  if (!c.enabled) return 'Clock is hidden.';
  const a = adaptById[c.id];
  if (!a) return 'Measuring the background…';
  return a.dark
    ? `Background is light, so using the "on light backgrounds" color${a.busy ? ', plus an outline (busy background)' : ''}.`
    : `Background is dark, so using the "on dark backgrounds" color${a.busy ? ', plus an outline (busy background)' : ''}.`;
}

function setValue(ref, v) {
  const { f, input, out } = ref;
  if (f.type === 'info') {
    input.textContent = adaptText(sel());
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
  if (f.type === 'range') return Number(input.value);
  return f.type === 'text' || f.type === 'font' || f.type === 'locale' ? input.value.trim() : input.value;
}

function renderForm() {
  const c = sel();
  formClockId = c ? c.id : null;
  refs = [];
  sectionRefs = [];
  $form.replaceChildren();
  if (!c) {
    $form.append(el('p', { class: 'empty' }, 'No clocks yet. Click "Add" to create one.'));
    return;
  }
  for (const s of SECTIONS) {
    const sec = el('div', { class: 'section' }, el('h3', {}, s.title));
    sectionRefs.push({ s, el: sec });
    for (const f of s.fields) {
      const input = makeInput(f);
      const out = f.type === 'range' ? el('output') : null;
      const control = el('div', { class: 'control' }, input);
      if (out) control.append(out);
      const row = el('label', { class: 'row' }, el('span', { class: 'lbl' }, f.label), control);
      const ref = { f, row, input, out };
      refs.push(ref);
      setValue(ref, c[f.key]);
      input.addEventListener(f.type === 'checkbox' ? 'change' : 'input', () => onFieldChange(ref));
      sec.append(row);
    }
    if (s.actions) {
      const bar = el('div', { class: 'buttons', style: 'padding: 8px 0 4px' });
      for (const [label, fn] of s.actions) {
        const b = el('button', {}, label);
        b.addEventListener('click', () => { const cur = sel(); if (cur) fn(cur); });
        bar.append(b);
      }
      sec.append(bar);
    }
    $form.append(sec);
  }
  updateVisibility();
}

function updateVisibility() {
  const c = sel();
  if (!c) return;
  for (const { s, el: sec } of sectionRefs) sec.hidden = !!s.showIf && !s.showIf(c);
  for (const { f, row } of refs) row.hidden = !!f.showIf && !f.showIf(c);
}

function onFieldChange(ref) {
  const c = sel();
  if (!c) return;
  const v = getValue(ref);
  const patch = { [ref.f.key]: v };
  // Switching to Auto: keep the current color as one of the two auto colors.
  if (ref.f.key === 'colorMode' && v === 'auto' && c.colorMode !== 'auto') {
    if (hexLuminance(c.color) > 0.18) patch.lightColor = c.color;
    else patch.darkColor = c.color;
    delete adaptById[c.id];
  }
  Object.assign(c, patch);
  if (ref.out) ref.out.textContent = ref.f.fmt ? ref.f.fmt(v) : String(v);
  settingsApi.updateClock(c.id, patch);
  if (Object.keys(patch).length > 1) refreshValues();
  updateVisibility();
  if (['name', 'label', 'timeZone', 'design', 'enabled', 'color', 'alwaysOnTop', 'colorMode', 'lightColor', 'darkColor'].includes(ref.f.key)) renderList();
}

function refreshValues() {
  const c = sel();
  if (!c) return;
  for (const ref of refs) {
    if (ref.input === document.activeElement && ref.f.type !== 'checkbox') continue;
    setValue(ref, c[ref.f.key]);
  }
  updateVisibility();
}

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
  renderList();
  renderForm();
}

function onConfig(cfg) {
  config = cfg;
  if (!sel()) selectedId = config.clocks[0]?.id || null;
  renderList();
  if (formClockId !== selectedId) renderForm();
  else refreshValues();
  for (const cb of $global.querySelectorAll('input[data-key]')) cb.checked = !!config.global[cb.dataset.key];
}

async function doExport(id) {
  const res = await settingsApi.exportConfig(id);
  if (res?.ok) flash('Saved to ' + res.path);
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

document.getElementById('add').addEventListener('click', async () => {
  const id = await settingsApi.addClock(null);
  if (!id) return flash('Clock limit reached.');
  config = await settingsApi.get();
  select(id);
});
document.getElementById('dup').addEventListener('click', async () => {
  const c = sel();
  if (!c) return;
  const id = await settingsApi.addClock(c.id);
  if (!id) return flash('Clock limit reached.');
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
  select(config.clocks[Math.min(i, config.clocks.length - 1)]?.id || null);
});
document.getElementById('import').addEventListener('click', async () => {
  const res = await settingsApi.importConfig();
  if (res?.error) flash(res.error);
  else if (res?.ok) {
    flash(`Imported ${res.added} clock${res.added === 1 ? '' : 's'}.`);
    config = await settingsApi.get();
    select(config.clocks[config.clocks.length - 1]?.id || null);
  }
});
document.getElementById('export-all').addEventListener('click', () => doExport(null));

settingsApi.onChanged(onConfig);
settingsApi.onSelect((id) => select(id));
settingsApi.onAdapt((id, a) => {
  adaptById[id] = a;
  if (id === selectedId) for (const ref of refs) if (ref.f.type === 'info') setValue(ref);
});

function hexLuminance(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

(async () => {
  config = await settingsApi.get();
  adaptById = await settingsApi.getAdapt();
  if (!sel()) selectedId = config.clocks[0]?.id || null;
  renderGlobal();
  renderList();
  renderForm();
  loadFonts();
})();
