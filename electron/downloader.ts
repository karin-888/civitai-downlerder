import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { recordCompletedTask } from './history';
import { AppSettings, DownloadTask, EnqueueRequest } from './types';

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
}

/**
 * ベースモデル名をフォルダ名に整形する（例: "SDXL 1.0" + "_" → "_SDXL_1.0"）
 */
function formatBaseModelFolder(baseModel: string | undefined, prefix: string): string {
  const cleaned = sanitizeFileName(baseModel?.trim() || 'Other').replace(/\s+/g, '_');
  const safePrefix = sanitizeFileName(prefix);
  return `${safePrefix}${cleaned}`;
}

export class DownloadManager {
  private tasks: Map<string, DownloadTask> = new Map();
  private controllers: Map<string, AbortController> = new Map();
  private activeCount = 0;
  private getSettings: () => AppSettings;
  private onUpdate: (tasks: DownloadTask[]) => void;

  constructor(getSettings: () => AppSettings, onUpdate: (tasks: DownloadTask[]) => void) {
    this.getSettings = getSettings;
    this.onUpdate = onUpdate;
  }

  public getTasks(): DownloadTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  private emitUpdate(): void {
    this.onUpdate(this.getTasks());
  }

  public enqueue(req: EnqueueRequest): DownloadTask {
    const settings = this.getSettings();
    const version =
      req.model.modelVersions.find((v) => v.id === req.versionId) ?? req.model.modelVersions[0];

    if (!version) {
      throw new Error('ダウンロード可能なバージョンが見つかりません');
    }

    const file =
      (req.fileId ? version.files.find((f) => f.id === req.fileId) : undefined) ??
      version.files.find((f) => f.primary) ??
      version.files[0];

    const fileName = sanitizeFileName(file?.name ?? `${req.model.name}_${version.name}.safetensors`);
    const downloadUrl = file?.downloadUrl ?? version.downloadUrl;

    const subFolder = settings.autoSortByType
      ? settings.typeFolders[req.model.type] || req.model.type.toLowerCase() || 'other'
      : '';

    const baseModelFolder = settings.autoSortByBaseModel
      ? formatBaseModelFolder(version.baseModel, settings.baseModelFolderPrefix ?? '_')
      : '';

    const pathParts = [settings.baseDownloadDir, subFolder, baseModelFolder].filter(Boolean);
    const targetDir = path.join(...pathParts);
    const targetPath = path.join(targetDir, fileName);

    const previewUrl = version.images?.[0]?.url;

    const id = `${req.model.id}-${version.id}-${file?.id ?? 'default'}-${Date.now()}`;
    const task: DownloadTask = {
      id,
      modelId: req.model.id,
      modelName: req.model.name,
      modelType: req.model.type,
      versionId: version.id,
      versionName: version.name,
      baseModel: version.baseModel,
      fileName,
      downloadUrl,
      targetDir,
      targetPath,
      previewUrl,
      trainedWords: version.trainedWords ?? [],
      metadata: {
        modelId: req.model.id,
        modelName: req.model.name,
        modelType: req.model.type,
        creator: req.model.creator,
        tags: req.model.tags,
        versionId: version.id,
        versionName: version.name,
        baseModel: version.baseModel,
        trainedWords: version.trainedWords ?? [],
        description: version.description ?? req.model.description ?? '',
        fileName,
        downloadUrl,
        hashes: file?.hashes ?? {},
        previewUrl,
        civitaiUrl: `https://civitai.com/models/${req.model.id}?modelVersionId=${version.id}`,
      },
      status: 'queued',
      downloadedBytes: 0,
      totalBytes: file?.sizeKB ? Math.round(file.sizeKB * 1024) : 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      createdAt: Date.now(),
    };

    // 既存の .part ファイルがあれば既存サイズを初期値に反映
    const partPath = `${targetPath}.part`;
    if (fs.existsSync(partPath)) {
      try {
        task.downloadedBytes = fs.statSync(partPath).size;
      } catch {
        // ignore
      }
    }

    this.tasks.set(id, task);
    this.emitUpdate();
    this.processQueue();
    return task;
  }

  public pause(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;
    if (task.status === 'downloading') {
      task.status = 'paused';
      task.speedBytesPerSec = 0;
      task.etaSeconds = null;
      this.controllers.get(taskId)?.abort();
      this.emitUpdate();
    } else if (task.status === 'queued') {
      task.status = 'paused';
      this.emitUpdate();
    }
  }

