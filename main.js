const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// 配置文件路径
const configPath = path.join(app.getPath('userData'), 'config.json');

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "星拓分身",
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile('src/index.html');
  // mainWindow.webContents.openDevTools(); // 调试时可以打开
}

app.whenReady().then(() => {
  createWindow();

  // 1. 读取配置
  ipcMain.handle('get-config', () => {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
    return null;
  });

  // 2. 保存配置
  ipcMain.handle('save-config', (event, config) => {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    return true;
  });

  // 3. 发送对话请求（主进程代理）
  ipcMain.handle('send-api-request', async (event, { apiUrl, apiKey, modelName, messages }) => {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: modelName,
          messages: messages,
          temperature: 0.7
        })
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`API报错: ${response.status} - ${err}`);
      }

      const data = await response.json();
      return { success: true, content: data.choices[0].message.content };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});