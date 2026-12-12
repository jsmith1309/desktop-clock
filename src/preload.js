'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  clock: {
    get: () => ipcRenderer.invoke('clock:get'),
    onConfig: (cb) => ipcRenderer.on('clock:config', (_e, p) => cb(p)),
    onHoverOut: (cb) => ipcRenderer.on('clock:hover-out', () => cb()),
    onAdapt: (cb) => ipcRenderer.on('clock:adapt', (_e, a) => cb(a)),
    hover: () => ipcRenderer.send('clock:hover'),
    interactive: (on) => ipcRenderer.send('clock:interactive', !!on),
    fit: (w, h) => ipcRenderer.send('clock:fit', w, h),
    dragStart: () => ipcRenderer.send('clock:drag-start'),
    dragMove: () => ipcRenderer.send('clock:drag-move'),
    dragEnd: () => ipcRenderer.send('clock:drag-end'),
    openSettings: () => ipcRenderer.send('clock:open-settings'),
    hide: () => ipcRenderer.send('clock:hide'),
    toggleOnTop: () => ipcRenderer.send('clock:toggle-on-top'),
    resizeStep: (dir) => ipcRenderer.send('clock:resize-step', dir),
  },
  settings: {
    get: () => ipcRenderer.invoke('cfg:get'),
    updateClock: (id, patch) => ipcRenderer.invoke('cfg:update-clock', id, patch),
    addClock: (copyFromId) => ipcRenderer.invoke('cfg:add-clock', copyFromId || null),
    removeClock: (id) => ipcRenderer.invoke('cfg:remove-clock', id),
    updateGlobal: (patch) => ipcRenderer.invoke('cfg:update-global', patch),
    resetPosition: (id) => ipcRenderer.invoke('cfg:reset-position', id),
    exportConfig: (id) => ipcRenderer.invoke('cfg:export', id || null),
    importConfig: () => ipcRenderer.invoke('cfg:import'),
    onChanged: (cb) => ipcRenderer.on('cfg:changed', (_e, cfg) => cb(cfg)),
    onSelect: (cb) => ipcRenderer.on('cfg:select', (_e, id) => cb(id)),
    getAdapt: () => ipcRenderer.invoke('cfg:get-adapt'),
    onAdapt: (cb) => ipcRenderer.on('cfg:adapt', (_e, id, a) => cb(id, a)),
  },
});
