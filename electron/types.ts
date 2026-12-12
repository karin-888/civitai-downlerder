export type ModelType =
  | 'Checkpoint'
  | 'LORA'
  | 'LoCon'
  | 'TextualInversion'
  | 'Hypernetwork'
  | 'AestheticGradient'
  | 'Controlnet'
  | 'VAE'
  | 'Upscaler'
  | 'MotionModule'
  | 'Poses'
  | 'Wildcards'
  | 'Workflows'
  | 'Other';

export interface AppSettings {
  apiKey: string;
  baseDownloadDir: string;
  autoSortByType: boolean;
  autoSortByBaseModel: boolean;
  baseModelFolderPrefix: string;
  typeFolders: Record<string, string>;
  savePreviewImage: boolean;
  saveMetadataJson: boolean;
  maxConcurrentDownloads: number;
  copyTargets: CopyTarget[];
}

/** Forge / reForge などのコピー先（rootDir は WebUI のルートフォルダー） */
export interface CopyTarget {
  id: string;
  name: string;
  rootDir: string;
}

export interface CopyRecord {
  targetId: string;
  targetName: string;
  destDir: string;
  copiedAt: number;
}

/** ダウンロード済みの記録。ファイルを外部へ移動しても残る */
export interface DownloadHistoryEntry {
  key: string;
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
  archived?: boolean;
  copies: CopyRecord[];
}

export interface LibraryEntry extends DownloadHistoryEntry {
  exists: boolean;
  previewSrc?: string;
}

export interface CopyResult {
  destDir: string;
  copied: string[];
  skipped: string[];
}

export type TransferMode = 'copy' | 'move';

export interface DirEntry {
  name: string;
  path: string;
  hasChildren: boolean;
}

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatusInfo {
  state: UpdateState;
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  message?: string;
}

export interface CivitaiFileInfo {
  id: number;
  name: string;
  sizeKB: number;
  type: string;
  primary?: boolean;
  downloadUrl: string;
  hashes?: Record<string, string>;
}

export interface CivitaiImageInfo {
  id?: number;
  url: string;
  type?: string;
  nsfwLevel?: number;
  width?: number;
  height?: number;
  meta?: Record<string, unknown> | null;
}

export interface CivitaiVersionInfo {
  id: number;
  modelId: number;
  name: string;
  baseModel?: string;
  trainedWords: string[];
  downloadUrl: string;
  files: CivitaiFileInfo[];
  images: CivitaiImageInfo[];
  description?: string | null;
  createdAt?: string;
  publishedAt?: string;
  updatedAt?: string;
  availability?: string;
  earlyAccessEndsAt?: string | null;
}

export interface CivitaiModelStats {
  downloadCount: number;
  thumbsUpCount: number;
  commentCount: number;
}

export interface CivitaiModelInfo {
  id: number;
  name: string;
  type: string;
  nsfw: boolean;
  description?: string | null;
  tags: string[];
  creator?: string;
  stats?: CivitaiModelStats;
  allowNoCredit?: boolean;
  allowCommercialUse?: string[];
  allowDerivatives?: boolean;
  allowDifferentLicense?: boolean;
  modelVersions: CivitaiVersionInfo[];
  selectedVersionId?: number;
}

export type ModelSortOption =
  | 'Hot'
  | 'Highest Rated'
  | 'Most Downloaded'
  | 'Most Liked'
  | 'Most Discussed'
  | 'Most Collected'
  | 'Most Images'
  | 'Newest'
  | 'Oldest';

export interface ModelSearchParams {
  query?: string;
  tag?: string;
  username?: string;
  types?: string[];
  baseModels?: string[];
  sort?: ModelSortOption;
  period?: 'AllTime' | 'Year' | 'Month' | 'Week' | 'Day';
  nsfw?: boolean;
  earlyAccess?: boolean;
  allowNoCredit?: boolean;
  allowDerivatives?: boolean;
  allowCommercialUse?: string[];
  limit?: number;
  cursor?: string;
  page?: number;
}

export interface ModelSearchResult {
  items: CivitaiModelInfo[];
  nextCursor?: string;
  totalItems?: number;
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface DownloadTask {
  id: string;
  modelId: number;
  modelName: string;
  modelType: string;
  versionId: number;
  versionName: string;
  baseModel?: string;
  fileName: string;
  downloadUrl: string;
  targetDir: string;
  targetPath: string;
  previewUrl?: string;
  trainedWords: string[];
  metadata?: Record<string, unknown>;
  status: DownloadStatus;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  error?: string;
  createdAt: number;
  completedAt?: number;
}

export interface EnqueueRequest {
  model: CivitaiModelInfo;
  versionId: number;
  fileId?: number;
}
