import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { AppSettings } from './types';

export const DEFAULT_TYPE_FOLDERS: Record<string, string> = {
  Checkpoint: 'checkpoints',
  LORA: 'loras',
  LoCon: 'loras',
  TextualInversion: 'embeddings',
  Hypernetwork: 'hypernetworks',
  AestheticGradient: 'aesthetic_gradients',
  Controlnet: 'controlnet',
  VAE: 'vae',
  Upscaler: 'upscale_models',
  MotionModule: 'motion_modules',
  Poses: 'poses',
  Wildcards: 'wildcards',
  Workflows: 'workflows',
  Other: 'other',
};

export function getDefaultSettings(): AppSettings {
  const defaultDir = path.join(app.getPath('downloads'), 'CivitaiModels');
  return {
    apiKey: '',
    baseDownloadDir: defaultDir,
    autoSortByType: true,
    autoSortByBaseModel: true,
    baseModelFolderPrefix: '_',
    typeFolders: { ...DEFAULT_TYPE_FOLDERS },
    savePreviewImage: true,
    saveMetadataJson: true,
    maxConcurrentDownloads: 2,
    copyTargets: [
      { id: 'forge', name: 'Forge', rootDir: '' },
      { id: 'reforge', name: 'reForge', rootDir: '' },
    ],
  };
}

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  const filePath = getSettingsPath();
  try {
    if (!fs.existsSync(filePath)) {
      return defaults;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaults,
      ...parsed,
      typeFolders: {
        ...DEFAULT_TYPE_FOLDERS,
        ...(parsed.typeFolders ?? {}),
      },
      copyTargets: Array.isArray(parsed.copyTargets)
        ? parsed.copyTargets
        : defaults.copyTargets,
    };
  } catch {
    return defaults;
  }
}

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
}

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

export function loadWindowState(): WindowState {
  const defaults: WindowState = { width: 1120, height: 780 };
  const filePath = getWindowStatePath();
  try {
    if (!fs.existsSync(filePath)) return defaults;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<WindowState>;
    return {
      width: typeof parsed.width === 'number' && parsed.width >= 900 ? parsed.width : defaults.width,
      height:
        typeof parsed.height === 'number' && parsed.height >= 640 ? parsed.height : defaults.height,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      isMaximized: Boolean(parsed.isMaximized),
    };
  } catch {
    return defaults;
  }
}

export function saveWindowState(state: WindowState): void {
  const filePath = getWindowStatePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
}

export function saveSettings(settings: AppSettings): AppSettings {
  const filePath = getSettingsPath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf-8');
  return settings;
}
