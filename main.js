// 文件: main.js
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

// 使用 Map 来存储每个窗口的状态
// 键: webContents.id, 值: { unresponsiveTimer, heartbeatIntervalId, loadReason }
const windowStates = new Map();

const HEARTBEAT_INTERVAL = 5000; // 每 5 秒发送一次 ping
const UNRESPONSIVE_TIMEOUT = 10000; // 10 秒收不到 pong 就认为无响应

function createWatchedWindow(htmlFile, position) {
    const win = new BrowserWindow({
        width: 800,
        height: 600,
        x: position.x,
        y: position.y,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    win.loadFile(htmlFile);
    // win.webContents.openDevTools(); // 可选：打开开发者工具

    const webContents = win.webContents;
    const wcId = webContents.id;

    console.log(`[Main] 创建窗口 ${wcId} 并加载 ${htmlFile}`);

    // 为新窗口存储初始状态，增加 loadReason
    windowStates.set(wcId, {
        unresponsiveTimer: null,
        heartbeatIntervalId: null,
        loadReason: 'initial', // 'initial' 或 'recovery'
    });

    // 1. 处理进程崩溃或被杀死
    webContents.on('render-process-gone', (event, details) => {
        console.error(`[Main] 窗口 ${wcId} 的渲染进程消失了！原因: ${details.reason}`);
        const state = windowStates.get(wcId);
        if (state && state.heartbeatIntervalId) {
            clearInterval(state.heartbeatIntervalId);
        }

        if (details.reason !== 'clean-exit') {
            console.log(`[Main] 准备在 1 秒后重启窗口 ${wcId} 的渲染进程...`);
            // 在重启前，将加载原因设置为 'recovery'
            windowStates.set(wcId, { ...windowStates.get(wcId), loadReason: 'recovery' });
            setTimeout(() => {
                if (!win.isDestroyed()) {
                    console.log(`[Main] 正在重启窗口 ${wcId}...`);
                    webContents.reload();
                }
            }, 1000);
        }
    });

    // 2. 实现心跳检测机制
    const startHeartbeat = () => {
        if (win.isDestroyed()) return;

        console.log(`[Main] > ping to window ${wcId}`);
        webContents.send('ping');

        const state = windowStates.get(wcId);
        if (state.unresponsiveTimer) clearTimeout(state.unresponsiveTimer);

        const newUnresponsiveTimer = setTimeout(() => {
            console.error(`[Main] 窗口 ${wcId} 的渲染进程无响应，准备重启...`);
            // 在重启前，将加载原因设置为 'recovery'
            windowStates.set(wcId, { ...windowStates.get(wcId), loadReason: 'recovery' });
            if (!win.isDestroyed()) {
                webContents.reload();
            }
        }, UNRESPONSIVE_TIMEOUT);
        
        windowStates.set(wcId, { ...state, unresponsiveTimer: newUnresponsiveTimer });
    };

    // 页面加载完成后，开始心跳循环
    webContents.on('did-finish-load', () => {
        console.log(`[Main] 窗口 ${wcId} 页面加载完成，启动心跳检测。`);
        const state = windowStates.get(wcId);
        if (state.heartbeatIntervalId) clearInterval(state.heartbeatIntervalId);
        const newHeartbeatIntervalId = setInterval(startHeartbeat, HEARTBEAT_INTERVAL);
        windowStates.set(wcId, { ...state, heartbeatIntervalId: newHeartbeatIntervalId });
    });

    // 窗口关闭时进行清理
    win.on('closed', () => {
        console.log(`[Main] 窗口 ${wcId} 已关闭，清理相关资源。`);
        const state = windowStates.get(wcId);
        if (state) {
            if (state.heartbeatIntervalId) clearInterval(state.heartbeatIntervalId);
            if (state.unresponsiveTimer) clearTimeout(state.unresponsiveTimer);
            windowStates.delete(wcId);
        }
    });
}

// IPC: 让渲染进程获取加载原因
ipcMain.handle('get-load-reason', (event) => {
    const wcId = event.sender.id;
    const state = windowStates.get(wcId);
    if (state) {
        const reason = state.loadReason;
        // 返回原因后，立即将其重置为 'initial'，
        // 以免用户手动刷新时被错误地识别为 'recovery'
        windowStates.set(wcId, { ...state, loadReason: 'initial' });
        return reason;
    }
    return 'initial'; // 默认值
});

// IPC: 监听 pong 回复
ipcMain.on('pong', (event) => {
    const wcId = event.sender.id;
    console.log(`[Main] < pong from window ${wcId}`);
    const state = windowStates.get(wcId);
    if (state && state.unresponsiveTimer) {
        clearTimeout(state.unresponsiveTimer);
        windowStates.set(wcId, { ...state, unresponsiveTimer: null });
    }
});

// IPC: 监听强制崩溃请求
ipcMain.on('force-crash', (event) => {
    const wcId = event.sender.id;
    console.log(`[Main] 收到窗口 ${wcId} 的崩溃请求，正在使其崩溃...`);
    event.sender.forcefullyCrashRenderer();
});

app.whenReady().then(() => {
    createWatchedWindow('index.html', { x: 100, y: 100 });
    createWatchedWindow('index2.html', { x: 950, y: 100 });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWatchedWindow('index.html', { x: 100, y: 100 });
        createWatchedWindow('index2.html', { x: 950, y: 100 });
    }
});