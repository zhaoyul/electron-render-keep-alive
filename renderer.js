// 文件: renderer.js
const crashBtn = document.getElementById('crash-btn');
const freezeBtn = document.getElementById('freeze-btn');
const logContainer = document.getElementById('log-container');

function log(message) {
    const p = document.createElement('p');
    p.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
    logContainer.prepend(p);
    console.log(message);
}

// 页面加载时执行的初始化函数
async function initialize() {
    const reason = await window.electronAPI.getLoadReason();
    if (reason === 'recovery') {
        log('页面已从崩溃或无响应中恢复。');
    } else {
        log('页面首次加载。');
    }
}

initialize();

// 1. 响应心跳
window.electronAPI.onPing(() => {
    log('> 收到 ping, < 回复 pong');
    window.electronAPI.sendPong();
});

// 2. 模拟崩溃
crashBtn.addEventListener('click', () => {
    log('警告：即将请求主进程使此页面崩溃！');
    // 请求主进程来“杀死”自己
    window.electronAPI.forceCrash();
});

// 3. 模拟假死（长时间同步任务）
freezeBtn.addEventListener('click', () => {
    log('警告：即将进入15秒的假死状态，将无法响应任何操作...');
    freezeBtn.disabled = true;
    freezeBtn.textContent = '假死中...';

    // 使用 setTimeout 将阻塞操作推迟到下一个事件循环
    // 这给了浏览器足够的时间来重新渲染按钮的状态
    setTimeout(() => {
        const freezeDuration = 15000; // 15秒，长于10秒的超时阈值
        const end = Date.now() + freezeDuration;

        // 这是一个同步的、阻塞主线程的循环
        while (Date.now() < end) {
            // 什么也不做，就是空转，让进程卡住
        }

        log('假死状态结束（理论上这行代码不会被执行，因为页面会被重启）。');
        freezeBtn.disabled = false;
        freezeBtn.textContent = '2. 模拟假死 (15秒)';
    }, 100); // 延迟100毫秒确保UI更新
});
