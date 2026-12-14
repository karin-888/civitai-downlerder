import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { fetchModelByHash, fetchModelByInput, fetchVersionImages, searchModels } from './civitai';
import { copyEntryToTarget, transferEntryToDir } from './copy';
import { DownloadManager } from './downloader';
import {
  getHistoryEntry,
  listHistory,
  removeHistoryEntry,
  setHistoryArchived,
  toLibraryEntries,
  upsertHistory,
} from './history';
import { loadSettings, loadWindowState, saveSettings, saveWindowState } from './settings';
import {
  AppSettings,
  CopyResult,
  DirEntry,
  DownloadTask,
  EnqueueRequest,
  ModelSearchParams,
  TransferMode,
  UpdateStatusInfo,
} from './types';
import { AppUpdater } from './updater';

let mainWindow: BrowserWindow | null = null;
let currentSettings: AppSettings;
let downloadManager: DownloadManager;
let appUpdater: AppUpdater;
const translationCache = new Map<string, string>();

function createWindow(): void {
  const winState = loadWindowState();

  const iconPath = path.join(__dirname, '../build/icon.png');
  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0f1117',
    titleBarStyle: 'hiddenInset',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  let saveTimer: NodeJS.Timeout | null = null;
  const persistWindowBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    saveWindowState({
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized,
    });
  };

  const scheduleSaveBounds = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persistWindowBounds, 300);
  };

  mainWindow.on('resize', scheduleSaveBounds);
  mainWindow.on('move', scheduleSaveBounds);
  mainWindow.on('close', persistWindowBounds);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * ダウンロードフォルダーを走査し、ファイル名・モデル ID・バージョン ID を集める。
 * `.civitai.info` が見つかったものは履歴にも登録する（移動後も残すため）。
 */