  public resume(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;
    if (task.status === 'paused' || task.status === 'error' || task.status === 'cancelled') {
      task.status = 'queued';
      task.error = undefined;
      this.emitUpdate();
      this.processQueue();
    }
  }

  public cancel(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;
    task.status = 'cancelled';
    task.speedBytesPerSec = 0;
    task.etaSeconds = null;
    this.controllers.get(taskId)?.abort();

    const partPath = `${task.targetPath}.part`;
    if (fs.existsSync(partPath)) {
      try {
        fs.unlinkSync(partPath);
      } catch {
        // ignore
      }
    }
    this.emitUpdate();
  }

  public remove(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;
    if (task.status === 'downloading') {
      this.cancel(taskId);
    }
    this.tasks.delete(taskId);
    this.emitUpdate();
  }

  public clearCompleted(): void {
    for (const [id, task] of this.tasks.entries()) {
      if (task.status === 'completed' || task.status === 'cancelled') {
        this.tasks.delete(id);
      }
    }
    this.emitUpdate();
  }

  private processQueue(): void {
    const maxConcurrent = Math.max(1, this.getSettings().maxConcurrentDownloads || 2);
    if (this.activeCount >= maxConcurrent) return;

    const queuedTasks = Array.from(this.tasks.values())
      .filter((t) => t.status === 'queued')
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const task of queuedTasks) {
      if (this.activeCount >= maxConcurrent) break;
      this.startTask(task);
    }
  }

  private async startTask(task: DownloadTask): Promise<void> {
    this.activeCount++;
    task.status = 'downloading';
    task.error = undefined;
    const controller = new AbortController();
    this.controllers.set(task.id, controller);
    this.emitUpdate();

    try {
      await this.downloadFileWithResume(task, controller.signal);

      // プレビュー画像 & メタデータ保存
      const settings = this.getSettings();
      if (settings.saveMetadataJson) {
        await this.saveMetadata(task);
      }
      if (settings.savePreviewImage && task.previewUrl) {
        await this.savePreviewImage(task);
      }

      task.status = 'completed';
      task.speedBytesPerSec = 0;
      task.etaSeconds = 0;
      task.completedAt = Date.now();

      // ダウンロード履歴に記録（ファイルを移動しても「ダウンロード済み」を保持する）
      try {
        const sizeBytes = fs.existsSync(task.targetPath) ? fs.statSync(task.targetPath).size : 0;
        recordCompletedTask(task, sizeBytes);
      } catch {
        // 履歴保存の失敗でダウンロード結果は変えない
      }
    } catch (err) {
      const currentStatus: string = task.status;
      if (currentStatus === 'paused' || currentStatus === 'cancelled') {
        // ユーザー操作による中断
      } else {
        task.status = 'error';
        task.speedBytesPerSec = 0;
        task.etaSeconds = null;
        task.error = err instanceof Error ? err.message : String(err);
      }
    } finally {
      this.controllers.delete(task.id);
      this.activeCount--;
      this.emitUpdate();
      this.processQueue();
    }
  }

  /**
   * リダイレクトを手動で追従しつつ、Civitai ドメインにのみ API Key を付与してダウンロードする
   */
  private async fetchWithAuthRedirect(
    initialUrl: string,
    apiKey: string,
    rangeStart: number,
    signal: AbortSignal
  ): Promise<Response> {
    let currentUrl = initialUrl;
    const maxRedirects = 8;

    for (let i = 0; i < maxRedirects; i++) {
      const parsed = new URL(currentUrl);
      const isCivitaiHost =
        parsed.hostname === 'civitai.com' || parsed.hostname.endsWith('.civitai.com');

      const headers: Record<string, string> = {
        'User-Agent': 'CivitaiDownloaderDesktop/0.1.0',
      };

      if (isCivitaiHost && apiKey.trim()) {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }

      if (rangeStart > 0) {
        headers['Range'] = `bytes=${rangeStart}-`;
      }

      const res = await fetch(currentUrl, {
        headers,
        redirect: 'manual',
        signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`リダイレクト先が不明です (${res.status})`);
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      return res;
    }

    throw new Error('リダイレクト回数が上限を超えました');
  }

  private async downloadFileWithResume(task: DownloadTask, signal: AbortSignal): Promise<void> {
    const settings = this.getSettings();
    if (!fs.existsSync(task.targetDir)) {
      fs.mkdirSync(task.targetDir, { recursive: true });
    }

    const partPath = `${task.targetPath}.part`;
    let existingSize = 0;
    if (fs.existsSync(partPath)) {
      existingSize = fs.statSync(partPath).size;
    }

    const res = await this.fetchWithAuthRedirect(
      task.downloadUrl,
      settings.apiKey,
      existingSize,
      signal
    );

    if (res.status === 416 && existingSize > 0) {
      // 既に最後までダウンロード済み
      fs.renameSync(partPath, task.targetPath);
      task.downloadedBytes = existingSize;
      task.totalBytes = existingSize;
      return;
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `ダウンロード認証エラー (${res.status}): 設定画面で有効な Civitai API Key を入力してください。`
        );
      }
      throw new Error(`ダウンロード失敗 (${res.status} ${res.statusText})`);
    }

    const isResume = res.status === 206 && existingSize > 0;
    const contentLengthHeader = res.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : 0;

    if (isResume) {
      task.downloadedBytes = existingSize;
      if (contentLength > 0) {
        task.totalBytes = existingSize + contentLength;
      }
    } else {
      existingSize = 0;
      task.downloadedBytes = 0;
      if (contentLength > 0) {
        task.totalBytes = contentLength;
      }
    }

    if (!res.body) {
      throw new Error('レスポンスボディが空です');
    }

    const writeStream = fs.createWriteStream(partPath, {
      flags: isResume ? 'a' : 'w',
    });

    const nodeStream = Readable.fromWeb(res.body as never);

    let lastTickTime = Date.now();
    let bytesSinceLastTick = 0;

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        nodeStream.destroy();
        writeStream.end();
      };

      signal.addEventListener(
        'abort',
        () => {
          cleanup();
          reject(new Error('Aborted'));
        },
        { once: true }
      );

      nodeStream.on('data', (chunk: Buffer) => {
        task.downloadedBytes += chunk.length;
        bytesSinceLastTick += chunk.length;

        const now = Date.now();
        const elapsedMs = now - lastTickTime;
        if (elapsedMs >= 400) {
          const speed = (bytesSinceLastTick / elapsedMs) * 1000;
          task.speedBytesPerSec = Math.round(speed);
          if (task.totalBytes > 0 && speed > 0) {
            const remaining = Math.max(0, task.totalBytes - task.downloadedBytes);
            task.etaSeconds = Math.ceil(remaining / speed);
          } else {
            task.etaSeconds = null;
          }
          lastTickTime = now;
          bytesSinceLastTick = 0;
          this.emitUpdate();
        }
      });

      nodeStream.on('error', (err) => {
        writeStream.close();
        reject(err);
      });

      writeStream.on('error', (err) => {
        nodeStream.destroy();
        reject(err);
      });

      writeStream.on('finish', () => {
        resolve();
      });

      nodeStream.pipe(writeStream);
    });

    // 完了後に .part を正式ファイル名へリネーム
    if (fs.existsSync(partPath)) {
      fs.renameSync(partPath, task.targetPath);
    }
  }

  private async saveMetadata(task: DownloadTask): Promise<void> {
    if (!task.metadata) return;
    const parsed = path.parse(task.targetPath);
    const infoPath = path.join(parsed.dir, `${parsed.name}.civitai.info`);
    fs.writeFileSync(infoPath, JSON.stringify(task.metadata, null, 2), 'utf-8');
  }

  private async savePreviewImage(task: DownloadTask): Promise<void> {
    if (!task.previewUrl) return;
    try {
      const res = await fetch(task.previewUrl, {
        headers: { 'User-Agent': 'CivitaiDownloaderDesktop/0.1.0' },
      });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      let ext = '.jpg';
      if (contentType.includes('png')) ext = '.png';
      else if (contentType.includes('webp')) ext = '.webp';

      const buffer = Buffer.from(await res.arrayBuffer());
      const parsed = path.parse(task.targetPath);
      const previewPath = path.join(parsed.dir, `${parsed.name}.preview${ext}`);
      fs.writeFileSync(previewPath, buffer);
    } catch {
      // プレビュー取得失敗はモデル本体ダウンロード成功を妨げない
    }
  }
}
