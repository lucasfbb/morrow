'use strict';
// window.quick: the only bridge between the floating button's two pages and the main process.
const { contextBridge, ipcRenderer } = require('electron');

const SEND = [
  'ready', 'card', 'cleared', 'hover', 'close', // both pages, the panel
  'toggle', 'menu', 'drag', 'drop', 'size', 'minimize', 'restore', 'recording', 'audio', 'mic-error', // the button
  'send', 'cancel', 'area', 'undo', 'open', 'mic', 'retry', 'edit', 'write', // the request
  'download', 'cancel-download', 'hide', 'assistant', 'app', 'mic-settings', 'seen',
];
const HEAR = ['state', 'view', 'look', 'record'];
contextBridge.exposeInMainWorld('quick', {
  lang: (() => { try { return ipcRenderer.sendSync('i18n:lang'); } catch { return 'pt-BR'; } })(),
  send: (what, data) => { if (SEND.includes(what)) ipcRenderer.send(`quick:${what}`, data); },
  canRecord: () => ipcRenderer.invoke('quick:can-record'),
  on: (what, cb) => { if (HEAR.includes(what)) ipcRenderer.on(`quick:${what}`, (e, data) => cb(data)); },
});
