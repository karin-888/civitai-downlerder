import * as fs from 'fs';
import { promises as fsp } from 'fs';
import * as path from 'path';
import { addCopyRecord, updateLastKnownPath } from './history';
import { CopyResult, CopyTarget, DownloadHistoryEntry, TransferMode } from './types';

/**
 * Forge / reForge（A1111 系 WebUI）のフォルダー構成。
 * モデルタイプ → WebUI ルートからの相対フォルダー
 */
export const WEBUI_FOLDER_MAP: Record<string, string> = {
  Checkpoint: path.join('models', 'Stable-diffusion'),
  LORA: path.join('models', 'Lora'),
  LoCon: path.join('models', 'Lora'),
  TextualInversion: 'embeddings',
  Hypernetwork: path.join('models', 'hypernetworks'),
  AestheticGradient: path.join('models', 'aesthetic_embeddings'),
  Controlnet: path.join('models', 'ControlNet'),
  VAE: path.join('models', 'VAE'),
  Upscaler: path.join('models', 'ESRGAN'),
  MotionModule: path.join('models', 'AnimateDiff'),
};

export function getWebuiFolderFor(modelType: string): string | null {
  return WEBUI_FOLDER_MAP[modelType] ?? null;
}

/**
 * 履歴エントリのモデル本体と、同名のサイドカー（.preview.* / .civitai.info）をコピーする。
 * 同名・同サイズのファイルが既にあればスキップする。
 */
export async function copyEntryToTarget(
  entry: DownloadHistoryEntry,
  target: CopyTarget
): Promise<CopyResult> {
  if (!target.rootDir.trim()) {
    throw new Error(`「${target.name}」のフォルダーが設定されていません（設定 → コピー先）`);
  }

  const relFolder = getWebuiFolderFor(entry.modelType);
  if (!relFolder) {
    throw new Error(`${entry.modelType} はコピー先（${target.name}）の対象外です`);
  }

  const sourcePath = entry.lastKnownPath;
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error('元ファイルが見つかりません（外部ドライブへ移動済みの可能性があります）');
  }

  const sourceDir = path.dirname(sourcePath);
  const sourceBase = path.parse(sourcePath).name;
  const modelFileName = path.basename(sourcePath);

  const destDir = path.join(target.rootDir, relFolder);
  await fsp.mkdir(destDir, { recursive: true });

  const sourceFiles = (await fsp.readdir(sourceDir))
    .filter(
      (name) =>
        name === modelFileName ||
        name === `${sourceBase}.civitai.info` ||
        name.startsWith(`${sourceBase}.preview.`)
    );

  const copied: string[] = [];
  const skipped: string[] = [];

  for (const name of sourceFiles) {
    const src = path.join(sourceDir, name);
    const dest = path.join(destDir, name);
    const srcSize = (await fsp.stat(src)).size;
    const destSize = await fsp.stat(dest).then((st) => st.size, () => -1);

    if (destSize === srcSize) {
      skipped.push(name);
      continue;
    }

    await fsp.copyFile(src, dest);
    copied.push(name);
  }

  addCopyRecord(entry.key, {
    targetId: target.id,
    targetName: target.name,
    destDir,
    copiedAt: Date.now(),
  });

  return { destDir, copied, skipped };
}

/**
 * 履歴エントリのモデル本体と同名のサイドカー（.preview.* / .civitai.info）を
 * 任意のフォルダへコピーまたは移動する。
 */
export async function transferEntryToDir(
  entry: DownloadHistoryEntry,
  destDir: string,
  mode: TransferMode,
  targetName?: string
): Promise<CopyResult> {
  if (!destDir || !destDir.trim()) {
    throw new Error('移動先・コピー先フォルダーが指定されていません');
  }

  const sourcePath = entry.lastKnownPath;
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error('元ファイルが見つかりません（移動済み・削除済みの可能性があります）');
  }

  const sourceDir = path.dirname(sourcePath);
  const resolvedSrcDir = path.resolve(sourceDir);
  const resolvedDestDir = path.resolve(destDir);
  if (resolvedSrcDir === resolvedDestDir) {
    return { destDir: resolvedDestDir, copied: [], skipped: [path.basename(sourcePath)] };
  }

  const sourceBase = path.parse(sourcePath).name;
  const modelFileName = path.basename(sourcePath);

  await fsp.mkdir(resolvedDestDir, { recursive: true });

  const sourceFiles = (await fsp.readdir(sourceDir)).filter(
    (name) =>
      name === modelFileName ||
      name === `${sourceBase}.civitai.info` ||
      name.startsWith(`${sourceBase}.preview.`)
  );

  const copied: string[] = [];
  const skipped: string[] = [];

  for (const name of sourceFiles) {
    const src = path.join(sourceDir, name);
    const dest = path.join(resolvedDestDir, name);
    const srcSize = (await fsp.stat(src)).size;
    const destSize = await fsp.stat(dest).then(
      (st) => st.size,
      () => -1
    );

    if (destSize === srcSize) {
      if (mode === 'move') {
        await fsp.unlink(src);
      }
      skipped.push(name);
      continue;
    }

    if (mode === 'move') {
      try {
        await fsp.rename(src, dest);
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'EXDEV') {
          await fsp.copyFile(src, dest);
          await fsp.unlink(src);
        } else {
          throw err;
        }
      }
    } else {
      await fsp.copyFile(src, dest);
    }
    copied.push(name);
  }

  const label = targetName?.trim() || path.basename(resolvedDestDir);
  if (mode === 'move') {
    updateLastKnownPath(entry.key, path.join(resolvedDestDir, modelFileName));
  } else {
    addCopyRecord(entry.key, {
      targetId: `dir:${resolvedDestDir}`,
      targetName: label,
      destDir: resolvedDestDir,
      copiedAt: Date.now(),
    });
  }

  return { destDir: resolvedDestDir, copied, skipped };
}
