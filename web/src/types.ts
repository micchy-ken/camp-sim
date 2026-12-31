export type ShapePreset =
  | 'shanty_r'
  | 'container'
  | 'pouch'
  | 'lantern'
  | 'table'
  | 'chair'
  | 'box'
  | 'cylinder';

export type SimMode = 'loading' | 'setup';
export type ViewMode = 'storage' | 'loading' | 'setup' | 'gearList';
export type StorageTier = 'large' | 'medium' | 'item';
export type SiteType = 'grass' | 'gravel' | 'wood_chip' | 'dirt' | 'wood_deck';
export type LocationType = 'meadow' | 'forest' | 'riverside';
export type LoadingZone = 'trunk' | 'rear_seat' | 'outside';

export interface SiteCarConfig {
  enabled: boolean;
  vehicle_id: string | null;
  pos_x: number;
  pos_z: number;
  rot_y: number;
  color?: string;
  hatch_open?: boolean;
}

export interface Vehicle {
  id: string;
  name: string;
  cargo_w_cm: number;
  cargo_d_cm: number;
  cargo_h_cm: number;
  notes: string;
}

export type VehicleInput = Omit<Vehicle, 'id'>;

export const STORAGE_TIER_LABELS: Record<StorageTier, string> = {
  large: '大収納',
  medium: '中収納',
  item: '通常ギア',
};
export type WeatherType = 'sunny' | 'cloudy' | 'rain' | 'snow';
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export type NestingViewMode = 'tree' | 'modal';
export type GizmoMode = 'none' | 'translate' | 'rotate';

export interface GearItem {
  id: string;
  name: string;
  category: string;
  shape_preset: ShapePreset;
  model_path: string | null;
  color: string;
  packed_w_cm: number;
  packed_d_cm: number;
  packed_h_cm: number;
  deployed_w_cm: number;
  deployed_d_cm: number;
  deployed_h_cm: number;
  storage_tier: StorageTier;
  can_contain_loading: boolean;
  can_contain_setup: boolean;
  is_light_source: boolean;
  light_color: string;
  light_intensity: number;
  owned_qty: number;
  home_location: string;
  notes: string;
}

export const HOME_LOCATION_SUGGESTIONS = [
  '玄関クローク',
  '物置・上段',
  '物置・下段',
  '物置・棚',
  'ガレージ棚',
  '室内棚',
  '押し入れ',
  'ベランダ収納',
  '未設定',
];

export type GearInput = Omit<GearItem, 'id'>;

export type ShantyPatternId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface ShantyConfig {
  shantyPattern?: ShantyPatternId;
  sideMesh?: boolean;
  preferProcedural?: boolean;
}

export interface ShantyPatternMeta {
  id: ShantyPatternId;
  shortName: string;
  name: string;
  description: string;
  defaultSideMesh: boolean;
  poles: number;
}

export const SHANTY_PATTERNS: ShantyPatternMeta[] = [
  {
    id: 1,
    shortName: '1. フルクローズ',
    name: 'フルクローズ',
    description: '前面・サイドすべてクローズ',
    defaultSideMesh: false,
    poles: 0,
  },
  {
    id: 2,
    shortName: '2. サイドメッシュ',
    name: 'クローズ＋サイドメッシュ',
    description: '前面閉じ＋側面メッシュ通風',
    defaultSideMesh: true,
    poles: 0,
  },
  {
    id: 3,
    shortName: '3. オープン',
    name: 'フロントオープン',
    description: '前面巻上げ開放＋側面メッシュ',
    defaultSideMesh: true,
    poles: 0,
  },
  {
    id: 4,
    shortName: '4. 1段跳ね上げ',
    name: '1段跳ね上げ（2本ポール）',
    description: '基本のタープキャノピー張り',
    defaultSideMesh: true,
    poles: 2,
  },
  {
    id: 5,
    shortName: '5. ウイング折返',
    name: '2段跳ね上げ・ウイング折返し',
    description: '2段目フラップを片側斜めウイング展開',
    defaultSideMesh: true,
    poles: 2,
  },
  {
    id: 6,
    shortName: '6. 2段フラット',
    name: '2段フルフラット（4本ポール）',
    description: '最大面積のワイド水平タープ張り',
    defaultSideMesh: true,
    poles: 4,
  },
  {
    id: 7,
    shortName: '7. 先端ゆる下げ',
    name: '2段跳ね上げ・先端ゆる下げ',
    description: '4本ポールで雨・日差しを流すスタイル',
    defaultSideMesh: true,
    poles: 4,
  },
  {
    id: 8,
    shortName: '8. 日除け下げ',
    name: '2段跳ね上げ・日除け下げ',
    description: '2段目を張り綱で斜め下げ（西日対策）',
    defaultSideMesh: true,
    poles: 2,
  },
  {
    id: 9,
    shortName: '9. 深め目隠し',
    name: '2段跳ね上げ・深め目隠し',
    description: '2段目を深く下げたプライバシー＆防風張り',
    defaultSideMesh: true,
    poles: 2,
  },
];