function walkDownloadDir(
  dir: string,
  depth: number,
  fileNames: Set<string>,
  modelIds: Set<number>,
  versionIds: Set<number>
): void {
  if (depth > 4) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDownloadDir(fullPath, depth + 1, fileNames, modelIds, versionIds);
    } else if (entry.isFile()) {
      if (entry.name.endsWith('.part')) continue;
      fileNames.add(entry.name.toLowerCase());
      if (!entry.name.endsWith('.civitai.info')) continue;

      try {
        const raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as {
          modelId?: number;
          modelName?: string;
          modelType?: string;
          versionId?: number;
          versionName?: string;
          fileName?: string;
          previewUrl?: string;
        };
        if (typeof raw.modelId === 'number') modelIds.add(raw.modelId);
        if (typeof raw.versionId === 'number') versionIds.add(raw.versionId);

        if (
          typeof raw.modelId === 'number' &&
          typeof raw.versionId === 'number' &&
          typeof raw.fileName === 'string'
        ) {
          const modelPath = path.join(dir, raw.fileName);
          if (fs.existsSync(modelPath)) {
            const stat = fs.statSync(modelPath);
            upsertHistory({
              modelId: raw.modelId,
              modelName: raw.modelName ?? '',
              modelType: raw.modelType ?? '',
              versionId: raw.versionId,
              versionName: raw.versionName ?? '',
              fileName: raw.fileName,
              sizeBytes: stat.size,
              downloadedAt: stat.mtimeMs,
              lastKnownPath: modelPath,
              previewUrl: typeof raw.previewUrl === 'string' ? raw.previewUrl : undefined,
            });
          }
        }
      } catch {
        // ignore broken json
      }
    }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => currentSettings);

  ipcMain.handle('settings:save', (_event, nextSettings: AppSettings) => {
    currentSettings = saveSettings(nextSettings);
    return currentSettings;
  });

  ipcMain.handle('dialog:selectDirectory', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('civitai:fetchModel', async (_event, rawInput: string) => {
    return fetchModelByInput(rawInput, currentSettings.apiKey);
  });

  ipcMain.handle('civitai:searchModels', async (_event, params: ModelSearchParams) => {
    return searchModels(params, currentSettings.apiKey);
  });

  ipcMain.handle('civitai:fetchVersionImages', async (_event, versionId: number) => {
    return fetchVersionImages(versionId, currentSettings.apiKey);
  });

  ipcMain.handle('civitai:fetchModelByHash', async (_event, hash: string) => {
    return fetchModelByHash(hash, currentSettings.apiKey);
  });

  ipcMain.handle('downloads:list', () => {
    return downloadManager.getTasks();
  });

  ipcMain.handle('downloads:enqueue', (_event, req: EnqueueRequest) => {
    return downloadManager.enqueue(req);
  });

  ipcMain.handle('downloads:pause', (_event, taskId: string) => {
    downloadManager.pause(taskId);
  });

  ipcMain.handle('downloads:resume', (_event, taskId: string) => {
    downloadManager.resume(taskId);
  });

  ipcMain.handle('downloads:cancel', (_event, taskId: string) => {
    downloadManager.cancel(taskId);
  });

  ipcMain.handle('downloads:remove', (_event, taskId: string) => {
    downloadManager.remove(taskId);
  });

  ipcMain.handle('downloads:clearCompleted', () => {
    downloadManager.clearCompleted();
  });

  ipcMain.handle('shell:openPath', async (_event, targetPath: string) => {
    await shell.openPath(targetPath);
  });

  ipcMain.handle('shell:showItemInFolder', (_event, targetPath: string) => {
    shell.showItemInFolder(targetPath);
  });

  ipcMain.handle('files:scanDownloaded', () => {
    const fileNames = new Set<string>();
    const modelIds = new Set<number>();
    const versionIds = new Set<number>();

    const rootDir = currentSettings.baseDownloadDir;
    if (rootDir && fs.existsSync(rootDir)) {
      walkDownloadDir(rootDir, 0, fileNames, modelIds, versionIds);
    }

    // 外部ドライブへ移動済みのものも含めて、履歴の情報を合わせる
    for (const entry of listHistory()) {
      fileNames.add(entry.fileName.toLowerCase());
      modelIds.add(entry.modelId);
      versionIds.add(entry.versionId);
    }

    return {
      fileNames: Array.from(fileNames),
      modelIds: Array.from(modelIds),
      versionIds: Array.from(versionIds),
    };
  });

  ipcMain.handle('library:list', () => {
    return toLibraryEntries();
  });

  ipcMain.handle('library:copy', async (_event, key: string, targetId: string): Promise<CopyResult> => {
    const target = currentSettings.copyTargets.find((t) => t.id === targetId);
    if (!target) {
      throw new Error('コピー先が見つかりません');
    }
    const entry = getHistoryEntry(key);
    if (!entry) {
      throw new Error('履歴に見つかりません');
    }
    return await copyEntryToTarget(entry, target);
  });

  ipcMain.handle(
    'library:transferToDir',
    async (
      _event,
      key: string,
      destDir: string,
      mode: TransferMode,
      targetName?: string
    ): Promise<CopyResult> => {
      const entry = getHistoryEntry(key);
      if (!entry) {
        throw new Error('履歴に見つかりません');
      }
      return await transferEntryToDir(entry, destDir, mode, targetName);
    }
  );

  ipcMain.handle('fs:listSubdirs', (_event, dirPath: string): DirEntry[] => {
    if (!dirPath || !fs.existsSync(dirPath)) return [];
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return [];
    }
    const dirs: DirEntry[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const fullPath = path.join(dirPath, entry.name);
      let hasChildren = false;
      try {
        const sub = fs.readdirSync(fullPath, { withFileTypes: true });
        hasChildren = sub.some((e) => e.isDirectory() && !e.name.startsWith('.'));
      } catch {
        hasChildren = false;
      }
      dirs.push({ name: entry.name, path: fullPath, hasChildren });
    }
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    return dirs;
  });

  ipcMain.handle('library:setArchived', (_event, key: string, archived: boolean) => {
    setHistoryArchived(key, archived);
  });

  ipcMain.handle('library:remove', (_event, key: string) => {
    removeHistoryEntry(key);
  });

  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('civitai:openWebWindow', async (_event, targetUrl?: string) => {
    const url =
      targetUrl && (targetUrl.startsWith('https://') || targetUrl.startsWith('http://'))
        ? targetUrl
        : 'https://civitai.com/login';

    const authWin = new BrowserWindow({
      width: 1100,
      height: 780,
      parent: mainWindow ?? undefined,
      backgroundColor: '#0f1117',
      title: 'Civitai',
      webPreferences: {
        partition: 'persist:civitai',
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await authWin.loadURL(url);

    await new Promise<void>((resolve) => {
      authWin.on('closed', () => resolve());
    });
  });

  ipcMain.handle('civitai:getBuzzBalance', async () => {
    const civitaiSession = session.fromPartition('persist:civitai');
    const cookies = await civitaiSession.cookies.get({ domain: 'civitai.com' });
    const hasSessionCookie = cookies.some((c) => c.name.includes('civitai-token'));
    if (!hasSessionCookie) {
      return { loggedIn: false, balance: null as number | null };
    }

    try {
      const reqUrl =
        'https://civitai.com/api/trpc/buzz.getBuzzAccount?input=' +
        encodeURIComponent(JSON.stringify({ json: { accountType: 'user' } }));

      const res = await civitaiSession.fetch(reqUrl, {
        headers: {
          'User-Agent': 'CivitaiDownloaderDesktop/0.1.0',
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        return { loggedIn: false, balance: null as number | null };
      }

      const data = (await res.json()) as {
        result?: { data?: { json?: { balance?: number } } };
      };
      const balance = data?.result?.data?.json?.balance;
      if (typeof balance === 'number') {
        return { loggedIn: true, balance };
      }
      return { loggedIn: true, balance: null as number | null };
    } catch {
      return { loggedIn: true, balance: null as number | null };
    }
  });

  ipcMain.handle('translate:toJa', async (_event, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return '';

    const cached = translationCache.get(trimmed);
    if (cached) return cached;

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

    const splitChunks = (source: string, maxLen: number): string[] => {
      const chunks: string[] = [];
      let current = '';
      for (const para of source.split('\n')) {
        if ((current + '\n' + para).length > maxLen && current) {
          chunks.push(current);
          current = para;
        } else {
          current = current ? `${current}\n${para}` : para;
        }
      }
      if (current) chunks.push(current);
      // 超長段落は強制分割
      const hard: string[] = [];
      for (const c of chunks) {
        if (c.length <= maxLen) {
          hard.push(c);
          continue;
        }
        for (let i = 0; i < c.length; i += maxLen) {
          hard.push(c.slice(i, i + maxLen));
        }
      }
      return hard;
    };

    const viaClients5 = async (chunk: string): Promise<string | null> => {
      const url = new URL('https://clients5.google.com/translate_a/t');
      url.searchParams.set('client', 'dict-chrome-ex');
      url.searchParams.set('sl', 'auto');
      url.searchParams.set('tl', 'ja');
      url.searchParams.set('q', chunk);
      const res = await fetch(url.toString(), {
        headers: { 'User-Agent': ua, Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as unknown;
      // [["訳文","en"]] or ["訳文", ...]
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const first = data[0] as unknown[];
        if (typeof first[0] === 'string') return first[0];
      }
      if (Array.isArray(data) && typeof data[0] === 'string') {
        return data.filter((x): x is string => typeof x === 'string').join('');
      }
      return null;
    };

    const viaGtx = async (chunk: string): Promise<string | null> => {
      const url = new URL('https://translate.googleapis.com/translate_a/single');
      url.searchParams.set('client', 'gtx');
      url.searchParams.set('sl', 'auto');
      url.searchParams.set('tl', 'ja');
      url.searchParams.set('dt', 't');
      url.searchParams.set('q', chunk);
      const res = await fetch(url.toString(), {
        headers: { 'User-Agent': ua, Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as unknown[];
      const sentences = Array.isArray(data[0]) ? (data[0] as unknown[][]) : [];
      const translated = sentences
        .map((s) => (typeof s[0] === 'string' ? s[0] : ''))
        .join('');
      return translated || null;
    };

    const viaMyMemory = async (chunk: string): Promise<string | null> => {
      const url = new URL('https://api.mymemory.translated.net/get');
      url.searchParams.set('q', chunk);
      url.searchParams.set('langpair', 'en|ja');
      const res = await fetch(url.toString(), {
        headers: { 'User-Agent': ua, Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      if (data.responseStatus !== 200) return null;
      const translated = data.responseData?.translatedText?.trim();
      return translated || null;
    };

    const translateChunk = async (chunk: string): Promise<string> => {
      const providers = [viaClients5, viaGtx, viaMyMemory];
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        for (const provider of providers) {
          try {
            const result = await provider(chunk);
            if (result) return result;
          } catch (err) {
            lastError = err;
          }
        }
        await sleep(600 * (attempt + 1));
      }
      if (lastError instanceof Error) throw lastError;
      throw new Error(
        '翻訳の利用制限に達しました。しばらく待ってからもう一度お試しください。'
      );
    };

    const chunks = splitChunks(trimmed, 450);
    const translatedChunks: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      if (i > 0) await sleep(250);
      translatedChunks.push(await translateChunk(chunks[i]));
    }

    const result = translatedChunks.join('\n');
    if (translationCache.size > 200) {
      const oldest = translationCache.keys().next().value;
      if (oldest !== undefined) translationCache.delete(oldest);
    }
    translationCache.set(trimmed, result);
    return result;
  });
  ipcMain.handle('updater:getStatus', () => appUpdater.getStatus());
  ipcMain.handle('updater:check', () => appUpdater.checkForUpdates());
  ipcMain.handle('updater:download', () => appUpdater.downloadUpdate());
  ipcMain.handle('updater:install', () => {
    appUpdater.quitAndInstall();
  });
}

app.whenReady().then(() => {
  currentSettings = loadSettings();
  downloadManager = new DownloadManager(
    () => currentSettings,
    (tasks: DownloadTask[]) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('downloads:updated', tasks);
      }
    }
  );

  appUpdater = new AppUpdater((info: UpdateStatusInfo) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:status', info);
    }
  });

  registerIpcHandlers();
  createWindow();

  // 開発起動時も Dock にアイコンを出す（Mac）
  if (process.platform === 'darwin') {
    const dockIcon = path.join(__dirname, '../build/icon.png');
    if (fs.existsSync(dockIcon)) {
      app.dock?.setIcon(dockIcon);
    }
  }

  // パッケージ版のみ、起動5秒後にバックグラウンドでアップデート確認
  if (app.isPackaged) {
    setTimeout(() => {
      appUpdater.checkForUpdates().catch(() => {});
    }, 5000);
  }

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
