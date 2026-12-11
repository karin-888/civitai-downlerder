import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { DownloadHistoryEntry, DownloadTask, LibraryEntry } from './types';

/**
 * ダウンロード履歴（userData/download-history.json）。
 * ファイルを外部ドライブへ移動しても「ダウンロード済み」を判定できるように、
 * ローカルのファイル有無とは独立して保持する。
 */

let cache: Map<string, DownloadHistoryEntry> | null = null;

function getHistoryPath(): string {
  return path.join(app.getPath('userData'), 'download-history.json');
}

export function makeHistoryKey(versionId: number, fileName: string): string {
  return `${versionId}:${fileName.toLowerCase()}`;
}

function load(): Map<string, DownloadHistoryEntry> {
  if (cache) return cache;
  cache = new Map();

  const filePath = getHistoryPath();
  if (!fs.existsSync(filePath)) return cache;

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as {
      entries?: DownloadHistoryEntry[];
    };
    for (const entry of parsed.entries ?? []) {
      cache.set(entry.key, entry);
    }
  } catch {
    // 壊れた履歴で上書きしないよう退避してから空で開始する
    const backupPath = `${filePath}.broken-${Date.now()}`;
    try {
      fs.renameSync(filePath, backupPath);
    } catch {
      // ignore
    }
  }
  return cache;
}

function persist(): void {
  const filePath = getHistoryPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  const entries = Array.from(load().values());
  fs.writeFileSync(tmpPath, JSON.stringify({ entries }, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function listHistory(): DownloadHistoryEntry[] {
  return Array.from(load().values()).sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export function getHistoryEntry(key: string): DownloadHistoryEntry | undefined {
  return load().get(key);
}

export interface HistoryUpsert {
  modelId: number;
  modelName: string;
  modelType: string;
  versionId: number;
  versionName: string;
  fileName: string;
  sizeBytes: number;
  downloadedAt: number;
  lastKnownPath: string;
  previewUrl?: string;
}

/** 新規登録または既存エントリの場所・サイズを更新する。コピー履歴は保持する */
export function upsertHistory(input: HistoryUpsert): void {
  const map = load();
  const key = makeHistoryKey(input.versionId, input.fileName);
  const existing = map.get(key);

  if (existing) {
    const next: DownloadHistoryEntry = {
      ...existing,
      modelName: input.modelName || existing.modelName,
      modelType: input.modelType || existing.modelType,
      versionName: input.versionName || existing.versionName,
      sizeBytes: input.sizeBytes || existing.sizeBytes,
      lastKnownPath: input.lastKnownPath || existing.lastKnownPath,
      previewUrl: input.previewUrl || existing.previewUrl,
    };
    if (JSON.stringify(next) === JSON.stringify(existing)) return;
    map.set(key, next);
  } else {
    map.set(key, {
      key,
      modelId: input.modelId,
      modelName: input.modelName,
      modelType: input.modelType,
      versionId: input.versionId,
      versionName: input.versionName,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      downloadedAt: input.downloadedAt,
      lastKnownPath: input.lastKnownPath,
      previewUrl: input.previewUrl,
      copies: [],
    });
  }
  persist();
}

export function recordCompletedTask(task: DownloadTask, sizeBytes: number): void {
  upsertHistory({
    modelId: task.modelId,
    modelName: task.modelName,
    modelType: task.modelType,
    versionId: task.versionId,
    versionName: task.versionName,
    fileName: path.basename(task.targetPath),
    sizeBytes,
    downloadedAt: task.completedAt ?? Date.now(),
    lastKnownPath: task.targetPath,
    previewUrl: task.previewUrl,
  });
}

export function addCopyRecord(key: string, record: DownloadHistoryEntry['copies'][number]): void {
  const entry = load().get(key);
  if (!entry) return;
  entry.copies = [
    ...entry.copies.filter((c) => !(c.targetId === record.targetId && c.destDir === record.destDir)),
    record,
  ];
  persist();
}

export function updateLastKnownPath(key: string, newPath: string): void {
  const entry = load().get(key);
  if (!entry) return;
  entry.lastKnownPath = newPath;
  persist();
}

export function removeHistoryEntry(key: string): void {
  if (load().delete(key)) {
    persist();
  }
}

export function setHistoryArchived(key: string, archived: boolean): void {
  const entry = load().get(key);
  if (!entry) return;
  entry.archived = archived;
  persist();
}

function findLocalPreviewDataUrl(modelPath: string): string | undefined {
  if (!modelPath) return undefined;
  const parsed = path.parse(modelPath);
  const candidates: Array<{ ext: string; mime: string }> = [
    { ext: '.preview.png', mime: 'image/png' },
    { ext: '.preview.jpg', mime: 'image/jpeg' },
    { ext: '.preview.jpeg', mime: 'image/jpeg' },
    { ext: '.preview.webp', mime: 'image/webp' },
  ];
  for (const { ext, mime } of candidates) {
    const p = path.join(parsed.dir, `${parsed.name}${ext}`);
    if (fs.existsSync(p)) {
      try {
        const buf = fs.readFileSync(p);
        return `data:${mime};base64,${buf.toString('base64')}`;
      } catch {
        // ignore
      }
    }
  }
  return undefined;
}

export function toLibraryEntries(): LibraryEntry[] {
  return listHistory().map((entry) => {
    const exists = entry.lastKnownPath !== '' && fs.existsSync(entry.lastKnownPath);
    const localPreview = exists ? findLocalPreviewDataUrl(entry.lastKnownPath) : undefined;
    return {
      ...entry,
      exists,
      previewSrc: localPreview ?? entry.previewUrl,
    };
  });
}
