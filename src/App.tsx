import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Layers,
  LayoutGrid,
  Link2,
  ListChecks,
  ThumbsUp,
  Check,
  ExternalLink,
  Copy,
  MessageSquare,
  SlidersHorizontal,
  Languages,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Zap,
  DollarSign,
  Paintbrush,
  User,
  GitBranch,
  Coins,
  ScrollText,
  Bookmark,
  ArrowUp,
  HardDrive,
  Plus,
  ChevronDown,
  Folder,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import {
  AppSettings,
  CivitaiImageInfo,
  CivitaiModelInfo,
  CopyTarget,
  DirEntry,
  DownloadTask,
  LibraryEntry,
  ModelSearchParams,
  TransferMode,
  UpdateStatusInfo,
} from './types';

const LIBRARY_DRAG_MIME = 'application/x-civitai-library-key';

interface FolderTreeNodeProps {
  name: string;
  dirPath: string;
  depth: number;
  defaultExpanded?: boolean;
  hasChildrenHint?: boolean;
  dropPath: string | null;
  onSetDropPath: (p: string | null) => void;
  onDropKey: (key: string, destDir: string, label: string) => void;
  /** ルート表示を外す（実フォルダは削除しない） */
  onRemove?: () => void;
}

function FolderTreeNode({
  name,
  dirPath,
  depth,
  defaultExpanded = false,
  hasChildrenHint = true,
  dropPath,
  onSetDropPath,
  onDropKey,
  onRemove,
}: FolderTreeNodeProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [children, setChildren] = useState<DirEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const expandTimerRef = useRef<number | null>(null);

  const loadChildren = useCallback(async () => {
    setLoading(true);
    try {
      const list = await window.api.listSubdirs(dirPath);
      setChildren(list);
    } catch {
      setChildren([]);
    } finally {
      setLoading(false);
    }
  }, [dirPath]);

  useEffect(() => {
    if (expanded && children === null) {
      loadChildren();
    }
  }, [expanded, children, loadChildren]);

  const clearExpandTimer = () => {
    if (expandTimerRef.current !== null) {
      window.clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }
  };

  useEffect(() => clearExpandTimer, []);

  const toggleExpand = () => {
    setExpanded((prev) => !prev);
  };

  const isOver = dropPath === dirPath;
  const canExpand = children === null ? hasChildrenHint : children.length > 0;

  return (
    <div className="tree-node">
      <div
        className={`tree-row ${isOver ? 'over' : ''}`}
        style={{ paddingLeft: 8 + depth * 16 }}
        onClick={toggleExpand}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(LIBRARY_DRAG_MIME)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'copy';
          if (dropPath !== dirPath) onSetDropPath(dirPath);
          if (!expanded && canExpand && expandTimerRef.current === null) {
            expandTimerRef.current = window.setTimeout(() => {
              setExpanded(true);
              expandTimerRef.current = null;
            }, 600);
          }
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          clearExpandTimer();
          if (dropPath === dirPath) onSetDropPath(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearExpandTimer();
          onSetDropPath(null);
          const key = e.dataTransfer.getData(LIBRARY_DRAG_MIME);
          if (key) {
            onDropKey(key, dirPath, name);
          }
        }}
        title={dirPath}
      >
        <span className="tree-caret">
          {canExpand ? (
            expanded ? (
              <ChevronDown size={14} />
            ) : (
              <ChevronRight size={14} />
            )
          ) : (
            <span style={{ display: 'inline-block', width: 14 }} />
          )}
        </span>
        <Folder size={14} className="tree-folder-icon" />
        <span className="tree-label">{name}</span>
        {loading && <span className="tree-loading">...</span>}
        {onRemove && (
          <button
            type="button"
            className="tree-remove-btn"
            title="ツリーから表示を外す（フォルダ自体は削除しません）"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {expanded && children && children.length > 0 && (
        <div className="tree-children">
          {children.map((child) => (
            <FolderTreeNode
              key={child.path}
              name={child.name}
              dirPath={child.path}
              depth={depth + 1}
              hasChildrenHint={child.hasChildren}
              dropPath={dropPath}
              onSetDropPath={onSetDropPath}
              onDropKey={onDropKey}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i >= 2 ? 2 : 0)} ${units[i]}`;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function stripHtml(html?: string | null): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatEta(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

const STATUS_LABEL: Record<DownloadTask['status'], string> = {
  queued: '待機中',
  downloading: 'ダウンロード中',
  paused: '一時停止',
  completed: '完了',
  error: 'エラー',
  cancelled: 'キャンセル',
};

const SORT_OPTIONS: Array<{ value: NonNullable<ModelSearchParams['sort']>; label: string }> = [
  { value: 'Hot', label: '人気（Hot）' },
  { value: 'Highest Rated', label: '高評価順' },
  { value: 'Most Downloaded', label: 'ダウンロード数順' },
  { value: 'Most Liked', label: 'いいね数順' },
  { value: 'Most Discussed', label: 'コメント数順' },
  { value: 'Most Collected', label: 'コレクション数順' },
  { value: 'Most Images', label: '画像数順' },
  { value: 'Newest', label: '新着順' },
  { value: 'Oldest', label: '古い順' },
];

const MODEL_TYPE_OPTIONS = [
  { value: 'Checkpoint', label: 'Checkpoint' },
  { value: 'TextualInversion', label: 'Embedding' },
  { value: 'Hypernetwork', label: 'Hypernetwork' },
  { value: 'AestheticGradient', label: 'Aesthetic Gradient' },
  { value: 'LORA', label: 'LoRA' },
  { value: 'LoCon', label: 'LyCORIS' },
  { value: 'DoRA', label: 'DoRA' },
  { value: 'Controlnet', label: 'Controlnet' },
  { value: 'Upscaler', label: 'Upscaler' },
  { value: 'MotionModule', label: 'Motion' },
  { value: 'VAE', label: 'VAE' },
  { value: 'Poses', label: 'Poses' },
  { value: 'Wildcards', label: 'Wildcards' },
  { value: 'Workflows', label: 'Workflows' },
  { value: 'Other', label: 'Other' },
];

const TIME_PERIOD_OPTIONS: Array<{ value: NonNullable<ModelSearchParams['period']>; label: string }> = [
  { value: 'Day', label: 'Day' },
  { value: 'Week', label: 'Week' },
  { value: 'Month', label: 'Month' },
  { value: 'Year', label: 'Year' },
  { value: 'AllTime', label: 'All Time' },
];

const BASE_MODEL_PRESETS = [
  'Illustrious',
  'Pony',
  'SDXL 1.0',
  'SD 1.5',
  'Flux.1 D',
  'Flux.1 S',
  'NoobAI',
  'Anima',
  'SD 3.5',
  'SDXL Lightning',
  'SDXL Turbo',
  'Wan Video',
];

const COMMERCIAL_USE_OPTIONS = [
  { value: 'Image', label: '生成画像の販売' },
  { value: 'RentCivit', label: '生成サービスでの利用' },
  { value: 'Sell', label: 'モデル・マージの販売' },
];

interface BrowseFilters {
  period: NonNullable<ModelSearchParams['period']>;
  types: string[];
  baseModels: string[];
  tag: string;
  username: string;
  nsfw: boolean;
  earlyAccess: boolean;
  allowNoCredit: boolean;
  allowDerivatives: boolean;
  allowCommercialUse: string[];
}

const DEFAULT_BROWSE_FILTERS: BrowseFilters = {
  period: 'AllTime',
  types: [],
  baseModels: [],
  tag: '',
  username: '',
  nsfw: false,
  earlyAccess: false,
  allowNoCredit: false,
  allowDerivatives: false,
  allowCommercialUse: [],
};

interface ExtractedLoraResource {
  name: string;
  weight?: string;
  hash?: string;
  modelVersionId?: number;
}

function extractLoraResources(
  meta: Record<string, unknown>,
  prompt: string
): ExtractedLoraResource[] {
  const map = new Map<string, ExtractedLoraResource>();

  const hashesObj =
    meta.hashes && typeof meta.hashes === 'object'
      ? (meta.hashes as Record<string, string>)
      : {};

  // 1. meta.resources
  if (Array.isArray(meta.resources)) {
    for (const r of meta.resources) {
      if (!r || typeof r !== 'object') continue;
      const rec = r as Record<string, unknown>;
      const type = String(rec.type ?? '').toLowerCase();
      if (type && type !== 'lora' && type !== 'locon' && type !== 'lycoris') continue;
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!name) continue;
      const key = name.toLowerCase();
      map.set(key, {
        name,
        weight: rec.weight !== undefined && rec.weight !== null ? String(rec.weight) : undefined,
        hash:
          typeof rec.hash === 'string'
            ? rec.hash
            : hashesObj[`lora:${name}`] ?? hashesObj[name],
        modelVersionId:
          typeof rec.modelVersionId === 'number' ? rec.modelVersionId : undefined,
      });
    }
  }

  // 2. meta.civitaiResources
  if (Array.isArray(meta.civitaiResources)) {
    for (const r of meta.civitaiResources) {
      if (!r || typeof r !== 'object') continue;
      const rec = r as Record<string, unknown>;
      const type = String(rec.type ?? '').toLowerCase();
      if (type && type !== 'lora' && type !== 'locon' && type !== 'lycoris') continue;
      const vid = typeof rec.modelVersionId === 'number' ? rec.modelVersionId : undefined;
      const name =
        typeof rec.modelVersionName === 'string' && rec.modelVersionName.trim()
          ? rec.modelVersionName.trim()
          : vid
            ? `LoRA #${vid}`
            : '';
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = map.get(key);
      map.set(key, {
        name,
        weight:
          existing?.weight ??
          (rec.weight !== undefined && rec.weight !== null ? String(rec.weight) : undefined),
        hash: existing?.hash,
        modelVersionId: vid ?? existing?.modelVersionId,
      });
    }
  }

  // 3. プロンプト内の <lora:name:weight>
  const regex = /<lora:([^:>]+)(?::([^>]+))?>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(prompt)) !== null) {
    const name = match[1].trim();
    const weight = match[2]?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const existing = map.get(key);
    map.set(key, {
      name: existing?.name ?? name,
      weight: existing?.weight ?? weight,
      hash: existing?.hash ?? hashesObj[`lora:${name}`] ?? hashesObj[name],
      modelVersionId: existing?.modelVersionId,
    });
  }

  return Array.from(map.values());
}

function isVideoUrl(img: CivitaiImageInfo): boolean {
  if (img.type === 'video') return true;
  return /\.(mp4|webm|mov)(\?|$)/i.test(img.url);
}

function toCivitaiThumbUrl(url: string | undefined, width: number): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes('civitai.com')) return url;
    const parts = parsed.pathname.split('/').filter(Boolean);
    // 典型例: /<bucket>/<uuid>/width=1024/<filename> または /<bucket>/<uuid>/original=true/<filename>
    if (parts.length >= 3) {
      const transformIdx = parts.findIndex(
        (p) => p.includes('width=') || p.includes('original=') || p.includes('anim=')
      );
      const transform = `width=${width},anim=false,optimized=true`;
      if (transformIdx >= 0) {
        parts[transformIdx] = transform;
      } else {
        parts.splice(2, 0, transform);
      }
      parsed.pathname = '/' + parts.join('/');
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

function getPreviewImageUrl(images?: CivitaiImageInfo[], width = 450): string | undefined {
  if (!images || images.length === 0) return undefined;
  const staticImg = images.find((img) => !isVideoUrl(img));
  return toCivitaiThumbUrl((staticImg ?? images[0])?.url, width);
}

interface ModelCardProps {
  model: CivitaiModelInfo;
  isAdded: boolean;
  isBookmarked: boolean;
  isDownloaded: boolean;
  forceEarlyAccessBadge?: boolean;
  onSelect: (model: CivitaiModelInfo) => void;
  onQuickDownload: (e: React.MouseEvent, model: CivitaiModelInfo) => void;
  onToggleBookmark: (e: React.MouseEvent, model: CivitaiModelInfo) => void;
  onTagClick: (e: React.MouseEvent, tag: string) => void;
}

function isEarlyAccessVersion(version?: {
  availability?: string;
  earlyAccessEndsAt?: string | null;
}): boolean {
  if (!version) return false;
  if (version.availability === 'EarlyAccess') return true;
  if (version.earlyAccessEndsAt) {
    return new Date(version.earlyAccessEndsAt).getTime() > Date.now();
  }
  return false;
}

/** 公開・更新から3日以内を「最新」として New リボンを付ける */
const NEW_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;

function isNewVersion(version?: {
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}): boolean {
  if (!version) return false;
  const iso = version.publishedAt ?? version.createdAt ?? version.updatedAt;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= NEW_WITHIN_MS;
}

function LicenseIcons({ model }: { model: CivitaiModelInfo }) {
  // ネイティブ title は表示まで約1秒かかるため、即時表示する独自ツールチップを使う
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const showTip = (e: React.MouseEvent<HTMLSpanElement>, text: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTip({ text, x: rect.left + rect.width / 2, y: rect.top });
  };
  const hideTip = () => setTip(null);

  const commercial = model.allowCommercialUse ?? [];
  const canSellImages = commercial.includes('Image') || commercial.includes('Sell');
  const canUseOnServices =
    commercial.includes('RentCivit') || commercial.includes('Rent') || commercial.includes('Sell');
  const canSellModel = commercial.includes('Sell');
  const noCredit = Boolean(model.allowNoCredit);
  const derivatives = Boolean(model.allowDerivatives);
  const diffLicense = Boolean(model.allowDifferentLicense);

  return (
    <div className="license-icons" onClick={(e) => e.stopPropagation()}>
      <span
        className={`license-icon ${canSellImages ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `生成画像の販売: ${canSellImages ? '許可' : '不可'}`)}
        onMouseLeave={hideTip}
        aria-label={`生成画像の販売: ${canSellImages ? '許可' : '不可'}`}
      >
        <DollarSign size={12} />
      </span>
      <span
        className={`license-icon ${canUseOnServices ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `生成サービスでの利用: ${canUseOnServices ? '許可' : '不可'}`)}
        onMouseLeave={hideTip}
        aria-label={`生成サービスでの利用: ${canUseOnServices ? '許可' : '不可'}`}
      >
        <Paintbrush size={12} />
      </span>
      <span
        className={`license-icon ${noCredit ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `クレジット表記不要: ${noCredit ? '不要' : 'クレジット必須'}`)}
        onMouseLeave={hideTip}
        aria-label={`クレジット表記不要: ${noCredit ? '不要' : 'クレジット必須'}`}
      >
        <User size={12} />
      </span>
      <span
        className={`license-icon ${derivatives ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `マージ・派生モデル: ${derivatives ? '許可' : '不可'}`)}
        onMouseLeave={hideTip}
        aria-label={`マージ・派生モデル: ${derivatives ? '許可' : '不可'}`}
      >
        <GitBranch size={12} />
      </span>
      <span
        className={`license-icon ${canSellModel ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `モデル・マージの販売: ${canSellModel ? '許可' : '不可'}`)}
        onMouseLeave={hideTip}
        aria-label={`モデル・マージの販売: ${canSellModel ? '許可' : '不可'}`}
      >
        <Coins size={12} />
      </span>
      <span
        className={`license-icon ${diffLicense ? 'ok' : 'no'}`}
        onMouseEnter={(e) => showTip(e, `別ライセンスでの共有: ${diffLicense ? '許可' : '不可'}`)}
        onMouseLeave={hideTip}
        aria-label={`別ライセンスでの共有: ${diffLicense ? '許可' : '不可'}`}
      >
        <ScrollText size={12} />
      </span>
      {tip &&
        createPortal(
          <div className="license-tooltip" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
          </div>,
          document.body
        )}
    </div>
  );
}

const ModelCard = React.memo(function ModelCard({
  model,
  isAdded,
  isBookmarked,
  isDownloaded,
  forceEarlyAccessBadge,
  onSelect,
  onQuickDownload,
  onToggleBookmark,
  onTagClick,
}: ModelCardProps) {
  const latestVersion = model.modelVersions[0];
  const thumbUrl = getPreviewImageUrl(latestVersion?.images, 450);
  const isEarlyAccess =
    Boolean(forceEarlyAccessBadge) ||
    model.modelVersions.some((v) => isEarlyAccessVersion(v));
  const updatedIso =
    latestVersion?.updatedAt ?? latestVersion?.publishedAt ?? latestVersion?.createdAt;
  const updatedLabel = updatedIso
    ? (() => {
        const d = new Date(updatedIso);
        return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('ja-JP');
      })()
    : null;
  const showNewRibbon = isNewVersion(latestVersion);

  return (
    <div
      className={`model-card${showNewRibbon ? ' has-new' : ''}`}
      onClick={() => onSelect(model)}
    >
      {thumbUrl ? (
        <img
          className="model-card-img"
          src={thumbUrl}
          alt={model.name}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className="model-card-img" />
      )}

      {showNewRibbon && (
        <div className="card-new-ribbon" aria-label="New">
          <span>NEW</span>
        </div>
      )}

      <div className="model-card-top">
        <div className="model-card-pills">
          <span className="card-pill">{model.type}</span>
          {latestVersion?.baseModel && (
            <span className="card-pill">{latestVersion.baseModel}</span>
          )}
          {isDownloaded && (
            <span className="card-pill card-pill-downloaded">
              <Check size={11} />
              DL済
            </span>
          )}
          {isEarlyAccess && (
            <span className="card-pill card-pill-ea">
              <Zap size={11} />
              Early Access
            </span>
          )}
          {model.nsfw && <span className="card-pill card-pill-nsfw">NSFW</span>}
        </div>

        <div className="card-action-group">
          <button
            className={`card-dl-btn ${isAdded ? 'done' : ''}`}
            title="最新バージョンをワンクリックでキューに追加"
            onClick={(e) => onQuickDownload(e, model)}
          >
            {isAdded ? <Check size={16} /> : <Download size={16} />}
          </button>
          <button
            className={`card-dl-btn ${isBookmarked ? 'bookmarked' : ''}`}
            title={isBookmarked ? 'ブックマークを解除' : 'ブックマークに追加'}
            onClick={(e) => onToggleBookmark(e, model)}
          >
            <Bookmark size={15} fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="model-card-bottom">
        {model.creator && <div className="model-card-creator">{model.creator}</div>}
        <div className="model-card-title">{model.name}</div>
        {(model.stats || updatedLabel) && (
          <div className="model-card-stats">
            {model.stats && (
              <>
                <span className="stat-item">
                  <Download size={12} />
                  {formatCompact(model.stats.downloadCount)}
                </span>
                <span className="stat-item">
                  <ThumbsUp size={12} />
                  {formatCompact(model.stats.thumbsUpCount)}
                </span>
              </>
            )}
            {updatedLabel && (
              <span className="stat-item card-updated-date" title={`更新日: ${updatedLabel}`}>
                更新 {updatedLabel}
              </span>
            )}
          </div>
        )}
        <div style={{ marginTop: 3 }}>
          <LicenseIcons model={model} />
        </div>
        {model.tags.length > 0 && (
          <div className="card-tags">
            {model.tags.slice(0, 3).map((tag, idx) => (
              <button
                key={tag}
                type="button"
                className={`card-tag ${idx === 0 ? 'card-tag-primary' : ''}`}
                onClick={(e) => onTagClick(e, tag)}
                title={`タグ「${tag}」で絞り込む`}
              >
                {tag}
              </button>
            ))}
            {model.tags.length > 3 && (
              <span className="card-tag" style={{ cursor: 'default' }}>
                +{model.tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

const UI_STATE_STORAGE_KEY = 'civitai_downloader_ui_state_v1';
const BOOKMARKS_STORAGE_KEY = 'civitai_downloader_bookmarks_v1';

interface PersistedUiState {
  activeView: 'browse' | 'bookmarks' | 'url' | 'library' | 'queue';
  inputMode: 'single' | 'batch';
  searchQuery: string;
  filterSort: NonNullable<ModelSearchParams['sort']>;
  filters: BrowseFilters;
  pageLimit: number;
  theme: 'dark' | 'light';
}

function loadBookmarks(): CivitaiModelInfo[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CivitaiModelInfo[]) : [];
  } catch {
    return [];
  }
}

function loadPersistedUiState(): Partial<PersistedUiState> {
  try {
    const raw = localStorage.getItem(UI_STATE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedUiState>;
  } catch {
    return {};
  }
}

export default function App() {
  const initialUi = useMemo(() => loadPersistedUiState(), []);
  const [activeView, setActiveView] = useState<'browse' | 'bookmarks' | 'url' | 'library' | 'queue'>(
    initialUi.activeView ?? 'browse'
  );
  const [bookmarks, setBookmarks] = useState<CivitaiModelInfo[]>(() => loadBookmarks());
  const [theme, setTheme] = useState<'dark' | 'light'>(initialUi.theme ?? 'dark');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [draftSettings, setDraftSettings] = useState<AppSettings | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // URL / ID 画面用 state
  const [inputMode, setInputMode] = useState<'single' | 'batch'>(initialUi.inputMode ?? 'single');
  const [singleInput, setSingleInput] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [loadingModel, setLoadingModel] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewModel, setPreviewModel] = useState<CivitaiModelInfo | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);

  // カード一覧（モデルを探す）画面用 state
  const [searchQuery, setSearchQuery] = useState(initialUi.searchQuery ?? '');
  const [searchTarget, setSearchTarget] = useState<'query' | 'username' | 'tag'>('query');
  const [filterSort, setFilterSort] = useState<ModelSearchParams['sort']>(
    initialUi.filterSort ?? 'Hot'
  );
  const [filters, setFilters] = useState<BrowseFilters>(() => ({
    ...DEFAULT_BROWSE_FILTERS,
    ...(initialUi.filters ?? {}),
  }));
  const [draftFilters, setDraftFilters] = useState<BrowseFilters>(DEFAULT_BROWSE_FILTERS);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [customBaseModelInput, setCustomBaseModelInput] = useState('');
  const [browseItems, setBrowseItems] = useState<CivitaiModelInfo[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState<number>(1);
  // pageCursors[n] = n+1 ページ目を取るための cursor（pageCursors[0] は常に undefined）
  const [pageCursors, setPageCursors] = useState<Array<string | undefined>>([undefined]);
  const [totalItems, setTotalItems] = useState<number | undefined>(undefined);
  const [pageLimit, setPageLimit] = useState<number>(initialUi.pageLimit ?? 24);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [quickAddedIds, setQuickAddedIds] = useState<Set<number>>(new Set());

  // カードクリック時の詳細モーダル用 state
  const [detailModel, setDetailModel] = useState<CivitaiModelInfo | null>(null);
  const [detailVersionId, setDetailVersionId] = useState<number | null>(null);
  const [detailImageIndex, setDetailImageIndex] = useState(0);
  const [lightboxImageIndex, setLightboxImageIndex] = useState<number | null>(null);
  const [detailDescTab, setDetailDescTab] = useState<'model' | 'version'>('model');
  const [showTranslatedDesc, setShowTranslatedDesc] = useState(false);
  const [translatingDesc, setTranslatingDesc] = useState(false);
  const [translationCache, setTranslationCache] = useState<Record<string, string>>({});
  const [versionImagesCache, setVersionImagesCache] = useState<Record<number, CivitaiImageInfo[]>>(
    {}
  );

  // キュー & トースト & Buzz残高
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [buzzInfo, setBuzzInfo] = useState<{ loggedIn: boolean; balance: number | null }>({
    loggedIn: false,
    balance: null,
  });
  const [updateInfo, setUpdateInfo] = useState<UpdateStatusInfo>({
    state: 'idle',
    currentVersion: '0.1.0',
  });
  const [downloadedIndex, setDownloadedIndex] = useState<{
    fileNames: Set<string>;
    modelIds: Set<number>;
    versionIds: Set<number>;
  }>({
    fileNames: new Set(),
    modelIds: new Set(),
    versionIds: new Set(),
  });

  // ダウンロード済み（ライブラリ）画面用 state
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [libraryTab, setLibraryTab] = useState<'local' | 'archive'>('local');
  const [libraryFilter, setLibraryFilter] = useState('');
  const [transferMode, setTransferMode] = useState<TransferMode>('copy');
  const [treeDropPath, setTreeDropPath] = useState<string | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [libraryPreview, setLibraryPreview] = useState<{ src: string; title: string } | null>(null);
  const completedIdsRef = useRef<Set<string>>(new Set());

  const loadLibrary = useCallback(async () => {
    try {
      setLibrary(await window.api.listLibrary());
    } catch {
      // ignore
    }
  }, []);

  const refreshDownloadedFiles = useCallback(async () => {
    try {
      const res = await window.api.scanDownloadedFiles();
      setDownloadedIndex({
        fileNames: new Set(res.fileNames),
        modelIds: new Set(res.modelIds),
        versionIds: new Set(res.versionIds),
      });
    } catch {
      // ignore
    }
  }, []);

  const isFileDownloaded = useCallback(
    (fileName: string) => downloadedIndex.fileNames.has(fileName.toLowerCase()),
    [downloadedIndex]
  );

  const isModelDownloaded = useCallback(
    (model: CivitaiModelInfo) => {
      if (downloadedIndex.modelIds.has(model.id)) return true;
      return model.modelVersions.some(
        (v) =>
          downloadedIndex.versionIds.has(v.id) ||
          v.files.some((f) => downloadedIndex.fileNames.has(f.name.toLowerCase()))
      );
    },
    [downloadedIndex]
  );

  const refreshBuzzBalance = useCallback(async () => {
    try {
      const info = await window.api.getBuzzBalance();
      setBuzzInfo(info);
    } catch {
      // ignore
    }
  }, []);

  const handleOpenCivitaiWebWindow = useCallback(
    async (url?: string) => {
      await window.api.openCivitaiWebWindow(url);
      await refreshBuzzBalance();
    },
    [refreshBuzzBalance]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    window.api.getSettings().then(setSettings);
    window.api.getUpdateStatus().then(setUpdateInfo);
    const unsubscribeUpdate = window.api.onUpdateStatus(setUpdateInfo);
    window.api.getDownloads().then((list) => {
      setTasks(list);
      completedIdsRef.current = new Set(list.filter((t) => t.status === 'completed').map((t) => t.id));
    });
    refreshBuzzBalance();
    refreshDownloadedFiles();
    loadLibrary();
    const unsubscribe = window.api.onDownloadsUpdated((updated) => {
      setTasks(updated);
      // 新しく完了したタスクがあった時だけ再スキャン（進捗更新のたびに走らないように）
      const completedNow = updated.filter((t) => t.status === 'completed').map((t) => t.id);
      const hasNewCompleted = completedNow.some((id) => !completedIdsRef.current.has(id));
      completedIdsRef.current = new Set(completedNow);
      if (hasNewCompleted) {
        refreshDownloadedFiles();
        loadLibrary();
      }
    });
    return () => {
      unsubscribe();
      unsubscribeUpdate();
    };
  }, [refreshBuzzBalance, refreshDownloadedFiles, loadLibrary]);

  useEffect(() => {
    if (activeView === 'library') {
      loadLibrary();
    }
  }, [activeView, loadLibrary]);

  const loadBrowseModels = useCallback(
    async (opts?: { page?: number; cursor?: string }) => {
      const targetPage = opts?.page ?? 1;
      setBrowseLoading(true);
      setBrowseError(null);
      try {
        const res = await window.api.searchModels({
          query: searchQuery.trim() || undefined,
          tag: filters.tag.trim() || undefined,
          username: filters.username.trim() || undefined,
          types: filters.types.length > 0 ? filters.types : undefined,
          baseModels: filters.baseModels.length > 0 ? filters.baseModels : undefined,
          sort: filterSort,
          period: filters.period,
          // クリエイター一覧では NSFW も拾う（false だと件数が大きく減る）
          nsfw: filters.username.trim() ? true : filters.nsfw,
          earlyAccess: filters.earlyAccess || undefined,
          allowNoCredit: filters.allowNoCredit || undefined,
          allowDerivatives: filters.allowDerivatives || undefined,
          allowCommercialUse:
            filters.allowCommercialUse.length > 0 ? filters.allowCommercialUse : undefined,
          limit: pageLimit,
          // Civitai は page 番号だけでは次ページに進まない（同じ結果が返る）。cursor 必須。
          cursor: targetPage > 1 ? opts?.cursor : undefined,
          page: targetPage > 1 ? targetPage : undefined,
        });

        if (res.items.length === 0 && targetPage > 1) {
          setNextCursor(undefined);
          return;
        }

        setBrowseItems(res.items);
        setNextCursor(res.nextCursor);
        setCurrentPage(targetPage);
        setPageCursors((prev) => {
          const next = targetPage === 1 ? [undefined] : [...prev];
          // 次ページ用の cursor を pageCursors[targetPage] に保存
          if (res.nextCursor) {
            next[targetPage] = res.nextCursor;
          }
          return next;
        });
        if (targetPage === 1 || typeof res.totalItems === 'number') {
          setTotalItems(res.totalItems);
        }
        mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setBrowseError(err instanceof Error ? err.message : String(err));
      } finally {
        setBrowseLoading(false);
      }
    },
    [searchQuery, filterSort, filters, pageLimit]
  );

  const handleGoToPage = useCallback(
    (page: number) => {
      if (browseLoading || page < 1 || page === currentPage) return;
      if (page === 1) {
        loadBrowseModels({ page: 1 });
        return;
      }
      const cursor = pageCursors[page - 1];
      if (!cursor) return;
      loadBrowseModels({ page, cursor });
    },
    [browseLoading, currentPage, pageCursors, loadBrowseModels]
  );

  const renderBrowsePagination = () => {
    const hasNextPage = Boolean(nextCursor);
    if (!(currentPage > 1 || hasNextPage)) return null;

    const knownPages = pageCursors.length;
    const estimatedTotalPages =
      typeof totalItems === 'number' && totalItems > 0
        ? Math.max(knownPages, Math.ceil(totalItems / pageLimit))
        : undefined;
    const maxPage = estimatedTotalPages ?? knownPages;

    const rawPages = new Set<number>([1, currentPage, maxPage]);
    if (currentPage - 1 >= 1) rawPages.add(currentPage - 1);
    if (currentPage + 1 <= maxPage) rawPages.add(currentPage + 1);
    const sortedPages = Array.from(rawPages).sort((a, b) => a - b);

    const items: Array<number | 'ellipsis'> = [];
    for (let i = 0; i < sortedPages.length; i++) {
      if (i > 0 && sortedPages[i] - sortedPages[i - 1] > 1) {
        items.push('ellipsis');
      }
      items.push(sortedPages[i]);
    }

    return (
      <nav className="pagination-wrap" aria-label="ページネーション">
        <div className="pagination-bar">
          <button
            type="button"
            className="pagination-btn pagination-nav"
            disabled={browseLoading || currentPage <= 1}
            onClick={() => handleGoToPage(currentPage - 1)}
          >
            <ChevronLeft size={15} />
            前へ
          </button>

          {items.map((item, idx) =>
            item === 'ellipsis' ? (
              <span key={`e-${idx}`} className="pagination-ellipsis">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`pagination-btn ${item === currentPage ? 'active' : ''}`}
                disabled={browseLoading || item > knownPages}
                onClick={() => handleGoToPage(item)}
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            className="pagination-btn pagination-nav"
            disabled={browseLoading || !hasNextPage}
            onClick={() => handleGoToPage(currentPage + 1)}
          >
            次へ
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="pagination-info">
          {estimatedTotalPages
            ? `${estimatedTotalPages.toLocaleString()}ページ中 ${currentPage}ページ目`
            : hasNextPage
              ? `${currentPage}ページ目（続きあり）`
              : `${currentPage}ページ目`}
        </div>
      </nav>
    );
  };

  const bookmarkedIds = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore storage quota errors
    }
  }, [bookmarks]);

  const handleToggleBookmark = useCallback(
    (e: React.MouseEvent, model: CivitaiModelInfo) => {
      e.stopPropagation();
      setBookmarks((prev) => {
        const exists = prev.some((m) => m.id === model.id);
        if (exists) {
          showToast(`「${model.name}」のブックマークを解除しました`);
          return prev.filter((m) => m.id !== model.id);
        }
        showToast(`「${model.name}」をブックマークに追加しました`);
        return [model, ...prev];
      });
    },
    [showToast]
  );

  const handleEnqueueAllBookmarks = async () => {
    let added = 0;
    for (const model of bookmarks) {
      const v = model.modelVersions[0];
      if (!v) continue;
      try {
        await window.api.enqueueDownload({ model, versionId: v.id });
        added++;
      } catch {
        // continue
      }
    }
    if (added > 0) {
      showToast(`ブックマーク内の ${added} 件をキューに追加しました`);
    }
  };

  // テーマを DOM に反映
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // 前回の表示タブ・検索・フィルター・ソート・テーマ設定を自動保存
  useEffect(() => {
    try {
      const stateToSave: PersistedUiState = {
        activeView,
        inputMode,
        searchQuery,
        filterSort: filterSort ?? 'Hot',
        filters,
        pageLimit,
        theme,
      };
      localStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // ignore storage quota errors
    }
  }, [activeView, inputMode, searchQuery, filterSort, filters, pageLimit, theme]);

  // 初回 & フィルター変更時にモデル一覧を取得
  useEffect(() => {
    loadBrowseModels({ page: 1 });
  }, [filterSort, filters, pageLimit]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.period !== 'AllTime') count++;
    count += filters.types.length;
    count += filters.baseModels.length;
    if (filters.tag.trim()) count++;
    if (filters.username.trim()) count++;
    if (filters.nsfw) count++;
    if (filters.earlyAccess) count++;
    if (filters.allowNoCredit) count++;
    if (filters.allowDerivatives) count++;
    count += filters.allowCommercialUse.length;
    return count;
  }, [filters]);

  const openFilterDrawer = () => {
    setDraftFilters({
      ...filters,
      types: [...filters.types],
      baseModels: [...filters.baseModels],
      allowCommercialUse: [...filters.allowCommercialUse],
    });
    setShowFilterDrawer(true);
  };

  const toggleDraftArrayItem = (
    key: 'types' | 'baseModels' | 'allowCommercialUse',
    value: string
  ) => {
    setDraftFilters((prev) => {
      const list = prev[key];
      const exists = list.includes(value);
      return {
        ...prev,
        [key]: exists ? list.filter((item) => item !== value) : [...list, value],
      };
    });
  };

  const handleAddCustomBaseModel = () => {
    const val = customBaseModelInput.trim();
    if (!val) return;
    setDraftFilters((prev) => ({
      ...prev,
      baseModels: prev.baseModels.includes(val) ? prev.baseModels : [...prev.baseModels, val],
    }));
    setCustomBaseModelInput('');
  };

  const selectedVersion = useMemo(() => {
    if (!previewModel) return null;
    return (
      previewModel.modelVersions.find((v) => v.id === selectedVersionId) ??
      previewModel.modelVersions[0] ??
      null
    );
  }, [previewModel, selectedVersionId]);

  useEffect(() => {
    if (!selectedVersion) {
      setSelectedFileId(null);
      return;
    }
    const primary = selectedVersion.files.find((f) => f.primary) ?? selectedVersion.files[0];
    setSelectedFileId(primary?.id ?? null);
  }, [selectedVersion]);

  const detailVersion = useMemo(() => {
    if (!detailModel) return null;
    return (
      detailModel.modelVersions.find((v) => v.id === detailVersionId) ??
      detailModel.modelVersions[0] ??
      null
    );
  }, [detailModel, detailVersionId]);

  useEffect(() => {
    setDetailImageIndex(0);
    setLightboxImageIndex(null);
    setShowTranslatedDesc(false);
  }, [detailVersion, detailDescTab]);

  // 詳細モーダルで選択中のバージョンのメタデータ付き画像を /api/v1/images から取得
  useEffect(() => {
    if (!detailVersion) return;
    const vid = detailVersion.id;
    if (versionImagesCache[vid]) return;
    let cancelled = false;
    window.api
      .fetchVersionImages(vid)
      .then((imgs) => {
        if (!cancelled && imgs.length > 0) {
          setVersionImagesCache((prev) => ({ ...prev, [vid]: imgs }));
        }
      })
      .catch(() => {
        // 取得失敗時はモデル付属の画像にフォールバック
      });
    return () => {
      cancelled = true;
    };
  }, [detailVersion, versionImagesCache]);

  const activeDownloadCount = useMemo(
    () => tasks.filter((t) => t.status === 'downloading' || t.status === 'queued').length,
    [tasks]
  );

  const handleFetchSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleInput.trim()) return;
    setErrorMsg(null);
    setLoadingModel(true);
    try {
      const model = await window.api.fetchModel(singleInput.trim());
      setPreviewModel(model);
      setSelectedVersionId(model.selectedVersionId ?? model.modelVersions[0]?.id ?? null);
    } catch (err) {
      setPreviewModel(null);
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingModel(false);
    }
  };

  const handleEnqueueSingle = async () => {
    if (!previewModel || !selectedVersion) return;
    setErrorMsg(null);
    try {
      await window.api.enqueueDownload({
        model: previewModel,
        versionId: selectedVersion.id,
        fileId: selectedFileId ?? undefined,
      });
      showToast(`「${previewModel.name}」をキューに追加しました`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleQuickDownload = useCallback(
    async (e: React.MouseEvent, model: CivitaiModelInfo) => {
      e.stopPropagation();
      const version = model.modelVersions[0];
      if (!version) return;
      try {
        await window.api.enqueueDownload({ model, versionId: version.id });
        setQuickAddedIds((prev) => new Set(prev).add(model.id));
        showToast(`「${model.name}」をキューに追加しました`);
      } catch (err) {
        setBrowseError(err instanceof Error ? err.message : String(err));
      }
    },
    [showToast]
  );

  const handleOpenDetailModal = useCallback((model: CivitaiModelInfo) => {
    setDetailModel(model);
    setDetailVersionId(model.selectedVersionId ?? model.modelVersions[0]?.id ?? null);
  }, []);

  const handleFilterByCreator = useCallback(
    (creator: string) => {
      setDetailModel(null);
      setLightboxImageIndex(null);
      setActiveView('browse');
      setSearchQuery('');
      setSearchTarget('query');
      // クリエイター一覧は「その人のモデル」を見たい意図なので、
      // Period / タイプ / ベースモデルなどの他条件はクリアする（NSFW 設定だけ維持）
      setFilters({
        ...DEFAULT_BROWSE_FILTERS,
        username: creator,
        nsfw: true,
      });
      setFilterSort('Newest');
      showToast(`クリエイター「${creator}」のモデル一覧を表示します（他の絞り込みは解除）`);
    },
    [showToast]
  );

  const handleJumpToLora = useCallback(
    async (lora: ExtractedLoraResource) => {
      try {
        if (lora.modelVersionId) {
          showToast(`「${lora.name}」のモデル情報を取得中...`);
          const model = await window.api.fetchModel(`v:${lora.modelVersionId}`);
          setLightboxImageIndex(null);
          setDetailModel(model);
          setDetailVersionId(model.selectedVersionId ?? model.modelVersions[0]?.id ?? null);
          return;
        }
        if (lora.hash) {
          showToast(`「${lora.name}」をハッシュから検索中...`);
          const model = await window.api.fetchModelByHash(lora.hash);
          setLightboxImageIndex(null);
          setDetailModel(model);
          setDetailVersionId(model.selectedVersionId ?? model.modelVersions[0]?.id ?? null);
          return;
        }
      } catch {
        // 見つからない場合はアプリ内検索へフォールバック
      }
      setLightboxImageIndex(null);
      setDetailModel(null);
      setActiveView('browse');
      setSearchQuery(lora.name);
      showToast(`「${lora.name}」で検索します`);
    },
    [showToast]
  );

  const handleFilterByTag = useCallback(
    (e: React.MouseEvent, tag: string) => {
      e.stopPropagation();
      setActiveView('browse');
      setFilters((prev) => ({
        ...prev,
        tag,
      }));
      showToast(`タグ「${tag}」で絞り込みました`);
    },
    [showToast]
  );

  const handleEnqueueFileFromDetail = async (fileId?: number) => {
    if (!detailModel || !detailVersion) return;
    try {
      await window.api.enqueueDownload({
        model: detailModel,
        versionId: detailVersion.id,
        fileId,
      });
      setQuickAddedIds((prev) => new Set(prev).add(detailModel.id));
      showToast(`「${detailModel.name} (${detailVersion.name})」をキューに追加しました`);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleEnqueueAllVersionsFromDetail = async () => {
    if (!detailModel) return;
    try {
      for (const v of detailModel.modelVersions) {
        await window.api.enqueueDownload({ model: detailModel, versionId: v.id });
      }
      setQuickAddedIds((prev) => new Set(prev).add(detailModel.id));
      showToast(`「${detailModel.name}」の全 ${detailModel.modelVersions.length} バージョンをキューに追加しました`);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddAllVersionsToBatchUrl = () => {
    if (!detailModel) return;
    const urls = detailModel.modelVersions.map(
      (v) => `https://civitai.com/models/${detailModel.id}?modelVersionId=${v.id}`
    );
    setBatchInput((prev) => (prev.trim() ? `${prev.trim()}\n${urls.join('\n')}` : urls.join('\n')));
    showToast(`全 ${urls.length} 件のURLを一括リストに追加しました`);
  };

  const handleBatchEnqueue = async () => {
    const lines = batchInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setErrorMsg(null);
    setLoadingModel(true);
    const errors: string[] = [];
    let added = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      setBatchProgress(`${i + 1} / ${lines.length} 件目を解析中...`);
      try {
        const model = await window.api.fetchModel(line);
        const versionId = model.selectedVersionId ?? model.modelVersions[0]?.id;
        if (versionId) {
          await window.api.enqueueDownload({ model, versionId });
          added++;
        }
      } catch (err) {
        errors.push(`${line}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    setBatchProgress(null);
    setLoadingModel(false);
    if (added > 0) {
      showToast(`${added} 件のモデルをキューに追加しました`);
    }
    if (errors.length > 0) {
      setErrorMsg(`一部のURLでエラーが発生しました:\n${errors.join('\n')}`);
    } else {
      setBatchInput('');
    }
  };

  const handleTransferToDir = async (key: string, destDir: string, label: string) => {
    setCopyBusy(true);
    try {
      const res = await window.api.transferLibraryEntryToDir(key, destDir, transferMode, label);
      const verb = transferMode === 'move' ? '移動' : 'コピー';
      if (res.copied.length > 0) {
        showToast(`「${label}」へ${verb}しました（${res.copied.length} ファイル）`);
      } else {
        showToast(`「${label}」には同じファイルが既にあるためスキップしました`);
      }
    } catch (err) {
      const verb = transferMode === 'move' ? '移動' : 'コピー';
      showToast(`${verb}失敗: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCopyBusy(false);
      loadLibrary();
      refreshDownloadedFiles();
    }
  };

  const handleAddTreeRoot = async () => {
    if (!settings) return;
    const dir = await window.api.selectDirectory();
    if (!dir) return;
    if (settings.copyTargets.some((t) => t.rootDir === dir)) {
      showToast('そのフォルダーは既にツリーに追加されています');
      return;
    }
    const name = dir.split(/[\\/]/).filter(Boolean).pop() || dir;
    const next: AppSettings = {
      ...settings,
      copyTargets: [
        ...settings.copyTargets,
        { id: `target-${Date.now().toString(36)}`, name, rootDir: dir },
      ],
    };
    const saved = await window.api.saveSettings(next);
    setSettings(saved);
    showToast(`「${name}」をツリーに追加しました`);
  };

  const handleRemoveTreeRoot = async (targetId: string) => {
    if (!settings) return;
    const target = settings.copyTargets.find((t) => t.id === targetId);
    if (!target) return;
    const label = target.name || target.rootDir;
    if (
      !window.confirm(
        `「${label}」をフォルダツリーから外します。\n実フォルダや中のファイルは削除されません。よろしいですか？`
      )
    ) {
      return;
    }
    const next: AppSettings = {
      ...settings,
      copyTargets: settings.copyTargets.filter((t) => t.id !== targetId),
    };
    const saved = await window.api.saveSettings(next);
    setSettings(saved);
    showToast(`「${label}」をツリーから外しました`);
  };

  const handleCopyLibraryEntry = async (entry: LibraryEntry, targetId: string) => {
    const target = settings?.copyTargets.find((t) => t.id === targetId);
    setCopyBusy(true);
    try {
      const res = await window.api.copyLibraryEntry(entry.key, targetId);
      const label = target?.name ?? 'コピー先';
      if (res.copied.length > 0) {
        showToast(`${label} にコピーしました（${res.copied.length} ファイル）`);
      } else {
        showToast(`${label} には同じファイルが既にあるためスキップしました`);
      }
    } catch (err) {
      showToast(`コピー失敗: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCopyBusy(false);
      loadLibrary();
    }
  };

  const handleRemoveLibraryEntry = async (entry: LibraryEntry) => {
    if (!window.confirm(`「${entry.fileName}」を履歴から削除します。ファイルは削除されません。よろしいですか？`)) {
      return;
    }
    await window.api.removeLibraryEntry(entry.key);
    loadLibrary();
    refreshDownloadedFiles();
  };

  const updateDraftCopyTarget = (index: number, patch: Partial<CopyTarget>) => {
    setDraftSettings((prev) =>
      prev
        ? {
            ...prev,
            copyTargets: prev.copyTargets.map((t, i) => (i === index ? { ...t, ...patch } : t)),
          }
        : prev
    );
  };

  const addDraftCopyTarget = (name: string) => {
    setDraftSettings((prev) =>
      prev
        ? {
            ...prev,
            copyTargets: [
              ...prev.copyTargets,
              { id: `target-${Date.now().toString(36)}`, name, rootDir: '' },
            ],
          }
        : prev
    );
  };

  const removeDraftCopyTarget = (index: number) => {
    setDraftSettings((prev) =>
      prev ? { ...prev, copyTargets: prev.copyTargets.filter((_, i) => i !== index) } : prev
    );
  };

  const handleSetLibraryArchived = async (entry: LibraryEntry, archived: boolean) => {
    await window.api.setLibraryArchived(entry.key, archived);
    loadLibrary();
    showToast(archived ? 'アーカイブへ移動しました（DL済表示は維持されます）' : 'ローカル一覧へ戻しました');
  };

  const handleArchiveAllCopied = async () => {
    const targets = library.filter((e) => e.exists && !e.archived && e.copies.length > 0);
    if (targets.length === 0) return;
    for (const e of targets) {
      await window.api.setLibraryArchived(e.key, true);
    }
    loadLibrary();
    showToast(`コピー済みの ${targets.length} 件をアーカイブしました`);
  };

  const libraryCounts = useMemo(() => {
    let local = 0;
    let archive = 0;
    let copiedLocal = 0;
    for (const e of library) {
      if (e.exists && !e.archived) {
        local++;
        if (e.copies.length > 0) copiedLocal++;
      } else {
        archive++;
      }
    }
    return { local, archive, copiedLocal };
  }, [library]);

  const libraryVisible = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    return library.filter((e) => {
      const isLocal = e.exists && !e.archived;
      if (libraryTab === 'local' ? !isLocal : isLocal) return false;
      if (!q) return true;
      return `${e.modelName} ${e.versionName} ${e.fileName}`.toLowerCase().includes(q);
    });
  }, [library, libraryTab, libraryFilter]);

  const openSettingsModal = () => {
    if (settings) {
      setDraftSettings({
        ...settings,
        typeFolders: { ...settings.typeFolders },
      });
      setShowSettings(true);
    }
  };

  const handleSaveSettings = async () => {
    if (!draftSettings) return;
    const saved = await window.api.saveSettings(draftSettings);
    setSettings(saved);
    setShowSettings(false);
    refreshDownloadedFiles();
    showToast('設定を保存しました');
  };

  const handlePickDirectory = async () => {
    const dir = await window.api.selectDirectory();
    if (dir && draftSettings) {
      setDraftSettings({ ...draftSettings, baseDownloadDir: dir });
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-title">
          <Download size={18} color="#4f8cff" />
          <span>Civitai Downloader</span>
        </div>

        <nav className="nav-tabs">
          <button
            className={`nav-tab ${activeView === 'browse' ? 'active' : ''}`}
            onClick={() => setActiveView('browse')}
          >
            <LayoutGrid size={15} />
            モデルを探す
          </button>
          <button
            className={`nav-tab ${activeView === 'bookmarks' ? 'active' : ''}`}
            onClick={() => setActiveView('bookmarks')}
          >
            <Bookmark size={15} />
            ブックマーク
            {bookmarks.length > 0 && <span className="nav-badge">{bookmarks.length}</span>}
          </button>
          <button
            className={`nav-tab ${activeView === 'url' ? 'active' : ''}`}
            onClick={() => setActiveView('url')}
          >
            <Link2 size={15} />
            URL / ID で追加
          </button>
          <button
            className={`nav-tab ${activeView === 'library' ? 'active' : ''}`}
            onClick={() => setActiveView('library')}
          >
            <HardDrive size={15} />
            ダウンロード済み
            {libraryCounts.local > 0 && (
              <span className="nav-badge">{libraryCounts.local}</span>
            )}
          </button>
          <button
            className={`nav-tab ${activeView === 'queue' ? 'active' : ''}`}
            onClick={() => setActiveView('queue')}
          >
            <ListChecks size={15} />
            ダウンロードキュー
            {tasks.length > 0 && (
              <span className="nav-badge">
                {activeDownloadCount > 0 ? `${activeDownloadCount} 進行中` : tasks.length}
              </span>
            )}
          </button>
        </nav>

        <div className="header-actions">
          {updateInfo.state === 'available' && (
            <button
              className="btn btn-primary"
              onClick={() => window.api.downloadUpdate()}
              title={`v${updateInfo.latestVersion} をダウンロード`}
            >
              <Download size={14} />
              v{updateInfo.latestVersion} に更新
            </button>
          )}
          {updateInfo.state === 'downloading' && (
            <button className="btn" disabled>
              更新中 {updateInfo.percent ?? 0}%
            </button>
          )}
          {updateInfo.state === 'downloaded' && (
            <button
              className="btn btn-primary"
              onClick={() => window.api.installUpdate()}
              title="アプリを再起動して最新バージョンを適用"
            >
              再起動して更新
            </button>
          )}
          <button
            className="btn"
            onClick={() =>
              handleOpenCivitaiWebWindow(
                buzzInfo.loggedIn ? 'https://civitai.com/user/buzz-dashboard' : 'https://civitai.com/login'
              )
            }
            title={
              buzzInfo.loggedIn
                ? 'Civitai Buzz ダッシュボードを開く（閉じると残高を更新）'
                : 'アプリ内で Civitai にログインして Buzz 残高表示・早期アクセス購入を有効化'
            }
          >
            <Zap size={14} color="#f59e0b" />
            {buzzInfo.loggedIn
              ? buzzInfo.balance !== null
                ? `${buzzInfo.balance.toLocaleString()} Buzz`
                : 'ログイン済'
              : 'Civitai ログイン'}
          </button>
          <button
            className="btn btn-icon"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          {settings && (
            <button
              className="btn"
              onClick={() => window.api.openPath(settings.baseDownloadDir)}
              title="保存先フォルダを開く"
            >
              <FolderOpen size={15} />
              保存先
            </button>
          )}
          <button className="btn" onClick={openSettingsModal}>
            <Settings size={15} />
            設定
          </button>
        </div>
      </header>

      <main
        className="main"
        ref={mainScrollRef}
        onScroll={(e) => {
          setShowScrollTop(e.currentTarget.scrollTop > 320);
        }}
      >
        {activeView === 'browse' && (
          <>
            <section className="card browse-sticky-bar">
              <form
                className="filter-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = searchQuery.trim();
                  if (searchTarget === 'username' && trimmed) {
                    setFilters({
                      ...DEFAULT_BROWSE_FILTERS,
                      username: trimmed,
                      nsfw: true,
                    });
                    setFilterSort('Newest');
                    setSearchQuery('');
                    setSearchTarget('query');
                    return;
                  }
                  if (searchTarget === 'tag' && trimmed) {
                    setFilters((p) => ({ ...p, tag: trimmed }));
                    setSearchQuery('');
                    setSearchTarget('query');
                    return;
                  }
                  loadBrowseModels({ page: 1 });
                }}
              >
                <select
                  className="select"
                  style={{ width: 122 }}
                  value={searchTarget}
                  onChange={(e) =>
                    setSearchTarget(e.target.value as 'query' | 'username' | 'tag')
                  }
                  title="検索対象を切り替え（ユーザー名・タグは絞り込み条件に追加されます）"
                >
                  <option value="query">モデル名</option>
                  <option value="username">ユーザー名</option>
                  <option value="tag">タグ</option>
                </select>

                <div style={{ flex: 1, minWidth: 200 }}>
                  <input
                    className="input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      searchTarget === 'username'
                        ? 'ユーザー名で絞り込み（確定後さらにモデル名で検索可能）'
                        : searchTarget === 'tag'
                          ? 'タグ名で絞り込み（確定後さらにモデル名で検索可能）'
                          : 'モデル名で検索 (例: anime, flux, pony, lora...)'
                    }
                  />
                </div>

                <select
                  className="select"
                  style={{ width: 175 }}
                  value={filterSort}
                  onChange={(e) => setFilterSort(e.target.value as ModelSearchParams['sort'])}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn"
                  onClick={openFilterDrawer}
                >
                  <SlidersHorizontal size={15} />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="filter-btn-badge">{activeFilterCount}</span>
                  )}
                </button>

                <button className="btn btn-primary" type="submit" disabled={browseLoading}>
                  <Search size={15} />
                  検索
                </button>
              </form>

              {activeFilterCount > 0 && (
                <div className="active-filters-bar">
                  {filters.period !== 'AllTime' && (
                    <span className="active-filter-tag">
                      Period: {filters.period}
                      <button
                        onClick={() => setFilters((p) => ({ ...p, period: 'AllTime' }))}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {filters.types.map((t) => (
                    <span key={t} className="active-filter-tag">
                      {MODEL_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t}
                      <button
                        onClick={() =>
                          setFilters((p) => ({ ...p, types: p.types.filter((x) => x !== t) }))
                        }
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {filters.baseModels.map((bm) => (
                    <span key={bm} className="active-filter-tag">
                      Base: {bm}
                      <button
                        onClick={() =>
                          setFilters((p) => ({
                            ...p,
                            baseModels: p.baseModels.filter((x) => x !== bm),
                          }))
                        }
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {filters.tag.trim() && (
                    <span className="active-filter-tag">
                      #{filters.tag.trim()}
                      <button onClick={() => setFilters((p) => ({ ...p, tag: '' }))}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {filters.username.trim() && (
                    <span className="active-filter-tag">
                      Creator: {filters.username.trim()}
                      <button onClick={() => setFilters((p) => ({ ...p, username: '' }))}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {filters.nsfw && (
                    <span className="active-filter-tag">
                      NSFW
                      <button onClick={() => setFilters((p) => ({ ...p, nsfw: false }))}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {filters.earlyAccess && (
                    <span className="active-filter-tag">
                      Early Access
                      <button onClick={() => setFilters((p) => ({ ...p, earlyAccess: false }))}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  <button
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={() => setFilters(DEFAULT_BROWSE_FILTERS)}
                  >
                    すべてクリア
                  </button>
                </div>
              )}

              {browseError && <div className="error-box">{browseError}</div>}
            </section>

            {browseLoading && browseItems.length === 0 ? (
              <div className="empty-state">モデル一覧を読み込み中...</div>
            ) : browseItems.length === 0 ? (
              <div className="empty-state">該当するモデルが見つかりませんでした。</div>
            ) : (
              <>
                <div
                  className="row"
                  style={{
                    justifyContent: 'space-between',
                    fontSize: 12.5,
                    color: 'var(--muted)',
                    padding: '0 2px',
                  }}
                >
                  <span>
                    {typeof totalItems === 'number'
                      ? `全 ${totalItems.toLocaleString()} 件中 ${browseItems.length.toLocaleString()} 件を表示中`
                      : nextCursor
                        ? `${currentPage}ページ目（${browseItems.length.toLocaleString()} 件を表示中・続きあり）`
                        : `全 ${browseItems.length.toLocaleString()} 件`}
                  </span>
                  <div className="row" style={{ gap: 8 }}>
                    {browseLoading && <span>読み込み中...</span>}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span>1回の取得件数:</span>
                      <select
                        className="select"
                        style={{ width: 82, padding: '3px 8px', fontSize: 12 }}
                        value={pageLimit}
                        onChange={(e) => setPageLimit(Number(e.target.value))}
                      >
                        <option value={24}>24件</option>
                        <option value={50}>50件</option>
                        <option value={100}>100件</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="model-grid">
                  {browseItems.map((model) => (
                    <ModelCard
                      key={model.id}
                      model={model}
                      isAdded={quickAddedIds.has(model.id)}
                      isBookmarked={bookmarkedIds.has(model.id)}
                      isDownloaded={isModelDownloaded(model)}
                      forceEarlyAccessBadge={filters.earlyAccess}
                      onSelect={handleOpenDetailModal}
                      onQuickDownload={handleQuickDownload}
                      onToggleBookmark={handleToggleBookmark}
                      onTagClick={handleFilterByTag}
                    />
                  ))}
                </div>

                {renderBrowsePagination()}
              </>
            )}
          </>
        )}

        {activeView === 'bookmarks' && (
          <>
            <section className="card">
              <div className="section-header" style={{ marginBottom: 0 }}>
                <div className="section-title">
                  <Bookmark size={16} color="#f59e0b" />
                  ブックマーク ({bookmarks.length})
                </div>
                {bookmarks.length > 0 && (
                  <button className="btn btn-primary" onClick={handleEnqueueAllBookmarks}>
                    <Download size={15} />
                    すべてキューに追加
                  </button>
                )}
              </div>
            </section>

            {bookmarks.length === 0 ? (
              <div className="empty-state">
                ブックマークはまだありません。カード右上または詳細画面のしおりアイコンから追加できます。
              </div>
            ) : (
              <div className="model-grid">
                {bookmarks.map((model) => (
                  <ModelCard
                    key={model.id}
                    model={model}
                    isAdded={quickAddedIds.has(model.id)}
                    isBookmarked={true}
                    isDownloaded={isModelDownloaded(model)}
                    onSelect={handleOpenDetailModal}
                    onQuickDownload={handleQuickDownload}
                    onToggleBookmark={handleToggleBookmark}
                    onTagClick={handleFilterByTag}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeView === 'url' && (
          <section className="card">
            <div className="tabs">
              <button
                className={`tab ${inputMode === 'single' ? 'active' : ''}`}
                onClick={() => setInputMode('single')}
              >
                単体URL / ID で確認して追加
              </button>
              <button
                className={`tab ${inputMode === 'batch' ? 'active' : ''}`}
                onClick={() => setInputMode('batch')}
              >
                複数URLを一括追加
              </button>
            </div>

            {inputMode === 'single' ? (
              <form className="row" onSubmit={handleFetchSingle}>
                <input
                  className="input"
                  type="text"
                  value={singleInput}
                  onChange={(e) => setSingleInput(e.target.value)}
                  placeholder="https://civitai.com/models/12345 または モデルID (例: 12345 / v:67890)"
                />
                <button className="btn btn-primary" type="submit" disabled={loadingModel}>
                  <Search size={15} />
                  {loadingModel ? '取得中...' : 'モデル情報を取得'}
                </button>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <textarea
                  className="textarea"
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder={
                    'Civitai の URL またはモデルIDを1行に1つずつ入力してください\nhttps://civitai.com/models/12345\nhttps://civitai.com/models/67890?modelVersionId=11111'
                  }
                />
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {batchProgress ??
                      '各モデルの最新（または指定）バージョンのメインファイルを自動でキューに追加します'}
                  </span>
                  <button
                    className="btn btn-primary"
                    onClick={handleBatchEnqueue}
                    disabled={loadingModel || !batchInput.trim()}
                  >
                    <Layers size={15} />
                    {loadingModel ? '一括追加中...' : 'すべてキューに追加'}
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="error-box" style={{ whiteSpace: 'pre-wrap' }}>
                {errorMsg}
              </div>
            )}

            {inputMode === 'single' && previewModel && selectedVersion && (
              <div className="preview-card">
                {selectedVersion.images?.[0]?.url ? (
                  <img
                    className="preview-thumb"
                    src={selectedVersion.images[0].url}
                    alt={previewModel.name}
                  />
                ) : (
                  <div className="preview-thumb" />
                )}

                <div className="preview-meta">
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{previewModel.name}</div>
                    <div className="badges" style={{ marginTop: 6 }}>
                      <span className="badge badge-type">{previewModel.type}</span>
                      {selectedVersion.baseModel && (
                        <span className="badge">{selectedVersion.baseModel}</span>
                      )}
                      {previewModel.creator && (
                        <span className="badge">by {previewModel.creator}</span>
                      )}
                      {previewModel.nsfw && <span className="badge badge-nsfw">NSFW</span>}
                    </div>
                  </div>

                  <div className="row">
                    <div className="field" style={{ flex: 1 }}>
                      <label>バージョン</label>
                      <select
                        className="select"
                        value={selectedVersion.id}
                        onChange={(e) => setSelectedVersionId(Number(e.target.value))}
                      >
                        {previewModel.modelVersions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} {v.baseModel ? `(${v.baseModel})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedVersion.files.length > 0 && (
                      <div className="field" style={{ flex: 1 }}>
                        <label>ファイル</label>
                        <select
                          className="select"
                          value={selectedFileId ?? ''}
                          onChange={(e) => setSelectedFileId(Number(e.target.value))}
                        >
                          {selectedVersion.files.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} ({formatBytes(f.sizeKB * 1024)})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {selectedVersion.trainedWords.length > 0 && (
                    <div className="field">
                      <label>トリガーワード</label>
                      <div className="trigger-words">
                        {selectedVersion.trainedWords.slice(0, 12).map((w, idx) => (
                          <span key={idx} className="trigger-chip">
                            {w}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
                    <button className="btn btn-primary" onClick={handleEnqueueSingle}>
                      <Download size={15} />
                      ダウンロードキューに追加
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {activeView === 'library' && (
          <section className="card library-layout" style={{ flex: 1 }}>
            <div className="library-left">
              <div className="section-header" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="row" style={{ gap: 8 }}>
                  <div className="tree-mode-toggle">
                    <button
                      type="button"
                      className={`tree-mode-btn ${libraryTab === 'local' ? 'active' : ''}`}
                      onClick={() => setLibraryTab('local')}
                    >
                      ローカル ({libraryCounts.local})
                    </button>
                    <button
                      type="button"
                      className={`tree-mode-btn ${libraryTab === 'archive' ? 'active' : ''}`}
                      onClick={() => setLibraryTab('archive')}
                    >
                      アーカイブ ({libraryCounts.archive})
                    </button>
                  </div>
                  {libraryTab === 'local' && libraryCounts.copiedLocal > 0 && (
                    <button
                      type="button"
                      className="btn"
                      onClick={handleArchiveAllCopied}
                      title="コピー済みのモデルをまとめてアーカイブへ移動（DL済表示は維持されます）"
                    >
                      <Archive size={14} />
                      コピー済みをアーカイブ ({libraryCounts.copiedLocal})
                    </button>
                  )}
                </div>
                <input
                  className="input"
                  style={{ maxWidth: 260 }}
                  placeholder="名前・ファイル名で絞り込み"
                  value={libraryFilter}
                  onChange={(e) => setLibraryFilter(e.target.value)}
                />
              </div>

              <div className="library-hint">
                {libraryTab === 'local'
                  ? `下のモデルを右側のフォルダツリーへドラッグ＆ドロップすると、深い階層のフォルダへ直接${transferMode === 'move' ? '移動' : 'コピー'}できます。外部HDDへ移動したモデルは自動で「アーカイブ」に入ります。`
                  : '外部HDDへ移動済みのモデルや手動アーカイブしたモデルの履歴です。ここにあるモデルもカード上では「DL済」のまま維持されます。'}
              </div>

              {libraryVisible.length === 0 ? (
                <div className="empty-state">
                  {library.length === 0
                    ? 'まだダウンロード済みのモデルはありません。'
                    : libraryTab === 'local'
                      ? 'ローカルに未整理のモデルはありません。'
                      : 'アーカイブされたモデルはありません。'}
                </div>
              ) : (
                <div className="library-list">
                  {libraryVisible.map((entry) => (
                    <div
                      key={entry.key}
                      className={`library-row ${entry.exists ? '' : 'missing'}`}
                      draggable={entry.exists}
                      onDragStart={(e) => {
                        if (!entry.exists) {
                          e.preventDefault();
                          return;
                        }
                        e.dataTransfer.setData(LIBRARY_DRAG_MIME, entry.key);
                        e.dataTransfer.setData('text/plain', entry.fileName);
                        e.dataTransfer.effectAllowed = transferMode === 'move' ? 'move' : 'copy';
                      }}
                      title={
                        entry.exists
                          ? '右側のフォルダツリーへドラッグしてドロップ'
                          : '元ファイルがありません'
                      }
                    >
                      {entry.previewSrc ? (
                        <img
                          className="library-thumb"
                          src={
                            entry.previewSrc.startsWith('data:')
                              ? entry.previewSrc
                              : (toCivitaiThumbUrl(entry.previewSrc, 200) ?? entry.previewSrc)
                          }
                          alt={entry.modelName}
                          loading="lazy"
                          title="クリックして拡大表示"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (entry.previewSrc) {
                              setLibraryPreview({
                                src: entry.previewSrc,
                                title: `${entry.modelName} — ${entry.versionName}`,
                              });
                            }
                          }}
                        />
                      ) : (
                        <div className="library-thumb library-thumb-empty" />
                      )}
                      <div className="library-row-main">
                        <div className="row" style={{ gap: 8 }}>
                          <span className="badge badge-type">{entry.modelType}</span>
                          <span className="task-title">
                            {entry.modelName} — {entry.versionName}
                          </span>
                        </div>
                        <div className="task-sub">
                          <span>{entry.fileName}</span>
                          <span>•</span>
                          <span>{formatBytes(entry.sizeBytes)}</span>
                          <span>•</span>
                          <span>{new Date(entry.downloadedAt).toLocaleString('ja-JP')}</span>
                        </div>
                        <div className="task-sub">
                          <span className={entry.exists ? 'lib-ok' : 'lib-missing'}>
                            {entry.exists
                              ? '● ローカルにあります'
                              : '● 移動済み（ローカルにはありません）'}
                          </span>
                          {entry.copies.map((c) => (
                            <span
                              key={`${c.targetId}-${c.destDir}`}
                              className="lib-copy-tag"
                              title={c.destDir}
                            >
                              ✓ {c.targetName} 済
                            </span>
                          ))}
                        </div>
                        {entry.exists && (
                          <div className="task-sub" style={{ fontSize: 11 }}>
                            {entry.lastKnownPath}
                          </div>
                        )}
                      </div>

                      <div className="library-row-actions">
                        {(settings?.copyTargets ?? [])
                          .filter((t) => t.rootDir.trim())
                          .map((target) => (
                            <button
                              key={target.id}
                              className="btn"
                              disabled={!entry.exists || copyBusy}
                              onClick={() => handleCopyLibraryEntry(entry, target.id)}
                              title={`${target.rootDir} の標準フォルダへコピー`}
                            >
                              → {target.name}
                            </button>
                          ))}
                        {entry.exists && (
                          <button
                            className="btn btn-icon"
                            title="フォルダで表示"
                            onClick={() => window.api.showItemInFolder(entry.lastKnownPath)}
                          >
                            <FolderOpen size={15} />
                          </button>
                        )}
                        {libraryTab === 'local' ? (
                          <button
                            className="btn btn-icon"
                            title="アーカイブへ移動（DL済表示は維持されます）"
                            onClick={() => handleSetLibraryArchived(entry, true)}
                          >
                            <Archive size={15} />
                          </button>
                        ) : (
                          entry.exists && (
                            <button
                              className="btn btn-icon"
                              title="ローカル一覧へ戻す"
                              onClick={() => handleSetLibraryArchived(entry, false)}
                            >
                              <ArchiveRestore size={15} />
                            </button>
                          )
                        )}
                        <button
                          className="btn btn-icon"
                          title="履歴から削除（ファイルは削除しません）"
                          onClick={() => handleRemoveLibraryEntry(entry)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className="library-tree-pane">
              <div className="library-tree-header">
                <div className="section-title" style={{ fontSize: 14 }}>
                  <HardDrive size={15} />
                  フォルダツリー
                </div>
                <button className="btn" onClick={handleAddTreeRoot} title="任意のフォルダをツリーに追加">
                  <Plus size={14} />
                  追加
                </button>
              </div>

              <div className="tree-mode-bar">
                <span className="tree-mode-label">ドロップ時の動作:</span>
                <div className="tree-mode-toggle">
                  <button
                    type="button"
                    className={`tree-mode-btn ${transferMode === 'copy' ? 'active' : ''}`}
                    onClick={() => setTransferMode('copy')}
                  >
                    コピー
                  </button>
                  <button
                    type="button"
                    className={`tree-mode-btn ${transferMode === 'move' ? 'active' : ''}`}
                    onClick={() => setTransferMode('move')}
                  >
                    移動
                  </button>
                </div>
              </div>

              <div className="library-tree-body">
                {(settings?.copyTargets ?? []).filter((t) => t.rootDir.trim()).length === 0 ? (
                  <div className="empty-state" style={{ padding: '20px 10px', fontSize: 12.5 }}>
                    表示するフォルダがありません。上の「追加」ボタン、または「設定 → コピー先」から
                    Forge / reForge や外部HDDのフォルダを指定してください。
                  </div>
                ) : (
                  (settings?.copyTargets ?? [])
                    .filter((t) => t.rootDir.trim())
                    .map((target) => (
                      <FolderTreeNode
                        key={`${target.id}:${target.rootDir}`}
                        name={target.name || target.rootDir}
                        dirPath={target.rootDir}
                        depth={0}
                        defaultExpanded={true}
                        dropPath={treeDropPath}
                        onSetDropPath={setTreeDropPath}
                        onDropKey={handleTransferToDir}
                        onRemove={() => handleRemoveTreeRoot(target.id)}
                      />
                    ))
                )}
              </div>
            </aside>
          </section>
        )}

        {activeView === 'queue' && (
          <section className="card" style={{ flex: 1 }}>
            <div className="section-header">
              <div className="section-title">ダウンロードキュー ({tasks.length})</div>
              {tasks.some((t) => t.status === 'completed' || t.status === 'cancelled') && (
                <button className="btn" onClick={() => window.api.clearCompleted()}>
                  完了・キャンセル済みをクリア
                </button>
              )}
            </div>

            {tasks.length === 0 ? (
              <div className="empty-state">
                ダウンロードキューは空です。「モデルを探す」または「URL / ID で追加」からモデルを追加してください。
              </div>
            ) : (
              <div className="queue-list">
                {tasks.map((task) => {
                  const percent =
                    task.totalBytes > 0
                      ? Math.min(100, Math.round((task.downloadedBytes / task.totalBytes) * 100))
                      : task.status === 'completed'
                        ? 100
                        : 0;

                  return (
                    <div key={task.id} className="task-item">
                      {task.previewUrl ? (
                        <img className="task-thumb" src={task.previewUrl} alt={task.modelName} />
                      ) : (
                        <div className="task-thumb" />
                      )}

                      <div className="task-info">
                        <div className="row" style={{ gap: 8 }}>
                          <span className="badge badge-type">{task.modelType}</span>
                          <span className="task-title">
                            {task.modelName} — {task.versionName}
                          </span>
                        </div>

                        <div className="task-sub">
                          <span>{task.fileName}</span>
                          <span>•</span>
                          <span>{STATUS_LABEL[task.status]}</span>
                          <span>•</span>
                          <span>
                            {formatBytes(task.downloadedBytes)} /{' '}
                            {task.totalBytes > 0 ? formatBytes(task.totalBytes) : '?'} ({percent}%)
                          </span>
                          {task.status === 'downloading' && (
                            <>
                              <span>•</span>
                              <span>{formatBytes(task.speedBytesPerSec)}/s</span>
                              <span>•</span>
                              <span>残り {formatEta(task.etaSeconds)}</span>
                            </>
                          )}
                        </div>

                        <div className="progress-track">
                          <div
                            className={`progress-bar ${task.status}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>

                        {task.error && (
                          <div
                            style={{
                              color: '#ff9c94',
                              fontSize: 12,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <AlertCircle size={13} />
                            <span>{task.error}</span>
                          </div>
                        )}
                      </div>

                      <div className="task-actions">
                        {task.status === 'downloading' && (
                          <button
                            className="btn btn-icon"
                            title="一時停止"
                            onClick={() => window.api.pauseDownload(task.id)}
                          >
                            <Pause size={15} />
                          </button>
                        )}
                        {(task.status === 'paused' ||
                          task.status === 'error' ||
                          task.status === 'cancelled') && (
                          <button
                            className="btn btn-icon"
                            title="再開 / リトライ"
                            onClick={() => window.api.resumeDownload(task.id)}
                          >
                            {task.status === 'error' ? <RotateCcw size={15} /> : <Play size={15} />}
                          </button>
                        )}
                        {(task.status === 'downloading' ||
                          task.status === 'queued' ||
                          task.status === 'paused') && (
                          <button
                            className="btn btn-icon btn-danger"
                            title="キャンセル（一時ファイル削除）"
                            onClick={() => window.api.cancelDownload(task.id)}
                          >
                            <X size={15} />
                          </button>
                        )}
                        {task.status === 'completed' && (
                          <>
                            <CheckCircle2 size={17} color="#2ecc71" />
                            <button
                              className="btn btn-icon"
                              title="フォルダで表示"
                              onClick={() => window.api.showItemInFolder(task.targetPath)}
                            >
                              <FolderOpen size={15} />
                            </button>
                          </>
                        )}
                        {task.status !== 'downloading' && (
                          <button
                            className="btn btn-icon"
                            title="リストから削除"
                            onClick={() => window.api.removeDownload(task.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* カードクリック時のモデル詳細モーダル */}
      {detailModel && detailVersion && (() => {
        const fetchedImages = versionImagesCache[detailVersion.id];
        const sourceImages =
          fetchedImages && fetchedImages.length > 0 ? fetchedImages : detailVersion.images;
        const staticImages = sourceImages.filter((img) => !isVideoUrl(img));
        const galleryImages = staticImages.length > 0 ? staticImages : sourceImages;
        const readMetaStr = (meta: Record<string, unknown>, keys: string[]): string => {
          for (const k of keys) {
            const v = meta[k];
            if (v !== undefined && v !== null && String(v).trim() !== '') {
              return String(v);
            }
          }
          return '';
        };
        const modelDescText = stripHtml(detailModel.description);
        const versionDescText = stripHtml(detailVersion.description);
        const displayDesc =
          detailDescTab === 'version' && versionDescText
            ? versionDescText
            : modelDescText || versionDescText;
        const civitaiPageUrl = `https://civitai.com/models/${detailModel.id}?modelVersionId=${detailVersion.id}`;
        const primaryFile =
          detailVersion.files.find((f) => f.primary) ?? detailVersion.files[0];
        const hashEntry = primaryFile?.hashes
          ? Object.entries(primaryFile.hashes).find(([k]) => k === 'AutoV2' || k === 'AutoV1') ??
            Object.entries(primaryFile.hashes)[0]
          : undefined;
        const formatDateTime = (iso?: string) => {
          if (!iso) return '-';
          const d = new Date(iso);
          if (Number.isNaN(d.getTime())) return '-';
          return `${d.toLocaleDateString('ja-JP')} ${d.toLocaleTimeString('ja-JP', {
            hour: '2-digit',
            minute: '2-digit',
          })}`;
        };
        const publishedDateStr = formatDateTime(
          detailVersion.publishedAt ?? detailVersion.createdAt
        );
        const updatedDateStr = formatDateTime(
          detailVersion.updatedAt ?? detailVersion.publishedAt ?? detailVersion.createdAt
        );

        const copyText = (text: string, label: string) => {
          navigator.clipboard?.writeText(text);
          showToast(`${label}をコピーしました`);
        };

        return (
          <div className="modal-backdrop" onClick={() => setDetailModel(null)}>
            <div className="modal detail-modal" onClick={(e) => e.stopPropagation()}>
              {/* 1. ヘッダー行 */}
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 19, fontWeight: 700 }}>{detailModel.name}</span>
                    <button
                      className="btn btn-icon"
                      onClick={() => window.api.openExternal(civitaiPageUrl)}
                      title="Civitai のページをブラウザで開く"
                    >
                      <ExternalLink size={15} />
                    </button>
                    <button
                      className="btn btn-icon"
                      style={
                        bookmarkedIds.has(detailModel.id)
                          ? {
                              background: 'rgba(245, 158, 11, 0.2)',
                              borderColor: '#f59e0b',
                              color: '#f59e0b',
                            }
                          : undefined
                      }
                      onClick={(e) => handleToggleBookmark(e, detailModel)}
                      title={
                        bookmarkedIds.has(detailModel.id)
                          ? 'ブックマークを解除'
                          : 'ブックマークに追加'
                      }
                    >
                      <Bookmark
                        size={15}
                        fill={bookmarkedIds.has(detailModel.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                    <button className="btn" onClick={handleAddAllVersionsToBatchUrl}>
                      全てURLリストへ
                    </button>
                    <button className="btn btn-primary" onClick={handleEnqueueAllVersionsFromDetail}>
                      全てキューへ
                    </button>
                  </div>

                  <div className="detail-header-meta">
                    {detailModel.tags.length > 0 && (
                      <div>Tag : {detailModel.tags.slice(0, 12).join(', ')}</div>
                    )}
                    {detailModel.creator && (
                      <div>
                        by{' '}
                        <button
                          type="button"
                          className="creator-link"
                          onClick={() => handleFilterByCreator(detailModel.creator!)}
                          title={`${detailModel.creator} のモデル一覧を表示`}
                        >
                          {detailModel.creator}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <button className="btn btn-icon" onClick={() => setDetailModel(null)}>
                  <X size={16} />
                </button>
              </div>

              {/* 2. バージョン切り替えピル */}
              <div className="detail-version-tabs">
                {detailModel.modelVersions.map((v) => {
                  const active = v.id === detailVersion.id;
                  const vEa = isEarlyAccessVersion(v);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`filter-chip ${active ? 'active' : ''}`}
                      onClick={() => setDetailVersionId(v.id)}
                    >
                      {active && <Check size={13} />}
                      {vEa && <Zap size={12} color="#f59e0b" />}
                      {v.name}
                    </button>
                  );
                })}
              </div>

              {/* 早期アクセスバナー */}
              {isEarlyAccessVersion(detailVersion) && (
                <div className="ea-banner">
                  <div className="row" style={{ gap: 8 }}>
                    <Zap size={16} color="#f59e0b" />
                    <span>
                      <strong>早期アクセス（Early Access）</strong>
                      {detailVersion.earlyAccessEndsAt
                        ? ` — 終了予定: ${new Date(detailVersion.earlyAccessEndsAt).toLocaleString('ja-JP')}`
                        : ' — ダウンロードには Civitai での購入（Buzz）が必要な場合があります'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleOpenCivitaiWebWindow(civitaiPageUrl)}
                  >
                    <Zap size={14} />
                    アプリ内で購入・解除する
                  </button>
                </div>
              )}

              {/* 3. ダウンロードURL（ファイル一覧） */}
              <div className="detail-files-box">
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                  ダウンロードURL
                </div>
                {detailVersion.files.map((f) => {
                  const downloaded = isFileDownloaded(f.name);
                  return (
                    <div key={f.id} className="detail-file-row">
                      <div className="detail-file-info">
                        {downloaded && (
                          <span className="card-pill card-pill-downloaded">
                            <Check size={11} />
                            保存済
                          </span>
                        )}
                        <span style={{ fontWeight: 600 }}>{f.name}</span>
                        <span style={{ color: 'var(--muted)' }}>/</span>
                        <span style={{ color: '#f39c12', fontWeight: 600 }}>
                          {formatBytes(f.sizeKB * 1024)}
                        </span>
                        <span style={{ color: 'var(--muted)' }}>/</span>
                        <span style={{ color: '#8ab4ff', fontSize: 12 }}>{f.downloadUrl}</span>
                      </div>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '5px 12px', fontSize: 12.5 }}
                        onClick={() => handleEnqueueFileFromDetail(f.id)}
                      >
                        <Download size={14} />
                        {downloaded ? '再ダウンロード' : 'キューに追加する'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 4. メインエリア（左: 横スクロールギャラリー / 右: スペック表） */}
              <div className="detail-body-grid">
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="detail-gallery-strip">
                    {galleryImages.slice(0, 12).map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`detail-gallery-card ${idx === detailImageIndex ? 'active' : ''}`}
                        onClick={() => {
                          setDetailImageIndex(idx);
                          setLightboxImageIndex(idx);
                        }}
                        title="クリックで拡大・プロンプト情報を表示"
                      >
                        <img
                          src={toCivitaiThumbUrl(img.url, 450)}
                          alt={`sample ${idx + 1}`}
                          loading="lazy"
                          decoding="async"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* 右: スペック表 */}
                <div className="detail-spec-table">
                  <div className="detail-spec-row">
                    <span className="detail-spec-label">Type</span>
                    <span className="detail-spec-value">{detailModel.type}</span>
                  </div>
                  {detailModel.stats && (
                    <div className="detail-spec-row">
                      <span className="detail-spec-label">Stats</span>
                      <span className="detail-spec-value" style={{ display: 'inline-flex', gap: 8 }}>
                        <span className="stat-item">
                          <Download size={12} />
                          {formatCompact(detailModel.stats.downloadCount)}
                        </span>
                        <span className="stat-item">
                          <ThumbsUp size={12} />
                          {formatCompact(detailModel.stats.thumbsUpCount)}
                        </span>
                      </span>
                    </div>
                  )}
                  <div className="detail-spec-row">
                    <span className="detail-spec-label">公開日</span>
                    <span className="detail-spec-value">{publishedDateStr}</span>
                  </div>
                  <div className="detail-spec-row">
                    <span className="detail-spec-label">更新日</span>
                    <span className="detail-spec-value">{updatedDateStr}</span>
                  </div>
                  <div className="detail-spec-row">
                    <span className="detail-spec-label">ベースモデル</span>
                    <span className="detail-spec-value">{detailVersion.baseModel ?? '-'}</span>
                  </div>
                  {hashEntry && (
                    <div className="detail-spec-row">
                      <span className="detail-spec-label">Hashes</span>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '2px 7px', fontSize: 11.5 }}
                        onClick={() => copyText(hashEntry[1], 'Hash')}
                        title="クリックでコピー"
                      >
                        {hashEntry[0]}: {hashEntry[1].slice(0, 10)}
                      </button>
                    </div>
                  )}
                  <div className="detail-spec-row">
                    <span className="detail-spec-label">ライセンス</span>
                    <LicenseIcons model={detailModel} />
                  </div>
                  {versionDescText && (
                    <button
                      type="button"
                      className="btn"
                      style={{ marginTop: 4, width: '100%' }}
                      onClick={() =>
                        setDetailDescTab((prev) => (prev === 'version' ? 'model' : 'version'))
                      }
                    >
                      {detailDescTab === 'version'
                        ? 'モデル全体説明を表示'
                        : 'このバージョンについて'}
                    </button>
                  )}
                </div>
              </div>

              {/* 5. 学習ワード（トリガーワード） */}
              {detailVersion.trainedWords.length > 0 && (
                <div className="field">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label>学習ワード（クリックでコピー）</label>
                    <button
                      className="btn btn-icon"
                      style={{ fontSize: 11.5, padding: '3px 8px' }}
                      onClick={() =>
                        copyText(detailVersion.trainedWords.join(', '), '全学習ワード')
                      }
                    >
                      <Copy size={12} />
                      すべてコピー
                    </button>
                  </div>
                  <div className="trigger-words">
                    {detailVersion.trainedWords.map((w, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="trigger-chip trigger-chip-btn"
                        onClick={() => copyText(w, '学習ワード')}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 6. 説明文 */}
              {displayDesc && (() => {
                const cacheKey = `${detailModel.id}:${detailVersion.id}:${detailDescTab}`;
                const translatedText = translationCache[cacheKey];

                const handleTranslate = async () => {
                  if (translatedText) {
                    setShowTranslatedDesc(true);
                    return;
                  }
                  setTranslatingDesc(true);
                  try {
                    const result = await window.api.translateToJa(displayDesc);
                    setTranslationCache((prev) => ({ ...prev, [cacheKey]: result }));
                    setShowTranslatedDesc(true);
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : '翻訳に失敗しました'
                    );
                  } finally {
                    setTranslatingDesc(false);
                  }
                };

                return (
                  <div className="field">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <label>
                        {detailDescTab === 'version' && versionDescText
                          ? 'このバージョンについて'
                          : '説明'}
                      </label>
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className={`btn ${showTranslatedDesc ? 'btn-primary' : ''}`}
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          disabled={translatingDesc}
                          onClick={handleTranslate}
                        >
                          <Languages size={13} />
                          {translatingDesc ? '翻訳中...' : '翻訳'}
                        </button>
                        <button
                          type="button"
                          className={`btn ${!showTranslatedDesc ? 'btn-primary' : ''}`}
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={() => setShowTranslatedDesc(false)}
                        >
                          原文
                        </button>
                      </div>
                    </div>
                    <div className="detail-description">
                      {showTranslatedDesc && translatedText ? translatedText : displayDesc}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 画像クリック時の拡大＆プロンプト情報モーダル */}
            {lightboxImageIndex !== null && galleryImages[lightboxImageIndex] && (() => {
              const lbImg = galleryImages[lightboxImageIndex];
              const lbMeta = (lbImg.meta ?? {}) as Record<string, unknown>;
              const lbPrompt = readMetaStr(lbMeta, ['prompt', 'Prompt']);
              const lbNegPrompt = readMetaStr(lbMeta, ['negativePrompt', 'Negative prompt']);

              const paramEntries: Array<{ label: string; value: string }> = [];
              const addParam = (keys: string[], label: string) => {
                const v = readMetaStr(lbMeta, keys);
                if (v) {
                  paramEntries.push({ label, value: v });
                }
              };
              addParam(['Model', 'model'], 'Model');
              addParam(['VAE', 'vae'], 'VAE');
              addParam(['sampler', 'Sampler'], 'Sampler');
              addParam(['steps', 'Steps'], 'Steps');
              addParam(['cfgScale', 'CFG scale', 'cfg'], 'CFG Scale');
              addParam(['seed', 'Seed'], 'Seed');
              addParam(['Size', 'size'], 'Size');
              addParam(['clipSkip', 'Clip skip'], 'Clip Skip');
              addParam(['Denoising strength', 'denoisingStrength'], 'Denoising');
              addParam(['Hires upscale', 'hiresUpscale'], 'Hires Upscale');
              addParam(['Hires upscaler', 'hiresUpscaler'], 'Hires Upscaler');
              addParam(['Hires steps', 'hiresSteps'], 'Hires Steps');
              addParam(['Version'], 'Version');
              if (lbImg.width && lbImg.height && !readMetaStr(lbMeta, ['Size', 'size'])) {
                paramEntries.push({ label: 'Size', value: `${lbImg.width} × ${lbImg.height}` });
              }

              const loraResources = extractLoraResources(lbMeta, lbPrompt);
              const hasPromptOrParams = Boolean(
                lbPrompt ||
                  lbNegPrompt ||
                  loraResources.length > 0 ||
                  paramEntries.some((p) => p.label !== 'Size')
              );
              const totalImgs = Math.min(galleryImages.length, 12);
              const imagePageUrl = lbImg.id ? `https://civitai.com/images/${lbImg.id}` : null;

              return (
                <div
                  className="image-lightbox-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxImageIndex(null);
                  }}
                >
                  <div className="image-lightbox-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div className="row" style={{ gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 15 }}>
                          サンプル画像 ({lightboxImageIndex + 1} / {totalImgs})
                        </span>
                        {totalImgs > 1 && (
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-icon"
                              onClick={() =>
                                setLightboxImageIndex((lightboxImageIndex - 1 + totalImgs) % totalImgs)
                              }
                            >
                              <ChevronLeft size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-icon"
                              onClick={() =>
                                setLightboxImageIndex((lightboxImageIndex + 1) % totalImgs)
                              }
                            >
                              <ChevronRight size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        {imagePageUrl && (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => window.api.openExternal(imagePageUrl)}
                          >
                            <ExternalLink size={14} />
                            Civitai で画像ページを開く
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-icon"
                          onClick={() => setLightboxImageIndex(null)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="image-lightbox-body">
                      <div className="image-lightbox-preview">
                        <img
                          src={toCivitaiThumbUrl(lbImg.url, 1200)}
                          alt={`sample ${lightboxImageIndex + 1}`}
                          decoding="async"
                        />
                      </div>

                      <div className="image-lightbox-meta">
                        {!hasPromptOrParams && (
                          <div
                            className="detail-prompt-box"
                            style={{ color: 'var(--muted)', lineHeight: 1.5 }}
                          >
                            この画像のプロンプト・生成パラメータは Civitai API から取得できませんでした（投稿者が非公開にしているか、Civitai API 側で省略されています）。
                            {imagePageUrl && ' 上の「Civitai で画像ページを開く」から確認できます。'}
                          </div>
                        )}

                        {lbPrompt && (
                              <div className="field">
                                <div className="row" style={{ justifyContent: 'space-between' }}>
                                  <label>Prompt</label>
                                  <button
                                    type="button"
                                    className="btn btn-icon"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                    onClick={() => copyText(lbPrompt, 'Prompt')}
                                  >
                                    <Copy size={12} />
                                    コピー
                                  </button>
                                </div>
                                <div
                                  className="detail-prompt-box"
                                  style={{ maxHeight: 200, whiteSpace: 'pre-wrap' }}
                                >
                                  {lbPrompt}
                                </div>
                              </div>
                            )}

                            {lbNegPrompt && (
                              <div className="field">
                                <div className="row" style={{ justifyContent: 'space-between' }}>
                                  <label>Negative Prompt</label>
                                  <button
                                    type="button"
                                    className="btn btn-icon"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                    onClick={() => copyText(lbNegPrompt, 'Negative Prompt')}
                                  >
                                    <Copy size={12} />
                                    コピー
                                  </button>
                                </div>
                                <div
                                  className="detail-prompt-box"
                                  style={{ maxHeight: 140, whiteSpace: 'pre-wrap' }}
                                >
                                  {lbNegPrompt}
                                </div>
                              </div>
                            )}

                            {paramEntries.length > 0 && (
                              <div className="field">
                                <label>生成パラメータ</label>
                                <div className="meta-kv-grid">
                                  {paramEntries.map((p) => (
                                    <div key={p.label} className="meta-kv-card">
                                      <span className="meta-kv-label">{p.label}</span>
                                      <span className="meta-kv-value">{p.value}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {loraResources.length > 0 && (
                              <div className="field">
                                <label>使用 LoRA（クリックで開く / 検索）</label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  {loraResources.map((lora, idx) => (
                                    <button
                                      key={`${lora.name}-${idx}`}
                                      type="button"
                                      className="btn"
                                      style={{
                                        justifyContent: 'space-between',
                                        width: '100%',
                                        padding: '7px 10px',
                                        textAlign: 'left',
                                      }}
                                      onClick={() => handleJumpToLora(lora)}
                                      title={
                                        lora.modelVersionId || lora.hash
                                          ? 'クリックでこの LoRA の詳細画面を開く'
                                          : 'クリックでこの LoRA 名を検索'
                                      }
                                    >
                                      <span
                                        style={{
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                          color: 'var(--link)',
                                        }}
                                      >
                                        {lora.name}
                                      </span>
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 6,
                                          flexShrink: 0,
                                          color: 'var(--muted)',
                                          fontSize: 12,
                                        }}
                                      >
                                        {lora.weight && <span>weight: {lora.weight}</span>}
                                        <ExternalLink size={12} />
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {/* 設定モーダル */}
      {libraryPreview && (
        <div
          className="library-preview-backdrop"
          onClick={() => setLibraryPreview(null)}
        >
          <div className="library-preview-box" onClick={(e) => e.stopPropagation()}>
            <div className="library-preview-header">
              <span>{libraryPreview.title}</span>
              <button
                className="btn btn-icon"
                onClick={() => setLibraryPreview(null)}
                title="閉じる"
              >
                <X size={16} />
              </button>
            </div>
            <img
              className="library-preview-img"
              src={libraryPreview.src}
              alt={libraryPreview.title}
              onClick={() => setLibraryPreview(null)}
            />
          </div>
        </div>
      )}

      {showSettings && draftSettings && (
        <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="section-header" style={{ marginBottom: 0 }}>
              <div className="section-title">設定</div>
              <button className="btn btn-icon" onClick={() => setShowSettings(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="field">
              <label>Civitai API Key（NSFW・ログイン必須モデル用）</label>
              <input
                className="input"
                type="password"
                value={draftSettings.apiKey}
                onChange={(e) => setDraftSettings({ ...draftSettings, apiKey: e.target.value })}
                placeholder="Civitai アカウント設定から発行した API Key を入力"
              />
            </div>

            <div className="field">
              <label>ベース保存先フォルダ</label>
              <div className="row">
                <input
                  className="input"
                  type="text"
                  value={draftSettings.baseDownloadDir}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, baseDownloadDir: e.target.value })
                  }
                />
                <button className="btn" onClick={handlePickDirectory}>
                  選択...
                </button>
              </div>
            </div>

            <div className="field">
              <label>同時ダウンロード数</label>
              <input
                className="input"
                type="number"
                min={1}
                max={6}
                value={draftSettings.maxConcurrentDownloads}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    maxConcurrentDownloads: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                  })
                }
                style={{ width: 100 }}
              />
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draftSettings.savePreviewImage}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, savePreviewImage: e.target.checked })
                }
              />
              <span>プレビュー画像（.preview.jpg / .png）を一緒に保存する</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draftSettings.saveMetadataJson}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, saveMetadataJson: e.target.checked })
                }
              />
              <span>メタデータ（.civitai.info / トリガーワード等）を一緒に保存する</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draftSettings.autoSortByType}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, autoSortByType: e.target.checked })
                }
              />
              <span>モデル種別ごとにサブフォルダへ自動振り分けする</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draftSettings.autoSortByBaseModel}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, autoSortByBaseModel: e.target.checked })
                }
              />
              <span>
                ベースモデル別（Illustrious / NoobAI / SDXL 1.0 等）のサブフォルダへ自動振り分けする
              </span>
            </label>

            {draftSettings.autoSortByBaseModel && (
              <div className="field">
                <label>ベースモデルフォルダの先頭文字（例: _ → _Illustrious / _SDXL_1.0）</label>
                <div className="row" style={{ gap: 10 }}>
                  <input
                    className="input"
                    style={{ width: 80 }}
                    value={draftSettings.baseModelFolderPrefix}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        baseModelFolderPrefix: e.target.value,
                      })
                    }
                    placeholder="_"
                  />
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    保存例: loras/{draftSettings.baseModelFolderPrefix}SDXL_1.0/xxx.safetensors
                  </span>
                </div>
              </div>
            )}

            {draftSettings.autoSortByType && (
              <div className="field">
                <label>モデル種別ごとのサブフォルダ名</label>
                <div className="folder-grid">
                  {Object.entries(draftSettings.typeFolders).map(([typeKey, folderName]) => (
                    <div key={typeKey} className="folder-row">
                      <span>{typeKey}</span>
                      <input
                        className="input"
                        style={{ padding: '5px 8px', fontSize: 12.5 }}
                        value={folderName}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            typeFolders: {
                              ...draftSettings.typeFolders,
                              [typeKey]: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="field">
              <label>コピー先（Forge / reForge など。WebUI のルートフォルダーを指定）</label>
              {draftSettings.copyTargets.map((target, idx) => (
                <div className="row" key={target.id} style={{ gap: 8 }}>
                  <input
                    className="input"
                    style={{ maxWidth: 120 }}
                    value={target.name}
                    placeholder="名前"
                    onChange={(e) => updateDraftCopyTarget(idx, { name: e.target.value })}
                  />
                  <input
                    className="input"
                    value={target.rootDir}
                    placeholder="例: /Users/you/stable-diffusion-webui-forge"
                    onChange={(e) => updateDraftCopyTarget(idx, { rootDir: e.target.value })}
                  />
                  <button
                    className="btn"
                    onClick={async () => {
                      const dir = await window.api.selectDirectory();
                      if (dir) updateDraftCopyTarget(idx, { rootDir: dir });
                    }}
                  >
                    選択...
                  </button>
                  <button
                    className="btn btn-icon btn-danger"
                    title="コピー先を削除"
                    onClick={() => removeDraftCopyTarget(idx)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn" onClick={() => addDraftCopyTarget('Forge')}>
                  <Plus size={14} />
                  Forge を追加
                </button>
                <button className="btn" onClick={() => addDraftCopyTarget('reForge')}>
                  <Plus size={14} />
                  reForge を追加
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                コピー先は models/Stable-diffusion、models/Lora、embeddings などの標準的な WebUI フォルダー構成に配置されます。
              </div>
            </div>

            <div className="field">
              <label>アプリ更新（現在 v{updateInfo.currentVersion}）</label>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="btn"
                  disabled={updateInfo.state === 'checking' || updateInfo.state === 'downloading'}
                  onClick={() => window.api.checkForUpdates()}
                >
                  {updateInfo.state === 'checking' ? '確認中...' : 'アップデートを確認'}
                </button>
                {updateInfo.state === 'available' && (
                  <button
                    className="btn btn-primary"
                    onClick={() => window.api.downloadUpdate()}
                  >
                    v{updateInfo.latestVersion} をダウンロード
                  </button>
                )}
                {updateInfo.state === 'downloaded' && (
                  <button
                    className="btn btn-primary"
                    onClick={() => window.api.installUpdate()}
                  >
                    再起動して更新を適用
                  </button>
                )}
                {updateInfo.message && (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {updateInfo.message}
                  </span>
                )}
              </div>
            </div>

            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
              <button className="btn" onClick={() => setShowSettings(false)}>
                キャンセル
              </button>
              <button className="btn btn-primary" onClick={handleSaveSettings}>
                設定を保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters ドロワー */}
      {showFilterDrawer && (
        <div className="filter-drawer-backdrop" onClick={() => setShowFilterDrawer(false)}>
          <div className="filter-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="filter-drawer-header">
              <div className="section-title">
                <SlidersHorizontal size={16} />
                Filters
              </div>
              <button className="btn btn-icon" onClick={() => setShowFilterDrawer(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="filter-drawer-body">
              <div>
                <div className="filter-group-title">Time period</div>
                <div className="chip-grid">
                  {TIME_PERIOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`filter-chip ${draftFilters.period === opt.value ? 'active' : ''}`}
                      onClick={() => setDraftFilters((p) => ({ ...p, period: opt.value }))}
                    >
                      {draftFilters.period === opt.value && <Check size={13} />}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="filter-group-title">Model status</div>
                <div className="chip-grid">
                  <button
                    type="button"
                    className={`filter-chip ${draftFilters.earlyAccess ? 'active' : ''}`}
                    onClick={() =>
                      setDraftFilters((p) => ({ ...p, earlyAccess: !p.earlyAccess }))
                    }
                  >
                    {draftFilters.earlyAccess && <Check size={13} />}
                    <Zap size={12} color="#f59e0b" />
                    Early Access
                  </button>
                </div>
              </div>

              <div>
                <div className="filter-group-title">Model types（複数選択可）</div>
                <div className="chip-grid">
                  {MODEL_TYPE_OPTIONS.map((opt) => {
                    const active = draftFilters.types.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`filter-chip ${active ? 'active' : ''}`}
                        onClick={() => toggleDraftArrayItem('types', opt.value)}
                      >
                        {active && <Check size={13} />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="filter-group-title">Base model（複数選択可）</div>
                <div className="chip-grid" style={{ marginBottom: 8 }}>
                  {Array.from(new Set([...BASE_MODEL_PRESETS, ...draftFilters.baseModels])).map(
                    (bm) => {
                      const active = draftFilters.baseModels.includes(bm);
                      return (
                        <button
                          key={bm}
                          type="button"
                          className={`filter-chip ${active ? 'active' : ''}`}
                          onClick={() => toggleDraftArrayItem('baseModels', bm)}
                        >
                          {active && <Check size={13} />}
                          {bm}
                        </button>
                      );
                    }
                  )}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <input
                    className="input"
                    style={{ padding: '6px 10px', fontSize: 12.5 }}
                    placeholder="その他の Base model 名を追加 (例: Illustrious)"
                    value={customBaseModelInput}
                    onChange={(e) => setCustomBaseModelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomBaseModel();
                      }
                    }}
                  />
                  <button type="button" className="btn" onClick={handleAddCustomBaseModel}>
                    追加
                  </button>
                </div>
              </div>

              <div>
                <div className="filter-group-title">Tags</div>
                <input
                  className="input"
                  style={{ padding: '7px 10px', fontSize: 13 }}
                  placeholder="タグ名で絞り込み (例: anime, style, character)"
                  value={draftFilters.tag}
                  onChange={(e) => setDraftFilters((p) => ({ ...p, tag: e.target.value }))}
                />
              </div>

              <div>
                <div className="filter-group-title">Creator (Username)</div>
                <input
                  className="input"
                  style={{ padding: '7px 10px', fontSize: 13 }}
                  placeholder="クリエイター名で絞り込み"
                  value={draftFilters.username}
                  onChange={(e) => setDraftFilters((p) => ({ ...p, username: e.target.value }))}
                />
              </div>

              <div>
                <div className="filter-group-title">ライセンス</div>
                <div className="chip-grid">
                  {COMMERCIAL_USE_OPTIONS.map((opt) => {
                    const active = draftFilters.allowCommercialUse.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`filter-chip ${active ? 'active' : ''}`}
                        onClick={() => toggleDraftArrayItem('allowCommercialUse', opt.value)}
                      >
                        {active && <Check size={13} />}
                        {opt.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={`filter-chip ${draftFilters.allowDerivatives ? 'active' : ''}`}
                    onClick={() =>
                      setDraftFilters((p) => ({ ...p, allowDerivatives: !p.allowDerivatives }))
                    }
                  >
                    {draftFilters.allowDerivatives && <Check size={13} />}
                    マージ・派生を許可
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${draftFilters.allowNoCredit ? 'active' : ''}`}
                    onClick={() =>
                      setDraftFilters((p) => ({ ...p, allowNoCredit: !p.allowNoCredit }))
                    }
                  >
                    {draftFilters.allowNoCredit && <Check size={13} />}
                    クレジット表記不要
                  </button>
                </div>
              </div>

              <div>
                <div className="filter-group-title">コンテンツ</div>
                <label className="checkbox-row" style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={draftFilters.nsfw}
                    onChange={(e) => setDraftFilters((p) => ({ ...p, nsfw: e.target.checked }))}
                  />
                  <span>NSFW モデルを表示する</span>
                </label>
              </div>
            </div>

            <div className="filter-drawer-footer">
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 1 }}
                  onClick={() => setDraftFilters(DEFAULT_BROWSE_FILTERS)}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setFilters(draftFilters);
                    setShowFilterDrawer(false);
                  }}
                >
                  Apply filters
                </button>
              </div>
              <button
                type="button"
                className="btn"
                style={{ width: '100%' }}
                onClick={() => {
                  setDraftFilters(DEFAULT_BROWSE_FILTERS);
                  setFilters(DEFAULT_BROWSE_FILTERS);
                  setShowFilterDrawer(false);
                }}
              >
                Clear all filters
              </button>
            </div>
          </div>
        </div>
      )}

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          title="一番上へ戻る"
          onClick={() => mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowUp size={20} />
        </button>
      )}

      {toastMsg && (
        <div className="toast">
          <CheckCircle2 size={16} color="#2ecc71" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
