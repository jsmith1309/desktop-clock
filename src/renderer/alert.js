'use strict';
const alertApi = window.api.alert;
const $ = (id) => document.getElementById(id);

function fmtTimeOfDay(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const at = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function startSound(p) {
  const audio = $('sound');
  if (!p.soundUrl) return;
  audio.src = p.soundUrl;
  audio.play().catch((e) => {
    if (e.name !== 'AbortError') console.warn('Could not play the alert sound:', e.message); // AbortError: dismissed before it started
  });
  setTimeout(() => audio.pause(), p.soundMaxMs || 600000);
}

function act(name) {
  $('sound').pause();
  alertApi.action(name);
}

(async () => {
  const p = await alertApi.get();
  if (!p) return;
  const late = Date.now() - p.at > 60000;
  if (p.type === 'timer') {
    $('kind').textContent = 'Timer';
    $('big').textContent = p.heading;
    $('title').textContent = p.title === 'Timer' ? `${fmtDuration(p.duration)} timer` : `${p.title} (${fmtDuration(p.duration)})`;
    $('note').textContent = late ? `Ended at ${at(p.at)}` : '';
    $('second').textContent = `Restart ${fmtDuration(p.duration)}`;
    $('second').onclick = () => act('restart');
  } else {
    $('kind').textContent = p.heading;
    $('big').textContent = p.time ? fmtTimeOfDay(p.time) : '';
    $('title').textContent = p.title;
    $('note').textContent = late ? `Was due at ${at(p.at)}` : '';
    $('second').textContent = `Snooze ${p.snoozeMinutes} min`;
    $('second').onclick = () => act('snooze');
  }
  document.title = `${p.title} - Desktop Clock`;
  $('dismiss').onclick = () => act('dismiss');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') act('dismiss'); });
  startSound(p);
})();
