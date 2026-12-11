import type {
  Activity,
  AuthResponse,
  Business,
  BusinessDetail,
  BusinessImage,
  BusinessInput,
  BusinessQuery,
  GeoClustersQuery,
  GeoClustersResponse,
  GeoPointsQuery,
  GeoPointsResponse,
  HomeData,
  MetaData,
  NearbyQuery,
  NearbyResponse,
  PagedBusinesses,
  PagedPeople,
  PersonDetail,
  PublicUser,
  Review,
  SearchResults,
  User,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const TOKEN_KEY = 'mizaj_token';

/** Resolve catalog photos and owner uploads to a usable browser URL. */
export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^\/uploads\/[a-z0-9][a-z0-9-]*\.(?:jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return `${API_BASE}${trimmed}`;
  }
  return null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

let token: string | null = readStoredToken();

export function getToken(): string | null {
  return token;
}

export function setToken(value: string | null): void {
  token = value;
  try {
    if (value) window.sessionStorage.setItem(TOKEN_KEY, value);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // sessionStorage may be unavailable in some webviews.
  }
}

export function clearToken(): void {
  setToken(null);
}

function notifyUnauthorized(): void {
  window.dispatchEvent(new CustomEvent('mizaj:unauthorized'));
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20_000);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw new ApiError(0, 'timeout', 'انتهت مهلة الاتصال. تحقق من الشبكة وحاول مجددًا.');
    }
    throw new ApiError(0, 'network', 'تعذّر الاتصال بالخادم. تحقق من الشبكة وحاول مجددًا.');
  } finally {
    window.clearTimeout(timeout);
  }

  let payload: Envelope<T> | null = null;
  try {
    payload = (await response.json()) as Envelope<T>;
  } catch {
    payload = null;
  }

  if (response.status === 401 && auth && token && path !== '/api/auth/telegram') {
    clearToken();
    notifyUnauthorized();
  }

  if (!response.ok || !payload || payload.ok === false) {
    throw new ApiError(
      response.status,
      payload?.error?.code ?? 'request_failed',
      payload?.error?.message ?? 'تعذّر تنفيذ الطلب. حاول لاحقًا.',
      payload?.error?.details,
    );
  }

  return payload.data as T;
}

