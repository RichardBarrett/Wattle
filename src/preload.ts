// Only loaded by Wattle's local UI, never by WhatsApp Web.
import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('wattle', {
  action: (key: string, value?: unknown) => ipcRenderer.invoke('wattle:action', key, value),
  drop: (files: File[], force: boolean) =>
    ipcRenderer.invoke('wattle:action', 'drop', {
      files: files.map((f) => webUtils.getPathForFile(f)),
      force,
    }),
  drag: (id: string) => ipcRenderer.send('wattle:drag', id),
  listen: (callback: (state: unknown) => void) => {
    ipcRenderer.on('wattle:state', (_event, state) => callback(state));
  },
});