export interface Placement {
  id: string;
  preset_id?: string;
  gear_id: string;
  mode: SimMode;
  parent_placement_id: string | null;
  label: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  rot_y: number;
  color_override: string | null;
  is_lit: boolean;
  config?: Record<string, unknown>;
}

export interface LoadoutPresetSummary {
  id: string;
  name: string;
  description: string;
  vehicle_id?: string | null;
  vehicle_name?: string | null;
  cargo_w_cm: number;
  cargo_d_cm: number;
  cargo_h_cm: number;
  site_type: SiteType;
  location_type?: LocationType;
  weather: WeatherType;
  snow_depth_cm?: number;
  time_of_day: TimeOfDay;
  site_car?: Partial<SiteCarConfig>;
  loading_count?: number;
  setup_count?: number;
  updated_at?: string;
}

export interface LoadoutPresetDetail extends LoadoutPresetSummary {
  placements: Placement[];
}

export type ShelfStyle = 'wood_steel' | 'metal' | 'wood';
export type DisplayState = 'packed' | 'deployed';

export interface HomeShelf {
  id: string;
  name: string;
  pos_x: number;
  pos_z: number;
  rot_y: number;
  width_cm: number;
  depth_cm: number;
  height_cm: number;
  tiers: number;
  style: ShelfStyle;
}

export type HomeShelfInput = Omit<HomeShelf, 'id'>;

export interface GearSpotMemory {
  home?: {
    shelf_id: string | null;
    tier_index: number;
    parent_home_item_id: string | null;
    pos_x: number;
    pos_y: number;
    pos_z: number;
    rot_y: number;
  };
  car?: {
    parent_home_item_id: string | null;
    pos_x: number;
    pos_y: number;
    pos_z: number;
    rot_y: number;
  };
  camp?: {
    parent_home_item_id: string | null;
    pos_x: number;
    pos_y: number;
    pos_z: number;
    rot_y: number;
  };
}

export interface HomeItem {
  id: string;
  gear_id: string;
  shelf_id: string | null;
  parent_home_item_id?: string | null;
  tier_index: number;
  label: string;
  display_state: DisplayState;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  rot_y: number;
  color_override: string | null;
  is_lit: boolean;
  config?: Record<string, unknown>;
  memory?: GearSpotMemory;
}

export type HomeItemInput = Omit<HomeItem, 'id'>;

/** Whether a gear is an 大収納 or 中収納 container */
export function isStorageContainerGear(gear: GearItem | undefined): boolean {
  if (!gear) return false;
  return (
    gear.storage_tier === 'large' ||
    gear.storage_tier === 'medium' ||
    gear.can_contain_loading
  );
}

/** Whether `parentGear` can hold `childGear` in storage/packing hierarchy */
export function canTierContain(
  parentGear: GearItem | undefined,
  childGear: GearItem | undefined,
  context: 'home' | 'loading' | 'setup'
): boolean {
  if (!parentGear || !childGear) return false;
  if (context === 'setup' && parentGear.shape_preset === 'shanty_r') {
    return childGear.shape_preset !== 'shanty_r';
  }
  const pTier = parentGear.storage_tier ?? (parentGear.can_contain_loading ? 'large' : 'item');
  const cTier = childGear.storage_tier ?? (childGear.can_contain_loading ? 'medium' : 'item');
  if (pTier === 'large') {
    return cTier === 'medium' || cTier === 'item';
  }
  if (pTier === 'medium') {
    return cTier === 'item';
  }
  return false;
}

/**
 * Maps each `loading` Placement ID currently deployed to the campsite -> its `setup` Placement ID.
 * Used to render deployed gear semi-transparent inside the Car (`loading`) view.
 */
export function computeDeployedLoadingMap(
  placements: Placement[]
): Map<string, string> {
  const loading = placements.filter((p) => p.mode === 'loading');
  const setup = placements.filter((p) => p.mode === 'setup');
  const map = new Map<string, string>();
  const usedSetupIds = new Set<string>();

  // Pass 1: explicit link via homeItemId
  for (const l of loading) {
    const lHome =
      typeof l.config?.homeItemId === 'string' ? l.config.homeItemId : null;
    if (!lHome) continue;
    const match = setup.find(
      (s) =>
        !usedSetupIds.has(s.id) &&
        typeof s.config?.homeItemId === 'string' &&
        s.config.homeItemId === lHome
    );
    if (match) {
      map.set(l.id, match.id);
      usedSetupIds.add(match.id);
    }
  }

  // Pass 2: fallback match by gear_id
  for (const l of loading) {
    if (map.has(l.id)) continue;
    const match = setup.find(
      (s) => !usedSetupIds.has(s.id) && s.gear_id === l.gear_id
    );
    if (match) {
      map.set(l.id, match.id);
      usedSetupIds.add(match.id);
    }
  }

  return map;
}

