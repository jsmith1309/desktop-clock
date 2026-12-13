// Eye-break scheduling (src/breaks.js), in plain Node: electron and the clock are faked.
// Run with: npm test
const Module = require('module');
let idle = 'active';
class FakeWin {
  constructor() { this.destroyed = false; this.webContents = {}; FakeWin.all.push(this); }
  on() {} once() {} loadFile() {} setBounds() {} show() {} showInactive() {} focus() {}
  isDestroyed() { return this.destroyed; } destroy() { this.destroyed = true; } isVisible() { return true; }
}
FakeWin.all = [];
const fakeElectron = {
  BrowserWindow: FakeWin,
  screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }), getDisplayNearestPoint: () => ({ id: 1, workArea: { x: 0, y: 0, width: 1000, height: 800 } }), getAllDisplays: () => [
    { id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 }, workArea: { x: 0, y: 0, width: 1000, height: 760 } },
    { id: 2, bounds: { x: 1000, y: 0, width: 800, height: 600 }, workArea: { x: 1000, y: 0, width: 800, height: 600 } },
  ] },
  powerMonitor: { getSystemIdleState: () => idle },
  ipcMain: { handle() {}, on() {} },
};
const origLoad = Module._load;
Module._load = (req, ...rest) => (req === 'electron' ? fakeElectron : origLoad(req, ...rest));
let now = 1_000_000;
Date.now = () => now;
const { createBreaks, DEFAULT_BREAKS } = require('../src/breaks');
console.log = () => {};

const cfg = { ...DEFAULT_BREAKS, enabled: true, intervalMinutes: 20, durationSeconds: 20, warnSeconds: 10 };
const b = createBreaks({ settings: () => cfg, changed() {}, setOnTop() {}, raiseAbove() {}, preload: '', icon: null });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}\n`); };
const min = 60000;
const tickFor = (ms) => { const end = now + ms; while (now < end) { now += 1000; b.tick(); } };

b.tick();
check('schedules 20 min ahead', b.status().nextAt === now + 20 * min);
tickFor(12 * min);
idle = 'idle'; tickFor(8 * min);           // away (idle state) through the planned break time
check('no break while away', b.status().state === 'waiting' && b.status().away);
idle = 'active'; b.tick();
check('back: full interval from return', b.status().nextAt === now + 20 * min, `in ${(b.status().nextAt - now) / min} min`);
tickFor(5 * min);
idle = 'locked'; tickFor(30 * min);        // locked
idle = 'active'; b.tick();
check('after locking: full interval again', b.status().nextAt === now + 20 * min);
tickFor(10 * min);
b.onSuspend(); now += 3 * 3600000;          // asleep for 3 hours
b.tick();
check('after sleep: full interval, no instant break', b.status().state === 'waiting' && b.status().nextAt === now + 20 * min);
tickFor(20 * min - 9000);
check('warning 10 s before', b.status().state === 'warning');
const live = () => FakeWin.all.filter((w) => !w.destroyed).length;
check('one warning notice per screen', live() === 2, `${live()} open`);
tickFor(9000);
check('break at 20 min', b.status().state === 'break');
check('notices closed, one break screen per screen', live() === 2, `${live()} open`);
tickFor(21000);
check('break over after 20 s, next in 20 min', b.status().state === 'waiting' && Math.abs(b.status().nextAt - (now + 20 * min)) <= 1000);
idle = 'idle'; now += 1000; b.tick();      // idle right after a break doesn't break anything
check('going away after a break is fine', b.status().away);
process.exit(fails ? 1 : 0);
