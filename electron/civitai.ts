import {
  CivitaiImageInfo,
  CivitaiModelInfo,
  CivitaiVersionInfo,
  ModelSearchParams,
  ModelSearchResult,
} from './types';

const CIVITAI_API_BASE = 'https://civitai.com/api/v1';

export interface ParsedCivitaiInput {
  modelId?: number;
  versionId?: number;
}

/**
 * Civitai URL / Model ID / Version ID をパースする
 * 対応例:
 * - https://civitai.com/models/12345
 * - https://civitai.com/models/12345/model-name?modelVersionId=67890
 * - https://civitai.com/api/download/models/67890
 * - 12345 (Model ID)
 * - v:67890 (Model Version ID)
 */
export function parseCivitaiInput(rawInput: string): ParsedCivitaiInput {
  const input = rawInput.trim();
  if (!input) {
    throw new Error('URL またはモデルIDを入力してください');
  }

  // 純粋な数値 -> Model ID
  if (/^\d+$/.test(input)) {
    return { modelId: Number(input) };
  }

  // v:12345 -> Version ID
  const versionPrefixMatch = input.match(/^v:(\d+)$/i);
  if (versionPrefixMatch) {
    return { versionId: Number(versionPrefixMatch[1]) };
  }

  // URL パース
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error(`無効なURLまたはIDです: ${input}`);
  }

  // /api/download/models/{versionId}
  const downloadApiMatch = url.pathname.match(/\/api\/download\/models\/(\d+)/);
  if (downloadApiMatch) {
    return { versionId: Number(downloadApiMatch[1]) };
  }

  // /models/{modelId}/...
  const modelMatch = url.pathname.match(/\/models\/(\d+)/);
  if (modelMatch) {
    const modelId = Number(modelMatch[1]);
    const versionParam = url.searchParams.get('modelVersionId');
    return {
      modelId,
      versionId: versionParam && /^\d+$/.test(versionParam) ? Number(versionParam) : undefined,
    };
  }

  throw new Error(`Civitai のモデルURLとして認識できませんでした: ${input}`);
}

async function fetchJson<T>(url: string, apiKey?: string): Promise<T> {
  const headers: Record<string, string> = {
    'User-Agent': 'CivitaiDownloaderDesktop/0.1.0',
    Accept: 'application/json',
  };
  if (apiKey?.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `認証エラー (${res.status}): このモデルへのアクセスには有効な Civitai API Key が必要です。`
      );
    }
    if (res.status === 404) {
      throw new Error(`モデルが見つかりませんでした (404): ${url}`);
    }
    throw new Error(`Civitai API エラー (${res.status} ${res.statusText})`);
  }
  return (await res.json()) as T;
}

interface RawVersion {
  id: number;
  modelId: number;
  name: string;
  baseModel?: string;
  trainedWords?: string[];
  downloadUrl?: string;
  description?: string | null;
  createdAt?: string;
  publishedAt?: string;
  updatedAt?: string;
  availability?: string;
  earlyAccessEndsAt?: string | null;
  files?: Array<{
    id: number;
    name: string;
    sizeKB: number;
    type: string;
    primary?: boolean;
    downloadUrl: string;
    hashes?: Record<string, string>;
  }>;
  images?: Array<{
    url: string;
    type?: string;
    nsfwLevel?: number;
    width?: number;
    height?: number;
    meta?: Record<string, unknown> | null;
  }>;
}

interface RawModel {
  id: number;
  name: string;
  type: string;
  nsfw?: boolean;
  description?: string | null;
  tags?: string[];
  creator?: { username?: string };
  stats?: {
    downloadCount?: number;
    thumbsUpCount?: number;
    commentCount?: number;
  };
  allowNoCredit?: boolean;
  allowCommercialUse?: string[] | string;
  allowDerivatives?: boolean;
  allowDifferentLicense?: boolean;
  modelVersions?: RawVersion[];
}

function mapVersion(raw: RawVersion, fallbackModelId: number): CivitaiVersionInfo {
  return {
    id: raw.id,
    modelId: raw.modelId ?? fallbackModelId,
    name: raw.name,
    baseModel: raw.baseModel,
    trainedWords: raw.trainedWords ?? [],
    downloadUrl: raw.downloadUrl ?? `https://civitai.com/api/download/models/${raw.id}`,
    description: raw.description ?? null,
    createdAt: raw.createdAt,
    publishedAt: raw.publishedAt,
    updatedAt: raw.updatedAt,
    availability: raw.availability,
    earlyAccessEndsAt: raw.earlyAccessEndsAt ?? null,
    files: (raw.files ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      sizeKB: f.sizeKB,
      type: f.type,
      primary: f.primary,
      downloadUrl: f.downloadUrl,
      hashes: f.hashes,
    })),
    images: (raw.images ?? []).map((img) => ({
      url: img.url,
      type: img.type,
      nsfwLevel: img.nsfwLevel,
      width: img.width,
      height: img.height,
      meta: img.meta ?? null,
    })),
  };
}

