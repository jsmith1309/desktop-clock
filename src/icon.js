'use strict';
// Draws the app icon (a white clock face on a dark disc) at any size.
// Returns straight-alpha BGRA pixels, the layout Electron's nativeImage expects.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function drawClockIcon(size) {
  const k = size / 32; // geometry is designed on a 32px grid
  const c = size / 2;
  const segs = [
    [c, c, c, c - 8.5 * k],         // minute hand (12 o'clock)
    [c, c, c + 6 * k, c + 3 * k],   // hour hand
  ];
  const segDist = (px, py, [x1, y1, x2, y2]) => {
    const dx = x2 - x1, dy = y2 - y1;
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  };
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      const r = Math.hypot(px - c, py - c);
      const disc = clamp(15.5 * k - r, 0, 1);                 // dark backing disc
      let ink = clamp(1.4 * k - Math.abs(r - 12.5 * k), 0, 1); // white ring
      for (const s of segs) ink = Math.max(ink, clamp(1.9 * k - segDist(px, py, s), 0, 1));
      ink *= disc;
      const v = Math.round(32 + (255 - 32) * ink);
      const i = (y * size + x) * 4;
      buf[i] = v; buf[i + 1] = v; buf[i + 2] = v;
      buf[i + 3] = Math.round(255 * Math.max(disc, ink));
    }
  }
  return buf;
}

module.exports = { drawClockIcon };
