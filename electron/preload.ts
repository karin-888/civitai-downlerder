import { contextBridge, ipcRenderer } from 'electron';
import {
  AppSettings,
  CivitaiImageInfo,
  CivitaiModelInfo,
  DownloadTask,
  EnqueueRequest,
  ModelSearchParams,
  LibraryEntry,
  ModelSearchResult,
  CopyResult,
  DirEntry,
  TransferMode,
  UpdateStatusInfo,
} from './types';

const api = {
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: AppSettings): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', settings),
  selectDirectory: (): Promise<string | null> => ipcRenderer.invoke('dialog:selectDirectory'),
  fetchModel: (rawInput: string): Promise<CivitaiModelInfo> =>
    ipcRenderer.invoke('civitai:fetchModel', rawInput),
  searchModels: (params: ModelSearchParams): Promise<ModelSearchResult> =>
    ipcRenderer.invoke('civitai:searchModels', params),
  fetchVersionImages: (versionId: number): Promise<CivitaiImageInfo[]> =>
    ipcRenderer.invoke('civitai:fetchVersionImages', versionId),
  fetchModelByHash: (hash: string): Promise<CivitaiModelInfo> =>
    ipcRenderer.invoke('civitai:fetchModelByHash', hash),
  getDownloads: (): Promise<DownloadTask[]> => ipcRenderer.invoke('downloads:list'),
  enqueueDownload: (req: EnqueueRequest): Promise<DownloadTask> =>
    ipcRenderer.invoke('downloads:enqueue', req),
  pauseDownload: (taskId: string): Promise<void> => ipcRenderer.invoke('downloads:pause', taskId),
  resumeDownload: (taskId: string): Promise<void> => ipcRenderer.invoke('downloads:resume', taskId),
  cancelDownload: (taskId: string): Promise<void> => ipcRenderer.invoke('downloads:cancel', taskId),
  removeDownload: (taskId: string): Promise<void> => ipcRenderer.invoke('downloads:remove', taskId),
  clearCompleted: (): Promise<void> => ipcRenderer.invoke('downloads:clearCompleted'),
  openPath: (targetPath: string): Promise<void> => ipcRenderer.invoke('shell:openPath', targetPath),
  showItemInFolder: (targetPath: string): Promise<void> =>
    ipcRenderer.invoke('shell:showItemInFolder', targetPath),
  scanDownloadedFiles: (): Promise<{
    fileNames: string[];
    modelIds: number[];
    versionIds: number[];
  }> => ipcRenderer.invoke('files:scanDownloaded'),
  listLibrary: (): Promise<LibraryEntry[]> => ipcRenderer.invoke('library:list'),
  copyLibraryEntry: (key: string, targetId: string): Promise<CopyResult> =>
    ipcRenderer.invoke('library:copy', key, targetId),
  transferLibraryEntryToDir: (
    key: string,
    destDir: string,
    mode: TransferMode,
    targetName?: string
  ): Promise<CopyResult> =>
    ipcRenderer.invoke('library:transferToDir', key, destDir, mode, targetName),
  listSubdirs: (dirPath: string): Promise<DirEntry[]> =>
    ipcRenderer.invoke('fs:listSubdirs', dirPath),
  setLibraryArchived: (key: string, archived: boolean): Promise<void> =>
    ipcRenderer.invoke('library:setArchived', key, archived),
  removeLibraryEntry: (key: string): Promise<void> => ipcRenderer.invoke('library:remove', key),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:openExternal', url),
  openCivitaiWebWindow: (url?: string): Promise<void> =>
    ipcRenderer.invoke('civitai:openWebWindow', url),
  getBuzzBalance: (): Promise<{ loggedIn: boolean; balance: number | null }> =>
    ipcRenderer.invoke('civitai:getBuzzBalance'),
  translateToJa: (text: string): Promise<string> => ipcRenderer.invoke('translate:toJa', text),
  getUpdateStatus: (): Promise<UpdateStatusInfo> => ipcRenderer.invoke('updater:getStatus'),
  checkForUpdates: (): Promise<UpdateStatusInfo> => ipcRenderer.invoke('updater:check'),
  downloadUpdate: (): Promise<void> => ipcRenderer.invoke('updater:download'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (callback: (info: UpdateStatusInfo) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, info: UpdateStatusInfo) => {
      callback(info);
    };
    ipcRenderer.on('updater:status', listener);
    return () => {
      ipcRenderer.removeListener('updater:status', listener);
    };
  },
  onDownloadsUpdated: (callback: (tasks: DownloadTask[]) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, tasks: DownloadTask[]) => {
      callback(tasks);
    };
    ipcRenderer.on('downloads:updated', listener);
    return () => {
      ipcRenderer.removeListener('downloads:updated', listener);
    };
  },
};

contextBridge.exposeInMainWorld('api', api);

export type ElectronApi = typeof api;