function mapModel(rawModel: RawModel, selectedVersionId?: number): CivitaiModelInfo {
  const versions = (rawModel.modelVersions ?? []).map((v) => mapVersion(v, rawModel.id));
  const resolvedVersionId =
    selectedVersionId ?? (versions.length > 0 ? versions[0].id : undefined);

  return {
    id: rawModel.id,
    name: rawModel.name,
    type: rawModel.type || 'Other',
    nsfw: Boolean(rawModel.nsfw),
    description: rawModel.description ?? null,
    tags: rawModel.tags ?? [],
    creator: rawModel.creator?.username,
    stats: rawModel.stats
      ? {
          downloadCount: rawModel.stats.downloadCount ?? 0,
          thumbsUpCount: rawModel.stats.thumbsUpCount ?? 0,
          commentCount: rawModel.stats.commentCount ?? 0,
        }
      : undefined,
    allowNoCredit: rawModel.allowNoCredit,
    allowCommercialUse: Array.isArray(rawModel.allowCommercialUse)
      ? rawModel.allowCommercialUse
      : typeof rawModel.allowCommercialUse === 'string'
        ? [rawModel.allowCommercialUse]
        : [],
    allowDerivatives: rawModel.allowDerivatives,
    allowDifferentLicense: rawModel.allowDifferentLicense,
    modelVersions: versions,
    selectedVersionId: resolvedVersionId,
  };
}

export async function fetchModelByInput(
  rawInput: string,
  apiKey?: string
): Promise<CivitaiModelInfo> {
  const parsed = parseCivitaiInput(rawInput);

  let modelId = parsed.modelId;
  let selectedVersionId = parsed.versionId;

  if (!modelId && selectedVersionId) {
    const versionData = await fetchJson<RawVersion>(
      `${CIVITAI_API_BASE}/model-versions/${selectedVersionId}`,
      apiKey
    );
    modelId = versionData.modelId;
  }

  if (!modelId) {
    throw new Error('モデルIDを特定できませんでした');
  }

  const rawModel = await fetchJson<RawModel>(`${CIVITAI_API_BASE}/models/${modelId}`, apiKey);
  return mapModel(rawModel, selectedVersionId);
}

interface RawSearchResponse {
  items: RawModel[];
  metadata?: {
    totalItems?: number;
    nextCursor?: string;
    nextPage?: string;
  };
}

export async function searchModels(
  params: ModelSearchParams,
  apiKey?: string
): Promise<ModelSearchResult> {
  const url = new URL(`${CIVITAI_API_BASE}/models`);
  url.searchParams.set('limit', String(params.limit ?? 24));

  if (params.query?.trim()) {
    url.searchParams.set('query', params.query.trim());
  }
  if (params.tag?.trim()) {
    url.searchParams.set('tag', params.tag.trim());
  }
  if (params.username?.trim()) {
    url.searchParams.set('username', params.username.trim());
  }
  if (params.types && params.types.length > 0) {
    for (const t of params.types) {
      url.searchParams.append('types', t);
    }
  }
  if (params.baseModels && params.baseModels.length > 0) {
    for (const bm of params.baseModels) {
      url.searchParams.append('baseModels', bm);
    }
  }
  if (params.sort) {
    url.searchParams.set('sort', params.sort);
  }
  // AllTime は送らない（一部条件で cursor が欠けることがあるため）
  if (params.period && params.period !== 'AllTime') {
    url.searchParams.set('period', params.period);
  }
  if (typeof params.nsfw === 'boolean') {
    url.searchParams.set('nsfw', String(params.nsfw));
  }
  if (params.earlyAccess) {
    url.searchParams.set('earlyAccess', 'true');
  }
  if (params.allowNoCredit) {
    url.searchParams.set('allowNoCredit', 'true');
  }
  if (params.allowDerivatives) {
    url.searchParams.set('allowDerivatives', 'true');
  }
  if (params.allowCommercialUse && params.allowCommercialUse.length > 0) {
    for (const c of params.allowCommercialUse) {
      url.searchParams.append('allowCommercialUse', c);
    }
  }
  // cursor が本命。page だけ送ると同じ結果が返ることがあるため、cursor があるときだけ併用する
  if (params.cursor) {
    url.searchParams.set('cursor', params.cursor);
    if (params.page && params.page > 1) {
      url.searchParams.set('page', String(params.page));
    }
  }

  let data: RawSearchResponse;
  try {
    data = await fetchJson<RawSearchResponse>(url.toString(), apiKey);
  } catch (err) {
    // REST API v1 で一部の sort 値 (Hot / Oldest 等) が 400 になる場合のフォールバック
    if (err instanceof Error && err.message.includes('(400') && params.sort) {
      url.searchParams.set('sort', params.sort === 'Oldest' ? 'Newest' : 'Highest Rated');
      data = await fetchJson<RawSearchResponse>(url.toString(), apiKey);
    } else {
      throw err;
    }
  }
  return {
    items: (data.items ?? []).map((item) => mapModel(item)),
    nextCursor: data.metadata?.nextCursor,
    totalItems:
      typeof data.metadata?.totalItems === 'number' ? data.metadata.totalItems : undefined,
  };
}

export async function fetchVersionImages(
  versionId: number,
  apiKey?: string
): Promise<CivitaiImageInfo[]> {
  const versionData = await fetchJson<RawVersion>(
    `${CIVITAI_API_BASE}/model-versions/${versionId}`,
    apiKey
  );
  return (versionData.images ?? []).map((img) => ({
    url: img.url,
    type: img.type,
    nsfwLevel: img.nsfwLevel,
    width: img.width,
    height: img.height,
    meta: img.meta ?? null,
  }));
}

export async function fetchModelByHash(
  hash: string,
  apiKey?: string
): Promise<CivitaiModelInfo> {
  const versionData = await fetchJson<RawVersion>(
    `${CIVITAI_API_BASE}/model-versions/by-hash/${encodeURIComponent(hash)}`,
    apiKey
  );
  const rawModel = await fetchJson<RawModel>(
    `${CIVITAI_API_BASE}/models/${versionData.modelId}`,
    apiKey
  );
  return mapModel(rawModel, versionData.id);
}
