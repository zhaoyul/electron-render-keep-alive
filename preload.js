// 文件: preload.js
const { contextBridge, ipcRenderer } = require('electron');

// 通过 contextBridge 安全地将选定的 API 暴露给渲染进程
contextBridge.exposeInMainWorld('electronAPI', {
    // 监听来自主进程的 ping
    onPing: (callback) => ipcRenderer.on('ping', callback),
    // 发送 pong 给主进程
    sendPong: () => ipcRenderer.send('pong'),
    // 请求主进程使自己崩溃
    forceCrash: () => ipcRenderer.send('force-crash'),
    // 获取加载原因
    getLoadReason: () => ipcRenderer.invoke('get-load-reason'),
});

