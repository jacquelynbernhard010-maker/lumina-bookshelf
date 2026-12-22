const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const WWW_DIR = path.resolve(__dirname, '..', 'www');
const ICON_PATH = path.join(WWW_DIR, 'assets', 'images', 'icons', 'icon-192.png');
const STATE_FILE = path.join(app.getPath('userData'), 'widget-state.json');

let mainWindow = null;
let tray = null;
let isQuitting = false;

function loadWidgetState() {
    try {
        if (fs.existsSync(STATE_FILE)) {
            return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        }
    } catch (e) {}
    return { width: 580, height: 740, alwaysOnTop: false };
}

function saveWidgetState() {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
        const bounds = mainWindow.getBounds();
        const data = {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            alwaysOnTop: mainWindow.isAlwaysOnTop()
        };
        fs.writeFileSync(STATE_FILE, JSON.stringify(data, null, 2));
    } catch (e) {}
}

function injectWidgetBar(win) {
    if (!win || win.isDestroyed()) return;
    const isPinned = win.isAlwaysOnTop();
    win.webContents.executeJavaScript(`
        (function() {
            if (document.getElementById('lumina-widget-bar')) return;
            const bar = document.createElement('div');
            bar.id = 'lumina-widget-bar';
            bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:28px;z-index:99999;display:flex;align-items:center;justify-content:space-between;padding:0 10px;background:rgba(250,237,205,0.92);border-bottom:1.5px solid #2c221e;-webkit-app-region:drag;font-family:sans-serif;font-size:11px;font-weight:700;color:#2c221e;backdrop-filter:blur(4px);';
            bar.innerHTML = \`
                <span style="display:flex;align-items:center;gap:6px;pointer-events:none;">
                    <span>The Cozy Nook</span>
                </span>
                <div style="display:flex;align-items:center;gap:6px;-webkit-app-region:no-drag;">
                    <button id="lw-import-btn" title="Import Books & Decor (.zip exported from browser)" style="padding:1px 8px;border-radius:999px;border:1.5px solid #2c221e;background:#e2f0cb;font-size:10px;font-weight:800;cursor:pointer;">Import Shelf</button>
                    <button id="lw-pin-btn" title="Pin Always on Top" style="padding:1px 8px;border-radius:999px;border:1.5px solid #2c221e;background:${isPinned ? '#f2cc8f' : '#fffdf7'};font-size:10px;font-weight:800;cursor:pointer;">${isPinned ? 'Pinned' : 'Pin'}</button>
                    <button id="lw-min-btn" title="Minimize" style="width:20px;height:20px;border-radius:999px;border:1.5px solid #2c221e;background:#fffdf7;font-weight:800;cursor:pointer;line-height:1;">—</button>
                    <button id="lw-hide-btn" title="Hide to System Tray" style="width:20px;height:20px;border-radius:999px;border:1.5px solid #2c221e;background:#faedcd;font-weight:800;cursor:pointer;line-height:1;">×</button>
                </div>
            \`;
            document.body.style.paddingTop = '32px';
            document.body.appendChild(bar);
            const impBtn = document.getElementById('lw-import-btn');
            if (impBtn) {
                impBtn.addEventListener('click', () => {
                    if (typeof window.__luminaImportShelfZip === 'function') {
                        window.__luminaImportShelfZip();
                    }
                });
            }
            const pinBtn = document.getElementById('lw-pin-btn');
            if (pinBtn && window.luminaWidget) {
                pinBtn.addEventListener('click', async () => {
                    const pinned = await window.luminaWidget.togglePin();
                    pinBtn.textContent = pinned ? 'Pinned' : 'Pin';
                    pinBtn.style.background = pinned ? '#f2cc8f' : '#fffdf7';
                });
            }
            const minBtn = document.getElementById('lw-min-btn');
            if (minBtn && window.luminaWidget) minBtn.addEventListener('click', () => window.luminaWidget.minimize());
            const hideBtn = document.getElementById('lw-hide-btn');
            if (hideBtn && window.luminaWidget) hideBtn.addEventListener('click', () => window.luminaWidget.hideToTray());
        })();
    `).catch(() => {});
}

function createWindow() {
    const saved = loadWidgetState();
    const icon = nativeImage.createFromPath(ICON_PATH);

    mainWindow = new BrowserWindow({
        width: saved.width || 580,
        height: saved.height || 740,
        x: typeof saved.x === 'number' ? saved.x : undefined,
        y: typeof saved.y === 'number' ? saved.y : undefined,
        minWidth: 380,
        minHeight: 460,
        frame: false,
        transparent: false,
        backgroundColor: '#faedcd',
        alwaysOnTop: Boolean(saved.alwaysOnTop),
        icon,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile(path.join(WWW_DIR, 'index.html'), { query: { widget: '1' } });

    mainWindow.webContents.on('did-finish-load', () => {
        injectWidgetBar(mainWindow);
    });

    mainWindow.on('moved', saveWidgetState);
    mainWindow.on('resized', saveWidgetState);

    mainWindow.on('close', (e) => {
        if (!isQuitting) {
            e.preventDefault();
            mainWindow.hide();
        }
    });
}

function buildTrayMenu() {
    const isPinned = mainWindow ? mainWindow.isAlwaysOnTop() : false;
    const loginSettings = app.getLoginItemSettings();
    return Menu.buildFromTemplate([
        {
            label: mainWindow && mainWindow.isVisible() ? 'Hide Widget' : 'Show Widget',
            click: () => {
                if (!mainWindow) return;
                if (mainWindow.isVisible()) mainWindow.hide();
                else { mainWindow.show(); mainWindow.focus(); }
            }
        },
        {
            label: 'Always on Top (Pin)',
            type: 'checkbox',
            checked: isPinned,
            click: (item) => {
                if (!mainWindow) return;
                mainWindow.setAlwaysOnTop(item.checked);
                saveWidgetState();
                mainWindow.webContents.executeJavaScript(`
                    const b = document.getElementById('lw-pin-btn');
                    if (b) { b.textContent = ${item.checked} ? 'Pinned' : 'Pin'; b.style.background = ${item.checked} ? '#f2cc8f' : '#fffdf7'; }
                `).catch(() => {});
            }
        },
        {
            label: 'Start with Windows',
            type: 'checkbox',
            checked: Boolean(loginSettings.openAtLogin),
            click: (item) => {
                app.setLoginItemSettings({ openAtLogin: item.checked });
            }
        },
        { type: 'separator' },
        {
            label: 'Quit Lumina Widget',
            click: () => {
                isQuitting = true;
                saveWidgetState();
                app.quit();
            }
        }
    ]);
}

function createTray() {
    const icon = nativeImage.createFromPath(ICON_PATH).resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.setToolTip('Lumina Bookshelf — The Cozy Nook');
    tray.setContextMenu(buildTrayMenu());
    tray.on('click', () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) mainWindow.hide();
        else { mainWindow.show(); mainWindow.focus(); }
        tray.setContextMenu(buildTrayMenu());
    });
    tray.on('right-click', () => {
        tray.setContextMenu(buildTrayMenu());
    });
}

ipcMain.handle('widget:toggle-pin', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    saveWidgetState();
    if (tray) tray.setContextMenu(buildTrayMenu());
    return next;
});
ipcMain.handle('widget:get-pin', () => (mainWindow ? mainWindow.isAlwaysOnTop() : false));
ipcMain.on('widget:minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('widget:hide', () => { if (mainWindow) mainWindow.hide(); });

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (!mainWindow.isVisible()) mainWindow.show();
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }
    });
    app.whenReady().then(() => {
        createWindow();
        createTray();
    });
}
