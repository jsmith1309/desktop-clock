'use strict';
const breakApi = window.api.breaks;
const $ = (id) => document.getElementById(id);
const mode = new URLSearchParams(location.search).get('mode');

function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m}:${String(s).padStart(2, '0')}` : String(s);
}

(async () => {
  const b = await breakApi.get();
  if (!b) return;
  document.body.className = mode;

  if (mode === 'overlay') {
    $('overlay').hidden = false;
    $('message').textContent = b.message;
    $('skip').hidden = !b.allowSkip;
    $('skip').onclick = () => breakApi.action('skip');
    const total = b.durationSeconds * 1000;
    const update = () => {
      const left = Math.max(0, b.endsAt - Date.now());
      $('count').textContent = fmt(Math.ceil(left / 1000));
      $('fill').style.transform = `scaleX(${left / total})`;
    };
    update();
    setInterval(update, 100);
    // Swallow keys so nothing reaches other apps, except what Skip allows.
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && b.allowSkip) breakApi.action('skip');
      e.preventDefault();
    });
  } else {
    $('pill').hidden = false;
    $('postpone').hidden = !b.allowSkip;
    $('postpone').onclick = () => breakApi.action('postpone');
    $('now').onclick = () => breakApi.action('now');
    const update = () => {
      const left = Math.max(0, Math.ceil((b.startsAt - Date.now()) / 1000));
      $('soon').textContent = `Eye break in ${left} s`;
    };
    update();
    setInterval(update, 250);
  }
})();
