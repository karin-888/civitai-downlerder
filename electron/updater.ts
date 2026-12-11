import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { UpdateStatusInfo } from './types';

export class AppUpdater {
  private status: UpdateStatusInfo;
  private onStatus: (info: UpdateStatusInfo) => void;

  constructor(onStatus: (info: UpdateStatusInfo) => void) {
    this.onStatus = onStatus;
    this.status = {
      state: 'idle',
      currentVersion: app.getVersion(),
    };

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.setStatus({ state: 'checking', message: 'アップデートを確認中...' });
    });

    autoUpdater.on('update-available', (info) => {
      this.setStatus({
        state: 'available',
        latestVersion: info.version,
        message: `新しいバージョン v${info.version} が利用可能です`,
      });
    });

    autoUpdater.on('update-not-available', () => {
      this.setStatus({
        state: 'not-available',
        message: '最新バージョンです',
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.setStatus({
        state: 'downloading',
        latestVersion: this.status.latestVersion,
        percent: Math.round(progress.percent),
        message: `ダウンロード中... ${Math.round(progress.percent)}%`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.setStatus({
        state: 'downloaded',
        latestVersion: info.version,
        percent: 100,
        message: `v${info.version} の準備ができました（再起動で適用）`,
      });
    });

    autoUpdater.on('error', (err) => {
      this.setStatus({
        state: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    });
  }

  private setStatus(partial: Omit<UpdateStatusInfo, 'currentVersion'>): void {
    this.status = {
      currentVersion: app.getVersion(),
      ...partial,
    };
    this.onStatus(this.status);
  }

  public getStatus(): UpdateStatusInfo {
    return this.status;
  }

  public async checkForUpdates(): Promise<UpdateStatusInfo> {
    if (!app.isPackaged) {
      this.setStatus({
        state: 'not-available',
        message: '開発モード（パッケージ版でのみ自動更新が動作します）',
      });
      return this.status;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      this.setStatus({
        state: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
    return this.status;
  }

  public async downloadUpdate(): Promise<void> {
    if (!app.isPackaged) return;
    await autoUpdater.downloadUpdate();
  }

  public quitAndInstall(): void {
    if (!app.isPackaged) return;
    autoUpdater.quitAndInstall();
  }
}