/** Maps each HomeItem ID -> its `setup` Placement ID in active preset */
export function computeDeployedHomeItemMap(
  homeItems: HomeItem[],
  placements: Placement[]
): Map<string, string> {
  const setup = placements.filter((p) => p.mode === 'setup');
  const map = new Map<string, string>();
  const usedSetupIds = new Set<string>();

  for (const s of setup) {
    const linked =
      typeof s.config?.homeItemId === 'string' ? s.config.homeItemId : null;
    if (linked && !map.has(linked) && homeItems.some((h) => h.id === linked)) {
      map.set(linked, s.id);
      usedSetupIds.add(s.id);
    }
  }

  for (const s of setup) {
    if (usedSetupIds.has(s.id)) continue;
    const match = homeItems.find((h) => h.gear_id === s.gear_id && !map.has(h.id));
    if (match) {
      map.set(match.id, s.id);
      usedSetupIds.add(s.id);
    }
  }
  return map;
}

/** Compute the top surface Y (in cm) of a given tier (0 = bottom) on a shelf */
export function getShelfTierTopCm(
  shelf: Pick<HomeShelf, 'height_cm' | 'tiers'>,
  tierIndex: number
): number {
  const clamped = Math.max(0, Math.min(shelf.tiers - 1, tierIndex));
  if (shelf.tiers <= 1) return 16;
  const bottomTop = 16;
  const topTop = Math.max(bottomTop + 25, shelf.height_cm - 35);
  const step = (topTop - bottomTop) / (shelf.tiers - 1);
  return Math.round(bottomTop + step * clamped);
}

/**
 * Maps each HomeItem currently carried out to the car -> its loading Placement ID.
 * Items in this map are rendered semi-transparent (ghosted) in the 3D Home Storage room.
 */
export function computeLoadedHomeItemMap(
  homeItems: HomeItem[],
  placements: Placement[]
): Map<string, string> {
  const loading = placements.filter((p) => p.mode === 'loading');
  const map = new Map<string, string>();
  const usedLoadingIds = new Set<string>();

  for (const pl of loading) {
    const linkedHomeId =
      typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
    if (
      linkedHomeId &&
      !map.has(linkedHomeId) &&
      homeItems.some((h) => h.id === linkedHomeId)
    ) {
      map.set(linkedHomeId, pl.id);
      usedLoadingIds.add(pl.id);
    }
  }

  const sortedHome = [...homeItems].sort((a, b) => {
    const score = (h: HomeItem) =>
      (h.display_state === 'packed' ? 0 : 2) + (h.shelf_id ? 0 : 1);
    return score(a) - score(b);
  });

  for (const pl of loading) {
    if (usedLoadingIds.has(pl.id)) continue;
    const match = sortedHome.find(
      (h) => h.gear_id === pl.gear_id && !map.has(h.id)
    );
    if (match) {
      map.set(match.id, pl.id);
      usedLoadingIds.add(pl.id);
    }
  }

  return map;
}

export interface ExportBundle {
  version: number;
  exportedAt: string;
  vehicles?: Vehicle[];
  gear_catalog: GearItem[];
  loadout_presets: LoadoutPresetSummary[];
  placements: (Placement & { preset_id: string })[];
  home_shelves?: HomeShelf[];
  home_items?: HomeItem[];
}

export const COLOR_PALETTE = [
  { name: 'サンドベージュ', hex: '#c4b48a' },
  { name: 'オリーブドラブ', hex: '#556b2f' },
  { name: 'コヨーテタン', hex: '#b5895a' },
  { name: 'ダークブラウン', hex: '#5c4636' },
  { name: 'チャコール', hex: '#3d444d' },
  { name: 'マットブラック', hex: '#23272c' },
  { name: 'ウッドナチュラル', hex: '#a67c52' },
  { name: 'アンバーゴールド', hex: '#d4892a' },
  { name: 'バーントオレンジ', hex: '#c85a32' },
  { name: 'フォレストグリーン', hex: '#2f5d50' },
  { name: 'スレートブルー', hex: '#4a6572' },
  { name: 'アイボリー', hex: '#e8e2d5' },
];

export const SHAPE_PRESET_LABELS: Record<ShapePreset, string> = {
  shanty_r: 'ogawa シャンティR (専用GLB)',
  container: 'コンテナボックス',
  pouch: '小分け袋 / スタッフサック',
  lantern: 'ランタン (光源対応)',
  table: 'キャンプテーブル',
  chair: 'キャンプチェア',
  box: '汎用ボックス',
  cylinder: '汎用シリンダー',
};

/**
 * In setup mode, ground-standing large gear (tents, containers, tables, chairs)
 * stays anchored to Y = 0 so it never floats in mid-air.
 */
export function isGroundLockedInSetup(
  gear: GearItem | undefined,
  mode: SimMode
): boolean {
  if (!gear || mode !== 'setup') return false;
  return (
    gear.shape_preset === 'shanty_r' ||
    gear.shape_preset === 'container' ||
    gear.shape_preset === 'table' ||
    gear.shape_preset === 'chair' ||
    gear.category === 'tent' ||
    gear.category === 'container' ||
    gear.category === 'table' ||
    gear.category === 'chair'
  );
}