export const api = {
  authTelegram(initData: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/telegram', {
      method: 'POST',
      body: { initData },
      auth: false,
    });
  },

  getMe(): Promise<{ user: User }> {
    return request<{ user: User }>('/api/me');
  },

  getHome(): Promise<HomeData> {
    return request<HomeData>('/api/home');
  },

  getBusinesses(params: BusinessQuery = {}): Promise<PagedBusinesses> {
    return request<PagedBusinesses>(
      `/api/businesses${buildQuery({
        kind: params.kind,
        q: params.q,
        category: params.category,
        city: params.city,
        sort: params.sort,
        page: params.page,
        limit: params.limit,
      })}`,
    );
  },

  getBusiness(idOrSlug: string): Promise<BusinessDetail> {
    return request<BusinessDetail>(`/api/businesses/${encodeURIComponent(idOrSlug)}`);
  },

  getPeople(params: { q?: string; page?: number; limit?: number } = {}): Promise<PagedPeople> {
    return request<PagedPeople>(
      `/api/people${buildQuery({
        q: params.q,
        page: params.page,
        limit: params.limit,
      })}`,
    );
  },

  getPerson(id: string): Promise<PersonDetail> {
    return request<PersonDetail>(`/api/people/${encodeURIComponent(id)}`);
  },

  toggleFollow(userId: string): Promise<{ following: boolean; followersCount: number }> {
    return request<{ following: boolean; followersCount: number }>(
      `/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' },
    );
  },

  getFollowers(
    userId: string,
    page = 1,
    limit = 30,
  ): Promise<PagedPeople & { page: number; limit: number }> {
    return request<PagedPeople & { page: number; limit: number }>(
      `/api/users/${encodeURIComponent(userId)}/followers${buildQuery({ page, limit })}`,
    );
  },

  getFollowing(
    userId: string,
    page = 1,
    limit = 30,
  ): Promise<PagedPeople & { page: number; limit: number }> {
    return request<PagedPeople & { page: number; limit: number }>(
      `/api/users/${encodeURIComponent(userId)}/following${buildQuery({ page, limit })}`,
    );
  },

  getFollowingFeed(
    page = 1,
    limit = 20,
  ): Promise<{ items: Activity[]; total: number; page: number; limit: number }> {
    return request<{ items: Activity[]; total: number; page: number; limit: number }>(
      `/api/feed/following${buildQuery({ page, limit })}`,
    );
  },

  getSearch(q: string): Promise<SearchResults> {
    return request<SearchResults>(`/api/search${buildQuery({ q })}`);
  },

  getMeta(): Promise<MetaData> {
    return request<MetaData>('/api/meta');
  },

  /** Viewport query for individual businesses (`zoom >= 14`). */
  geoPoints(params: GeoPointsQuery): Promise<GeoPointsResponse> {
    return request<GeoPointsResponse>(
      `/api/geo/points${buildQuery({
        bbox: params.bbox,
        lat: params.lat,
        lng: params.lng,
        kind: params.kind,
        category: params.category,
        q: params.q,
        limit: params.limit,
      })}`,
    );
  },

  /** Server-side grid clustering for wide viewports (`zoom < 14`). */
  geoClusters(params: GeoClustersQuery): Promise<GeoClustersResponse> {
    return request<GeoClustersResponse>(
      `/api/geo/clusters${buildQuery({
        bbox: params.bbox,
        zoom: params.zoom,
        kind: params.kind,
        category: params.category,
        q: params.q,
      })}`,
    );
  },

  nearby(params: NearbyQuery): Promise<NearbyResponse> {
    return request<NearbyResponse>(
      `/api/businesses/nearby${buildQuery({
        lat: params.lat,
        lng: params.lng,
        radius: params.radius,
        limit: params.limit,
        kind: params.kind,
        category: params.category,
      })}`,
    );
  },

  getFavorites(): Promise<{ items: Business[] }> {
    return request<{ items: Business[] }>('/api/favorites');
  },

  getMyBusinesses(): Promise<{ items: Business[] }> {
    return request<{ items: Business[] }>('/api/businesses/mine');
  },

  createBusiness(input: BusinessInput): Promise<{ business: Business }> {
    return request<{ business: Business }>('/api/businesses', {
      method: 'POST',
      body: input,
    });
  },

  updateBusiness(id: string, input: Partial<BusinessInput>): Promise<{ business: Business }> {
    return request<{ business: Business }>(`/api/businesses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  hideBusiness(id: string): Promise<{ hidden: boolean }> {
    return request<{ hidden: boolean }>(`/api/businesses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  toggleFavorite(id: string): Promise<{ favorite: boolean }> {
    return request<{ favorite: boolean }>(
      `/api/businesses/${encodeURIComponent(id)}/favorite`,
      { method: 'POST' },
    );
  },

  uploadBusinessImage(
    businessId: string,
    input: { dataUrl: string; caption?: string | null },
  ): Promise<{ image: BusinessImage }> {
    return request<{ image: BusinessImage }>(
      `/api/businesses/${encodeURIComponent(businessId)}/images`,
      { method: 'POST', body: input },
    );
  },

  deleteBusinessImage(
    imageId: string,
  ): Promise<{ deleted: boolean; coverImageId: string | null }> {
    return request<{ deleted: boolean; coverImageId: string | null }>(
      `/api/images/${encodeURIComponent(imageId)}`,
      { method: 'DELETE' },
    );
  },

  setBusinessCover(
    businessId: string,
    imageId: string,
  ): Promise<{ image: BusinessImage }> {
    return request<{ image: BusinessImage }>(
      `/api/businesses/${encodeURIComponent(businessId)}/images/${encodeURIComponent(imageId)}/cover`,
      { method: 'POST' },
    );
  },

  upsertReview(
    businessId: string,
    input: { rating: number; body?: string | null },
  ): Promise<{ review: Review }> {
    return request<{ review: Review }>(
      `/api/businesses/${encodeURIComponent(businessId)}/reviews`,
      { method: 'POST', body: input },
    );
  },

  deleteReview(id: string): Promise<{ hidden: boolean }> {
    return request<{ hidden: boolean }>(`/api/reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  health(): Promise<{ service: string; db: string; time: string }> {
    return request('/health', { auth: false });
  },
};

export type { PublicUser };
