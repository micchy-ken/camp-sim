import type {
  ExportBundle,
  GearInput,
  GearItem,
  HomeItem,
  HomeItemInput,
  HomeShelf,
  HomeShelfInput,
  LoadoutPresetDetail,
  LoadoutPresetSummary,
  Placement,
  Vehicle,
  VehicleInput,
} from '../types';

const DEFAULT_API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const API_KEY_STORAGE = 'camp_sim_api_key';
const API_BASE_STORAGE = 'camp_sim_api_base';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  try {
    const custom = localStorage.getItem(API_BASE_STORAGE);
    if (custom && custom.trim()) {
      return custom.trim().replace(/\/+$/, '');
    }
  } catch {
    // ignore
  }
  return DEFAULT_API_BASE;
}

export function setCustomApiBaseUrl(url: string): void {
  try {
    const cleaned = url.trim().replace(/\/+$/, '');
    if (cleaned && cleaned !== DEFAULT_API_BASE) {
      localStorage.setItem(API_BASE_STORAGE, cleaned);
    } else {
      localStorage.removeItem(API_BASE_STORAGE);
    }
  } catch {
    // ignore
  }
}

export function getDefaultApiBaseUrl(): string {
  return DEFAULT_API_BASE;
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(API_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const apiKey = getStoredApiKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (apiKey) {
    headers['X-API-Key'] = apiKey;
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.error) detail = body.error;
    } catch {
      // ignore json parse error
    }
    throw new ApiError(detail, res.status);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    request<{ status: string; db: string; authRequired?: boolean }>('/health'),

  // Vehicles
  listVehicles: () => request<Vehicle[]>('/vehicles'),
  createVehicle: (data: VehicleInput) =>
    request<Vehicle>('/vehicles', { method: 'POST', body: JSON.stringify(data) }),
  updateVehicle: (id: string, data: VehicleInput) =>
    request<Vehicle>(`/vehicles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteVehicle: (id: string) =>
    request<void>(`/vehicles/${id}`, { method: 'DELETE' }),

  // Gear Catalog
  listGear: () => request<GearItem[]>('/gear'),
  createGear: (data: GearInput) =>
    request<GearItem>('/gear', { method: 'POST', body: JSON.stringify(data) }),
  updateGear: (id: string, data: GearInput) =>
    request<GearItem>(`/gear/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteGear: (id: string) =>
    request<void>(`/gear/${id}`, { method: 'DELETE' }),

  // Presets
  listPresets: () => request<LoadoutPresetSummary[]>('/presets'),
  getPreset: (id: string) => request<LoadoutPresetDetail>(`/presets/${id}`),
  createPreset: (
    data: Omit<LoadoutPresetSummary, 'id' | 'loading_count' | 'setup_count' | 'updated_at'> & {
      placements?: Placement[];
    }
  ) =>
    request<LoadoutPresetDetail>('/presets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  savePreset: (
    id: string,
    data: Omit<LoadoutPresetSummary, 'id' | 'loading_count' | 'setup_count' | 'updated_at'> & {
      placements: Placement[];
    }
  ) =>
    request<LoadoutPresetDetail>(`/presets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deletePreset: (id: string) =>
    request<void>(`/presets/${id}`, { method: 'DELETE' }),

  // Home Storage (Shelves & Items)
  getHomeStorage: () =>
    request<{ shelves: HomeShelf[]; items: HomeItem[] }>('/home'),
  createHomeShelf: (data: HomeShelfInput) =>
    request<HomeShelf>('/home/shelves', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateHomeShelf: (id: string, data: HomeShelfInput) =>
    request<HomeShelf>(`/home/shelves/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteHomeShelf: (id: string) =>
    request<void>(`/home/shelves/${id}`, { method: 'DELETE' }),
  createHomeItem: (data: HomeItemInput) =>
    request<HomeItem>('/home/items', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateHomeItem: (id: string, data: HomeItemInput) =>
    request<HomeItem>(`/home/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteHomeItem: (id: string) =>
    request<void>(`/home/items/${id}`, { method: 'DELETE' }),

  // Export / Import
  exportAll: (presetId?: string) =>
    request<ExportBundle>(presetId ? `/export?presetId=${presetId}` : '/export'),
  importBundle: (bundle: ExportBundle, mode: 'merge' | 'replace' = 'merge') =>
    request<{
      ok: boolean;
      importedGear: number;
      importedPresets: number;
      importedPlacements: number;
    }>('/import', {
      method: 'POST',
      body: JSON.stringify({ ...bundle, mode }),
    }),
};
