'use strict';
// Starts the app in the background and returns immediately, so the terminal
// can be closed. Logs go to desktop-clock.log in the config folder.
const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron'); // in plain Node this is the path to electron.exe

const child = spawn(electron, [path.join(__dirname, '..')], {
  detached: true,
  stdio: 'ignore',
  windowsHide: true,
});
child.unref();
console.log('Desktop Clock started. You can close this terminal.');
