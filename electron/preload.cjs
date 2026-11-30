const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  triggerWinVoiceTyping: () => ipcRenderer.invoke('speech:trigger-win-voice-typing'),
  openMicSettings: () => ipcRenderer.invoke('speech:open-mic-settings'),
});
