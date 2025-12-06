const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { execSync } = require('child_process');
const fs = require('fs');

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
try {
  if (require('electron-squirrel-startup')) {
    app.quit();
  }
} catch (e) {
  // electron-squirrel-startup is optional (Windows only)
}

let mainWindow;

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 600,
    height: 650,
    minWidth: 500,
    minHeight: 550,
    maxWidth: 800,
    maxHeight: 800,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#1e1b4b',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
      webSecurity: false,
    },
  });

  // Load the app
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:3000');
    // Uncomment to open DevTools in dev mode:
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
};

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle dropped images conversion (receives base64 data)
ipcMain.handle('convert-dropped-images', async (event, { files, format, quality }) => {
  try {
    // Ask user for destination folder
    const { filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose destination folder',
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Save Here',
    });

    if (!filePaths || filePaths.length === 0) {
      return { success: false, error: 'No destination selected' };
    }

    const destFolder = filePaths[0];
    const ext = formatExtensions[format] || format;
    let successCount = 0;

    for (const file of files) {
      try {
        // Write temp file from base64 data
        const tempPath = path.join(app.getPath('temp'), `temp_${Date.now()}_${file.name}`);
        const base64Data = file.dataUrl.replace(/^data:image\/\w+;base64,/, '');
        fs.writeFileSync(tempPath, Buffer.from(base64Data, 'base64'));

        const baseName = path.basename(file.name, path.extname(file.name));
        const destPath = path.join(destFolder, `${baseName}.${ext}`);

        // Convert using sips
        let cmd;
        if (format === 'jpeg') {
          cmd = `/usr/bin/sips -s format jpeg -s formatOptions ${quality} "${tempPath}" --out "${destPath}"`;
        } else if (format === 'webp') {
          const actualDestPath = path.join(destFolder, `${baseName}.png`);
          cmd = `/usr/bin/sips -s format png "${tempPath}" --out "${actualDestPath}"`;
        } else {
          cmd = `/usr/bin/sips -s format ${format} "${tempPath}" --out "${destPath}"`;
        }

        execSync(cmd, { stdio: 'pipe' });

        // Clean up temp file
        fs.unlinkSync(tempPath);
        successCount++;
      } catch (err) {
        console.error(`Failed to convert ${file.name}:`, err.message);
      }
    }

    return { success: true, count: successCount };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Handle file selection dialog
ipcMain.handle('select-images', async () => {
  const { filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Select images to convert',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'tiff', 'tif', 'gif', 'bmp', 'webp', 'heic', 'heif'] }
    ]
  });

  if (!filePaths || filePaths.length === 0) {
    return { files: [] };
  }

  const files = filePaths.map(filePath => {
    const stats = fs.statSync(filePath);
    return {
      name: path.basename(filePath),
      path: filePath,
      size: stats.size,
    };
  });

  return { files };
});

// Format extensions map
const formatExtensions = {
  jpeg: 'jpg',
  png: 'png',
  tiff: 'tiff',
  gif: 'gif',
  bmp: 'bmp',
  webp: 'webp',
};

// Handle image conversion
ipcMain.handle('convert-images', async (event, { files, format, quality }) => {
  try {
    // Ask user for destination folder
    const { filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose destination folder',
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Save Here',
    });

    if (!filePaths || filePaths.length === 0) {
      return { success: false, error: 'No destination selected' };
    }

    const destFolder = filePaths[0];
    const ext = formatExtensions[format] || format;
    let successCount = 0;
    let errors = [];

    for (const file of files) {
      try {
        const srcPath = file.path;

        // Check if source file exists
        if (!fs.existsSync(srcPath)) {
          errors.push(`Source file not found: ${srcPath}`);
          continue;
        }

        const baseName = path.basename(file.name, path.extname(file.name));
        const destPath = path.join(destFolder, `${baseName}.${ext}`);

        // Use sips for conversion (built into macOS)
        let cmd;
        if (format === 'jpeg') {
          cmd = `/usr/bin/sips -s format jpeg -s formatOptions ${quality} "${srcPath}" --out "${destPath}"`;
        } else if (format === 'webp') {
          // sips doesn't support webp output, use png as fallback
          const actualExt = 'png';
          const actualDestPath = path.join(destFolder, `${baseName}.${actualExt}`);
          cmd = `/usr/bin/sips -s format png "${srcPath}" --out "${actualDestPath}"`;
        } else {
          cmd = `/usr/bin/sips -s format ${format} "${srcPath}" --out "${destPath}"`;
        }

        execSync(cmd, { stdio: 'pipe' });

        // Verify output was created
        const checkPath = format === 'webp' ? path.join(destFolder, `${baseName}.png`) : destPath;
        if (fs.existsSync(checkPath)) {
          successCount++;
        } else {
          errors.push(`Output not created for: ${file.name}`);
        }
      } catch (err) {
        errors.push(`${file.name}: ${err.message}`);
      }
    }

    if (successCount > 0) {
      return { success: true, count: successCount };
    } else {
      return { success: false, error: errors.join('; ') || 'Conversion failed' };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
});
