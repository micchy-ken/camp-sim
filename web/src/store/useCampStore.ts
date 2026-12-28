import { create } from 'zustand';
import { api, ApiError, setStoredApiKey } from '../api/client';
import {
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  isGroundLockedInSetup,
  type DisplayState,
  type ExportBundle,
  type GearInput,
  type GearItem,
  type GizmoMode,
  type HomeItem,
  type HomeItemInput,
  type HomeShelf,
  type HomeShelfInput,
  type LoadoutPresetSummary,
  type NestingViewMode,
  type Placement,
  type SimMode,
  type ViewMode,
} from '../types';

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface CampState {
  apiStatus: 'connecting' | 'online' | 'offline';
  authRequired: boolean;
  authLocked: boolean;
  authError: string | null;
  mobileDrawer: 'none' | 'left' | 'right' | 'menu';
  errorMessage: string | null;
  toastMessage: string | null;
  isSaving: boolean;
  isDirty: boolean;

  gearCatalog: GearItem[];
  presets: LoadoutPresetSummary[];
  activePreset: LoadoutPresetSummary | null;
  placements: Placement[];
  homeShelves: HomeShelf[];
  homeItems: HomeItem[];

  mode: SimMode;
  viewMode: ViewMode;
  nestingViewMode: NestingViewMode;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;

  selectedPlacementId: string | null;
  selectedHomeItemId: string | null;
  selectedHomeShelfId: string | null;
  popupTarget:
    | { kind: 'placement'; id: string }
    | { kind: 'homeItem'; id: string }
    | null;
  tapPlaceTarget:
    | { kind: 'placement'; id: string }
    | { kind: 'homeItem'; id: string }
    | null;
  isDragging3D: boolean;
  modalContainerId: string | null;
  editingGear: GearItem | 'new' | null;

  // Bootstrap & Persistence
  init: () => Promise<void>;
  submitApiKey: (key: string) => Promise<void>;
  logoutApiKey: () => void;
  setMobileDrawer: (drawer: 'none' | 'left' | 'right' | 'menu') => void;
  selectPreset: (presetId: string) => Promise<void>;
  saveActivePreset: () => Promise<void>;
  createNewPreset: (name: string) => Promise<void>;
  deleteActivePreset: () => Promise<void>;

  // UI toggles
  setMode: (mode: SimMode) => void;
  setViewMode: (viewMode: ViewMode) => void;
  setNestingViewMode: (view: NestingViewMode) => void;
  setGizmoMode: (gizmo: GizmoMode) => void;
  toggleXrayContainers: () => void;
  selectPlacement: (id: string | null) => void;
  selectHomeItem: (id: string | null) => void;
  selectHomeShelf: (id: string | null) => void;
  openPopup: (
    target:
      | { kind: 'placement'; id: string }
      | { kind: 'homeItem'; id: string }
      | null
  ) => void;
  setTapPlaceTarget: (
    target:
      | { kind: 'placement'; id: string }
      | { kind: 'homeItem'; id: string }
      | null
  ) => void;
  setIsDragging3D: (dragging: boolean) => void;
  openContainerModal: (id: string | null) => void;
  setEditingGear: (gear: GearItem | 'new' | null) => void;
  clearToast: () => void;
  showToast: (msg: string) => void;

  // Preset settings (local edits -> saveActivePreset persists to DB)
  updateActivePresetMeta: (
    patch: Partial<
      Pick<
        LoadoutPresetSummary,
        | 'name'
        | 'description'
        | 'cargo_w_cm'
        | 'cargo_d_cm'
        | 'cargo_h_cm'
        | 'site_type'
        | 'weather'
        | 'time_of_day'
      >
    >
  ) => void;

  // Placement manipulation
  addPlacement: (gearId: string, parentPlacementId?: string | null) => void;
  updatePlacement: (id: string, patch: Partial<Placement>) => void;
  batchUpdatePlacements: (
    updates: { id: string; patch: Partial<Placement> }[]
  ) => void;
  rotatePlacementBy: (id: string, deltaDeg: number) => void;
  deletePlacement: (id: string) => void;
  reparentPlacement: (id: string, newParentId: string | null) => void;
  storePlacementToWarehouse: (placementId: string) => Promise<void>;
  addPlacementToOtherMode: (placementId: string) => void;

  // Home Storage 3D Shelves & Items
  addHomeShelf: (input?: Partial<HomeShelfInput>) => Promise<void>;
  updateHomeShelf: (id: string, patch: Partial<HomeShelfInput>) => Promise<void>;
  deleteHomeShelf: (id: string) => Promise<void>;
  addHomeItem: (
    gearId: string,
    opts?: {
      shelfId?: string | null;
      tierIndex?: number;
      displayState?: DisplayState;
    }
  ) => Promise<void>;
  updateHomeItem: (id: string, patch: Partial<HomeItemInput>) => Promise<void>;
  batchUpdateHomeItems: (
    updates: { id: string; patch: Partial<HomeItemInput> }[],
    persist?: boolean
  ) => Promise<void>;
  deleteHomeItem: (id: string) => Promise<void>;
  toggleHomeItemCarryOut: (
    homeItemId: string,
    opts?: { alsoSetup?: boolean; loadingParentId?: string | null }
  ) => void;
  moveHomeItemToFloorDisplay: (homeItemId: string) => Promise<void>;
  moveHomeItemToShelf: (
    homeItemId: string,
    shelfId: string,
    tierIndex: number
  ) => Promise<void>;

  // Home storage <-> Car/Setup actions
  bringOutToCar: (
    gearId: string,
    opts?: { alsoSetup?: boolean; loadingParentId?: string | null }
  ) => void;
  returnOneToHome: (
    gearId: string,
    opts?: { alsoRemoveSetup?: boolean }
  ) => void;
  updateGearQuick: (
    gearId: string,
    patch: Partial<Pick<GearItem, 'owned_qty' | 'home_location'>>
  ) => Promise<void>;

  // Gear CRUD
  saveGear: (input: GearInput, existingId?: string) => Promise<void>;
  deleteGear: (id: string) => Promise<void>;

  // JSON Export / Import
  exportJson: (onlyActivePreset?: boolean) => Promise<ExportBundle>;
  importJson: (bundle: ExportBundle, mode?: 'merge' | 'replace') => Promise<void>;
}

function isDescendant(
  placements: Placement[],
  candidateDescendantId: string,
  ancestorId: string
): boolean {
  let curr = placements.find((p) => p.id === candidateDescendantId);
  const seen = new Set<string>();
  while (curr && curr.parent_placement_id) {
    if (curr.parent_placement_id === ancestorId) return true;
    if (seen.has(curr.id)) break;
    seen.add(curr.id);
    curr = placements.find((p) => p.id === curr!.parent_placement_id);
  }
  return false;
}

export const useCampStore = create<CampState>((set, get) => ({
  apiStatus: 'connecting',
  authRequired: false,
  authLocked: false,
  authError: null,
  mobileDrawer: 'none',
  errorMessage: null,
  toastMessage: null,
  isSaving: false,
  isDirty: false,

  gearCatalog: [],
  presets: [],
  activePreset: null,
  placements: [],
  homeShelves: [],
  homeItems: [],

  mode: 'setup',
  viewMode: 'setup',
  nestingViewMode: 'tree',
  gizmoMode: 'none',
  xrayContainers: false,

  selectedPlacementId: null,
  selectedHomeItemId: null,
  selectedHomeShelfId: null,
  popupTarget: null,
  tapPlaceTarget: null,
  isDragging3D: false,
  modalContainerId: null,
  editingGear: null,

  showToast: (msg) => {
    set({ toastMessage: msg });
    window.setTimeout(() => {
      if (get().toastMessage === msg) {
        set({ toastMessage: null });
      }
    }, 3200);
  },

  clearToast: () => set({ toastMessage: null }),

  setMobileDrawer: (mobileDrawer) => set({ mobileDrawer }),

  submitApiKey: async (key) => {
    setStoredApiKey(key);
    set({ authError: null });
    await get().init();
  },

  logoutApiKey: () => {
    setStoredApiKey('');
    set({
      authLocked: true,
      authError: null,
      mobileDrawer: 'none',
    });
  },

  init: async () => {
    set({ apiStatus: 'connecting', errorMessage: null });
    try {
      const health = await api.health();
      const authRequired = Boolean(health.authRequired);
      set({ authRequired });

      const [gearCatalog, presets, homeData] = await Promise.all([
        api.listGear(),
        api.listPresets(),
        api.getHomeStorage(),
      ]);
      set({
        gearCatalog,
        presets,
        homeShelves: homeData.shelves,
        homeItems: homeData.items,
        apiStatus: 'online',
        authLocked: false,
        authError: null,
      });

      if (presets.length > 0) {
        await get().selectPreset(presets[0].id);
      } else {
        set({ activePreset: null, placements: [] });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        set({
          apiStatus: 'online',
          authRequired: true,
          authLocked: true,
          authError: 'アクセスキーを入力してください（またはキーが一致しません）',
        });
        return;
      }
      set({
        apiStatus: 'offline',
        errorMessage:
          err instanceof Error
            ? `API / PostgreSQL に接続できません (${err.message})`
            : 'APIに接続できません',
      });
    }
  },

  selectPreset: async (presetId) => {
    try {
      const detail = await api.getPreset(presetId);
      const { placements, ...summary } = detail;
      set({
        activePreset: summary,
        placements,
        selectedPlacementId: null,
        modalContainerId: null,
        isDirty: false,
      });
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'プリセット読込に失敗しました',
      });
    }
  },

  saveActivePreset: async () => {
    const { activePreset, placements } = get();
    if (!activePreset) return;
    set({ isSaving: true, errorMessage: null });
    try {
      const saved = await api.savePreset(activePreset.id, {
        name: activePreset.name,
        description: activePreset.description,
        cargo_w_cm: activePreset.cargo_w_cm,
        cargo_d_cm: activePreset.cargo_d_cm,
        cargo_h_cm: activePreset.cargo_h_cm,
        site_type: activePreset.site_type,
        weather: activePreset.weather,
        time_of_day: activePreset.time_of_day,
        placements,
      });
      const presets = await api.listPresets();
      const { placements: savedPlacements, ...summary } = saved;
      set({
        activePreset: summary,
        placements: savedPlacements,
        presets,
        isSaving: false,
        isDirty: false,
      });
      get().showToast('プリセットをPostgreSQLに保存しました');
    } catch (err) {
      set({
        isSaving: false,
        errorMessage: err instanceof Error ? err.message : '保存に失敗しました',
      });
    }
  },

  createNewPreset: async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const created = await api.createPreset({
        name: trimmed,
        description: '',
        cargo_w_cm: 120,
        cargo_d_cm: 100,
        cargo_h_cm: 85,
        site_type: 'grass',
        weather: 'sunny',
        time_of_day: 'day',
        placements: [],
      });
      const presets = await api.listPresets();
      const { placements, ...summary } = created;
      set({
        presets,
        activePreset: summary,
        placements,
        selectedPlacementId: null,
        modalContainerId: null,
        isDirty: false,
      });
      get().showToast(`新規プリセット「${trimmed}」を作成しました`);
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'プリセット作成に失敗しました',
      });
    }
  },

  deleteActivePreset: async () => {
    const { activePreset } = get();
    if (!activePreset) return;
    try {
      await api.deletePreset(activePreset.id);
      const presets = await api.listPresets();
      set({ presets, activePreset: null, placements: [], selectedPlacementId: null });
      if (presets.length > 0) {
        await get().selectPreset(presets[0].id);
      }
      get().showToast('プリセットを削除しました');
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : '削除に失敗しました',
      });
    }
  },

  setMode: (mode) =>
    set({
      mode,
      viewMode: mode,
      selectedPlacementId: null,
      modalContainerId: null,
    }),

  setViewMode: (viewMode) =>
    set((s) => ({
      viewMode,
      mode: viewMode === 'storage' ? s.mode : viewMode,
      selectedPlacementId: null,
      popupTarget: null,
      tapPlaceTarget: null,
      modalContainerId: null,
      mobileDrawer: 'none',
    })),

  setNestingViewMode: (nestingViewMode) => set({ nestingViewMode }),
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  toggleXrayContainers: () =>
    set((s) => ({ xrayContainers: !s.xrayContainers })),
  selectPlacement: (selectedPlacementId) =>
    set((s) => ({
      selectedPlacementId,
      popupTarget: selectedPlacementId ? s.popupTarget : null,
    })),
  selectHomeItem: (selectedHomeItemId) =>
    set((s) => ({
      selectedHomeItemId,
      selectedHomeShelfId: null,
      popupTarget: selectedHomeItemId ? s.popupTarget : null,
    })),
  selectHomeShelf: (selectedHomeShelfId) =>
    set({
      selectedHomeShelfId,
      selectedHomeItemId: null,
      popupTarget: null,
    }),
  openPopup: (popupTarget) => set({ popupTarget }),
  setTapPlaceTarget: (tapPlaceTarget) =>
    set({
      tapPlaceTarget,
      popupTarget: tapPlaceTarget ? null : undefined,
      mobileDrawer: 'none',
    }),
  setIsDragging3D: (isDragging3D) => set({ isDragging3D }),
  openContainerModal: (modalContainerId) => set({ modalContainerId }),
  setEditingGear: (editingGear) => set({ editingGear }),

  updateActivePresetMeta: (patch) =>
    set((s) =>
      s.activePreset
        ? { activePreset: { ...s.activePreset, ...patch }, isDirty: true }
        : s
    ),

  addPlacement: (gearId, parentPlacementId = null) => {
    const { gearCatalog, mode, placements, activePreset } = get();
    const gear = gearCatalog.find((g) => g.id === gearId);
    if (!gear || !activePreset) return;

    const existingSameMode = placements.filter((p) => p.mode === mode);
    const offsetStep = (existingSameMode.length % 5) * 18 - 36;

    // Default position inside parent vs root
    let pos_x = offsetStep;
    let pos_y = 0;
    let pos_z = mode === 'setup' ? 40 : 0;

    if (parentPlacementId) {
      const parent = placements.find((p) => p.id === parentPlacementId);
      const parentGear = parent
        ? gearCatalog.find((g) => g.id === parent.gear_id)
        : undefined;
      if (parentGear?.shape_preset === 'shanty_r' && mode === 'setup') {
        // Place neatly in Shanty R's front vestibule area
        pos_x = offsetStep * 0.6;
        pos_y = gear.is_light_source ? 45 : 0;
        pos_z = 90;
      } else {
        // Inside container / pouch
        pos_x = (Math.random() - 0.5) * 12;
        pos_y = 4;
        pos_z = (Math.random() - 0.5) * 12;
      }
    }

    const newPlacement: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode,
      parent_placement_id: parentPlacementId,
      label: gear.name,
      pos_x: Math.round(pos_x),
      pos_y: Math.round(pos_y),
      pos_z: Math.round(pos_z),
      rot_y: 0,
      color_override: null,
      is_lit: gear.is_light_source,
      config:
        gear.shape_preset === 'shanty_r'
          ? { shantyPattern: 6, sideMesh: true }
          : {},
    };

    set({
      placements: [...placements, newPlacement],
      selectedPlacementId: newPlacement.id,
      isDirty: true,
    });
  },

  updatePlacement: (id, patch) =>
    set((s) => ({
      placements: s.placements.map((p) => {
        if (p.id !== id) return p;
        const gear = s.gearCatalog.find((g) => g.id === p.gear_id);
        const lockGround = isGroundLockedInSetup(gear, p.mode);
        const next = { ...p, ...patch };
        if (lockGround) {
          next.pos_y = 0;
        } else if (next.pos_y < 0) {
          next.pos_y = 0;
        }
        return next;
      }),
      isDirty: true,
    })),

  batchUpdatePlacements: (updates) =>
    set((s) => {
      if (updates.length === 0) return s;
      const byId = new Map(updates.map((u) => [u.id, u.patch]));
      return {
        placements: s.placements.map((p) => {
          const patch = byId.get(p.id);
          if (!patch) return p;
          const gear = s.gearCatalog.find((g) => g.id === p.gear_id);
          const lockGround =
            p.mode === 'setup' &&
            (gear?.shape_preset === 'shanty_r' || gear?.category === 'tent');
          const next = { ...p, ...patch };
          if (lockGround) {
            next.pos_y = 0;
          } else if (next.pos_y < 0) {
            next.pos_y = 0;
          }
          return next;
        }),
        isDirty: true,
      };
    }),

  storePlacementToWarehouse: async (placementId) => {
    const { placements, homeItems, gearCatalog } = get();
    const pl = placements.find((p) => p.id === placementId);
    if (!pl) return;
    const gear = gearCatalog.find((g) => g.id === pl.gear_id);

    // Check whether a home_item already represents this gear
    const linkedHomeId =
      typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
    const hasHomeItem =
      (linkedHomeId && homeItems.some((h) => h.id === linkedHomeId)) ||
      homeItems.some((h) => h.gear_id === pl.gear_id);

    // Remove this placement from car/setup (promoting any nested children cleanly)
    get().deletePlacement(pl.id);
    set({ popupTarget: null });

    if (!hasHomeItem && gear) {
      await get().addHomeItem(gear.id, { displayState: 'packed' });
    }
    if (gear) {
      get().showToast(`「${pl.label || gear.name}」を倉庫（家の収納）へ戻しました`);
    }
  },

  addPlacementToOtherMode: (placementId) => {
    const { placements, gearCatalog, activePreset } = get();
    const pl = placements.find((p) => p.id === placementId);
    if (!pl || !activePreset) return;
    const gear = gearCatalog.find((g) => g.id === pl.gear_id);
    if (!gear) return;

    const targetMode: SimMode = pl.mode === 'loading' ? 'setup' : 'loading';
    const existingTarget = placements.filter((p) => p.mode === targetMode);
    const offset = (existingTarget.length % 5) * (targetMode === 'setup' ? 35 : 18) - 36;

    const created: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: targetMode,
      parent_placement_id: null,
      label: pl.label || gear.name,
      pos_x: Math.round(offset),
      pos_y: 0,
      pos_z: targetMode === 'setup' ? 140 : 0,
      rot_y: 0,
      color_override: pl.color_override,
      is_lit: gear.is_light_source,
      config:
        gear.shape_preset === 'shanty_r'
          ? { shantyPattern: 6, sideMesh: true }
          : {},
    };

    set({
      placements: [...placements, created],
      isDirty: true,
    });
    get().showToast(
      targetMode === 'setup'
        ? `「${created.label}」を設営にも配置しました`
        : `「${created.label}」を車載にも追加しました`
    );
  },

  rotatePlacementBy: (id, deltaDeg) =>
    set((s) => ({
      placements: s.placements.map((p) => {
        if (p.id !== id) return p;
        let deg = (p.rot_y + deltaDeg) % 360;
        if (deg > 180) deg -= 360;
        if (deg < -180) deg += 360;
        return { ...p, rot_y: Math.round(deg) };
      }),
      isDirty: true,
    })),

  deletePlacement: (id) =>
    set((s) => {
      // Promote direct children to root so user doesn't lose nested gear unexpectedly
      const updated = s.placements
        .filter((p) => p.id !== id)
        .map((p) =>
          p.parent_placement_id === id ? { ...p, parent_placement_id: null } : p
        );
      return {
        placements: updated,
        selectedPlacementId:
          s.selectedPlacementId === id ? null : s.selectedPlacementId,
        modalContainerId: s.modalContainerId === id ? null : s.modalContainerId,
        isDirty: true,
      };
    }),

  reparentPlacement: (id, newParentId) => {
    const { placements, gearCatalog, mode } = get();
    if (newParentId === id) return;
    if (newParentId && isDescendant(placements, newParentId, id)) {
      get().showToast('循環参照になるため、子アイテムの中には移動できません');
      return;
    }

    const target = placements.find((p) => p.id === id);
    if (!target) return;

    let nextPos = { pos_x: target.pos_x, pos_y: target.pos_y, pos_z: target.pos_z };
    if (newParentId) {
      const parent = placements.find((p) => p.id === newParentId);
      const parentGear = parent
        ? gearCatalog.find((g) => g.id === parent.gear_id)
        : undefined;
      if (parentGear?.shape_preset === 'shanty_r' && mode === 'setup') {
        nextPos = { pos_x: 0, pos_y: target.pos_y, pos_z: 90 };
      } else {
        nextPos = { pos_x: 0, pos_y: 4, pos_z: 0 };
      }
    } else {
      // Returned to direct root placement
      nextPos = { pos_x: 0, pos_y: 0, pos_z: mode === 'setup' ? 120 : 0 };
    }

    set({
      placements: placements.map((p) =>
        p.id === id
          ? { ...p, parent_placement_id: newParentId, ...nextPos }
          : p
      ),
      isDirty: true,
    });
  },

  addHomeShelf: async (partial) => {
    const count = get().homeShelves.length;
    const input: HomeShelfInput = {
      name: partial?.name ?? `ギア棚 #${count + 1}`,
      pos_x: partial?.pos_x ?? ((count % 3) - 1) * 175,
      pos_z: partial?.pos_z ?? -170,
      rot_y: partial?.rot_y ?? 0,
      width_cm: partial?.width_cm ?? 150,
      depth_cm: partial?.depth_cm ?? 55,
      height_cm: partial?.height_cm ?? 165,
      tiers: partial?.tiers ?? 3,
      style: partial?.style ?? 'wood_steel',
    };
    try {
      const created = await api.createHomeShelf(input);
      set((s) => ({
        homeShelves: [...s.homeShelves, created],
        selectedHomeShelfId: created.id,
        selectedHomeItemId: null,
      }));
      get().showToast(`棚「${created.name}」を追加しました`);
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : '棚の作成に失敗しました',
      });
    }
  },

  updateHomeShelf: async (id, patch) => {
    const current = get().homeShelves.find((sh) => sh.id === id);
    if (!current) return;
    const { id: _id, ...rest } = current;
    const nextInput: HomeShelfInput = { ...rest, ...patch };
    set((s) => ({
      homeShelves: s.homeShelves.map((sh) =>
        sh.id === id ? { ...sh, ...patch } : sh
      ),
    }));
    try {
      const saved = await api.updateHomeShelf(id, nextInput);
      set((s) => ({
        homeShelves: s.homeShelves.map((sh) => (sh.id === id ? saved : sh)),
      }));
    } catch (err) {
      set((s) => ({
        homeShelves: s.homeShelves.map((sh) => (sh.id === id ? current : sh)),
        errorMessage: err instanceof Error ? err.message : '棚の更新に失敗しました',
      }));
    }
  },

  deleteHomeShelf: async (id) => {
    try {
      await api.deleteHomeShelf(id);
      set((s) => ({
        homeShelves: s.homeShelves.filter((sh) => sh.id !== id),
        homeItems: s.homeItems.map((it) =>
          it.shelf_id === id
            ? { ...it, shelf_id: null, tier_index: 0, pos_y: 0 }
            : it
        ),
        selectedHomeShelfId:
          s.selectedHomeShelfId === id ? null : s.selectedHomeShelfId,
      }));
      get().showToast('棚を削除しました（上のギアは床に移動しました）');
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : '棚の削除に失敗しました',
      });
    }
  },

  addHomeItem: async (gearId, opts) => {
    const { gearCatalog, homeShelves, homeItems } = get();
    const gear = gearCatalog.find((g) => g.id === gearId);
    if (!gear) return;

    const shelfId =
      opts?.shelfId !== undefined
        ? opts.shelfId
        : homeShelves[0]?.id ?? null;
    const shelf = shelfId
      ? homeShelves.find((s) => s.id === shelfId)
      : undefined;
    const tierIndex = opts?.tierIndex ?? 0;
    const displayState: DisplayState =
      opts?.displayState ?? (shelf ? 'packed' : 'deployed');

    const sameSpotCount = homeItems.filter(
      (i) => i.shelf_id === (shelf?.id ?? null) && i.tier_index === tierIndex
    ).length;

    const input: HomeItemInput = {
      gear_id: gear.id,
      shelf_id: shelf?.id ?? null,
      tier_index: shelf ? Math.min(tierIndex, shelf.tiers - 1) : 0,
      label: gear.name,
      display_state: displayState,
      pos_x: shelf
        ? Math.round(((sameSpotCount % 3) - 1) * Math.min(42, shelf.width_cm * 0.28))
        : Math.round(((sameSpotCount % 4) - 1.5) * 55),
      pos_y: shelf ? getShelfTierTopCm(shelf, tierIndex) : 0,
      pos_z: shelf ? 0 : 45,
      rot_y: 0,
      color_override: null,
      is_lit: gear.is_light_source && displayState === 'deployed',
      config:
        gear.shape_preset === 'shanty_r'
          ? { shantyPattern: 6, sideMesh: true }
          : {},
    };

    try {
      const created = await api.createHomeItem(input);
      set((s) => ({
        homeItems: [...s.homeItems, created],
        selectedHomeItemId: created.id,
        selectedHomeShelfId: null,
      }));
      get().showToast(
        shelf
          ? `「${gear.name}」を${shelf.name}に収納しました`
          : `「${gear.name}」を展示スペースに配置しました`
      );
    } catch (err) {
      set({
        errorMessage:
          err instanceof Error ? err.message : '収納アイテムの追加に失敗しました',
      });
    }
  },

  updateHomeItem: async (id, patch) => {
    const current = get().homeItems.find((it) => it.id === id);
    if (!current) return;
    const { id: _id, ...rest } = current;
    const nextInput: HomeItemInput = { ...rest, ...patch };
    set((s) => ({
      homeItems: s.homeItems.map((it) =>
        it.id === id ? { ...it, ...patch } : it
      ),
    }));
    try {
      const saved = await api.updateHomeItem(id, nextInput);
      set((s) => ({
        homeItems: s.homeItems.map((it) => (it.id === id ? saved : it)),
      }));
    } catch (err) {
      set((s) => ({
        homeItems: s.homeItems.map((it) => (it.id === id ? current : it)),
        errorMessage:
          err instanceof Error ? err.message : '収納アイテムの更新に失敗しました',
      }));
    }
  },

  batchUpdateHomeItems: async (updates, persist = true) => {
    if (updates.length === 0) return;
    const byId = new Map(updates.map((u) => [u.id, u.patch]));
    set((s) => ({
      homeItems: s.homeItems.map((it) => {
        const patch = byId.get(it.id);
        return patch ? { ...it, ...patch } : it;
      }),
    }));
    if (!persist) return;

    const currentItems = get().homeItems;
    await Promise.all(
      updates.map(async ({ id }) => {
        const updated = currentItems.find((i) => i.id === id);
        if (!updated) return;
        const { id: _id, ...rest } = updated;
        try {
          await api.updateHomeItem(id, rest);
        } catch (err) {
          set({
            errorMessage:
              err instanceof Error ? err.message : '収納アイテムの保存に失敗しました',
          });
        }
      })
    );
  },

  deleteHomeItem: async (id) => {
    try {
      await api.deleteHomeItem(id);
      set((s) => ({
        homeItems: s.homeItems.filter((it) => it.id !== id),
        selectedHomeItemId:
          s.selectedHomeItemId === id ? null : s.selectedHomeItemId,
      }));
      get().showToast('家の収納からアイテムを削除しました');
    } catch (err) {
      set({
        errorMessage:
          err instanceof Error ? err.message : '収納アイテムの削除に失敗しました',
      });
    }
  },

  toggleHomeItemCarryOut: (homeItemId, opts) => {
    const { homeItems, placements, gearCatalog, activePreset } = get();
    const item = homeItems.find((i) => i.id === homeItemId);
    if (!item || !activePreset) return;
    const gear = gearCatalog.find((g) => g.id === item.gear_id);
    if (!gear) return;

    const loadedMap = computeLoadedHomeItemMap(homeItems, placements);
    const existingLoadingId = loadedMap.get(homeItemId);

    if (existingLoadingId) {
      // Currently carried out -> return to home storage (solid again!)
      const nextPlacements = placements
        .filter((p) => p.id !== existingLoadingId)
        .map((p) =>
          p.parent_placement_id === existingLoadingId
            ? { ...p, parent_placement_id: null }
            : p
        );
      set({ placements: nextPlacements, isDirty: true });
      get().showToast(`「${item.label || gear.name}」を車載から家に戻しました`);
      return;
    }

    // Bring out to car -> becomes translucent on shelf!
    const loadingParentId = opts?.loadingParentId ?? null;
    const existingLoading = placements.filter((p) => p.mode === 'loading');
    const offset = (existingLoading.length % 5) * 18 - 36;

    const newLoading: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'loading',
      parent_placement_id: loadingParentId,
      label: item.label || gear.name,
      pos_x: loadingParentId ? 0 : offset,
      pos_y: loadingParentId ? 4 : 0,
      pos_z: loadingParentId ? 0 : 0,
      rot_y: 0,
      color_override: item.color_override,
      is_lit: gear.is_light_source,
      config: { homeItemId: item.id },
    };

    const additions: Placement[] = [newLoading];

    if (opts?.alsoSetup) {
      const existingSetup = placements.filter((p) => p.mode === 'setup');
      const setupOffset = (existingSetup.length % 5) * 35 - 70;
      additions.push({
        id: createUuid(),
        preset_id: activePreset.id,
        gear_id: gear.id,
        mode: 'setup',
        parent_placement_id: null,
        label: item.label || gear.name,
        pos_x: setupOffset,
        pos_y: 0,
        pos_z: 140,
        rot_y: 0,
        color_override: item.color_override,
        is_lit: gear.is_light_source,
        config:
          gear.shape_preset === 'shanty_r'
            ? { shantyPattern: 6, sideMesh: true, homeItemId: item.id }
            : { homeItemId: item.id },
      });
    }

    set({
      placements: [...placements, ...additions],
      isDirty: true,
    });
    get().showToast(
      opts?.alsoSetup
        ? `「${item.label || gear.name}」を車載＆設営へ持ち出しました（半透明表示）`
        : `「${item.label || gear.name}」を車載へ持ち出しました（半透明表示）`
    );
  },

  moveHomeItemToFloorDisplay: async (homeItemId) => {
    const item = get().homeItems.find((i) => i.id === homeItemId);
    if (!item) return;
    await get().updateHomeItem(homeItemId, {
      shelf_id: null,
      tier_index: 0,
      display_state: 'deployed',
      pos_x: 0,
      pos_y: 0,
      pos_z: 45,
      rot_y: 0,
    });
    get().showToast(`「${item.label}」を棚から取り出して展開展示しました`);
  },

  moveHomeItemToShelf: async (homeItemId, shelfId, tierIndex) => {
    const shelf = get().homeShelves.find((s) => s.id === shelfId);
    const item = get().homeItems.find((i) => i.id === homeItemId);
    if (!shelf || !item) return;
    const clampedTier = Math.max(0, Math.min(shelf.tiers - 1, tierIndex));
    await get().updateHomeItem(homeItemId, {
      shelf_id: shelf.id,
      tier_index: clampedTier,
      display_state: 'packed',
      pos_x: 0,
      pos_y: getShelfTierTopCm(shelf, clampedTier),
      pos_z: 0,
      rot_y: 0,
    });
    get().showToast(`「${item.label}」を${shelf.name}の${clampedTier + 1}段目に収納しました`);
  },

  bringOutToCar: (gearId, opts) => {
    const { gearCatalog, placements, activePreset } = get();
    const gear = gearCatalog.find((g) => g.id === gearId);
    if (!gear || !activePreset) return;

    const loadingParentId = opts?.loadingParentId ?? null;
    const existingLoading = placements.filter((p) => p.mode === 'loading');
    const offset = (existingLoading.length % 5) * 18 - 36;

    const newLoading: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'loading',
      parent_placement_id: loadingParentId,
      label: gear.name,
      pos_x: loadingParentId ? 0 : offset,
      pos_y: loadingParentId ? 4 : 0,
      pos_z: loadingParentId ? 0 : 0,
      rot_y: 0,
      color_override: null,
      is_lit: gear.is_light_source,
      config: {},
    };

    const additions: Placement[] = [newLoading];

    if (opts?.alsoSetup) {
      const existingSetup = placements.filter((p) => p.mode === 'setup');
      const setupOffset = (existingSetup.length % 5) * 35 - 70;
      additions.push({
        id: createUuid(),
        preset_id: activePreset.id,
        gear_id: gear.id,
        mode: 'setup',
        parent_placement_id: null,
        label: gear.name,
        pos_x: setupOffset,
        pos_y: 0,
        pos_z: 140,
        rot_y: 0,
        color_override: null,
        is_lit: gear.is_light_source,
        config:
          gear.shape_preset === 'shanty_r'
            ? { shantyPattern: 6, sideMesh: true }
            : {},
      });
    }

    set({
      placements: [...placements, ...additions],
      isDirty: true,
    });
    get().showToast(
      opts?.alsoSetup
        ? `「${gear.name}」を車載＆設営に持ち出しました`
        : `「${gear.name}」を車載に持ち出しました`
    );
  },

  returnOneToHome: (gearId, opts) => {
    const { placements, gearCatalog } = get();
    const gear = gearCatalog.find((g) => g.id === gearId);
    const loadingMatches = placements.filter(
      (p) => p.mode === 'loading' && p.gear_id === gearId
    );
    if (loadingMatches.length === 0) return;

    const targetLoading = loadingMatches[loadingMatches.length - 1];
    let nextPlacements = placements
      .filter((p) => p.id !== targetLoading.id)
      .map((p) =>
        p.parent_placement_id === targetLoading.id
          ? { ...p, parent_placement_id: null }
          : p
      );

    if (opts?.alsoRemoveSetup) {
      const setupMatches = nextPlacements.filter(
        (p) => p.mode === 'setup' && p.gear_id === gearId
      );
      if (setupMatches.length > 0) {
        const targetSetup = setupMatches[setupMatches.length - 1];
        nextPlacements = nextPlacements
          .filter((p) => p.id !== targetSetup.id)
          .map((p) =>
            p.parent_placement_id === targetSetup.id
              ? { ...p, parent_placement_id: null }
              : p
          );
      }
    }

    set({
      placements: nextPlacements,
      isDirty: true,
    });
    if (gear) {
      get().showToast(`「${gear.name}」を家の収納へ戻しました`);
    }
  },

  updateGearQuick: async (gearId, patch) => {
    const current = get().gearCatalog.find((g) => g.id === gearId);
    if (!current) return;
    const { id: _id, ...rest } = current;
    const updatedInput: GearInput = { ...rest, ...patch };
    set((s) => ({
      gearCatalog: s.gearCatalog.map((g) =>
        g.id === gearId ? { ...g, ...patch } : g
      ),
    }));
    try {
      const saved = await api.updateGear(gearId, updatedInput);
      set((s) => ({
        gearCatalog: s.gearCatalog.map((g) => (g.id === gearId ? saved : g)),
      }));
    } catch (err) {
      set((s) => ({
        gearCatalog: s.gearCatalog.map((g) => (g.id === gearId ? current : g)),
        errorMessage:
          err instanceof Error ? err.message : '保管情報の更新に失敗しました',
      }));
    }
  },

  saveGear: async (input, existingId) => {
    try {
      if (existingId) {
        const updated = await api.updateGear(existingId, input);
        set((s) => ({
          gearCatalog: s.gearCatalog.map((g) => (g.id === existingId ? updated : g)),
          editingGear: null,
        }));
        get().showToast(`ギア「${updated.name}」を更新しました`);
      } else {
        const created = await api.createGear(input);
        set((s) => ({
          gearCatalog: [...s.gearCatalog, created],
          editingGear: null,
        }));
        get().showToast(`ギア「${created.name}」を追加しました`);
      }
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'ギア保存に失敗しました',
      });
    }
  },

  deleteGear: async (id) => {
    try {
      await api.deleteGear(id);
      set((s) => ({
        gearCatalog: s.gearCatalog.filter((g) => g.id !== id),
        placements: s.placements.filter((p) => p.gear_id !== id),
        editingGear: null,
      }));
      get().showToast('ギアを削除しました');
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'ギア削除に失敗しました',
      });
    }
  },

  exportJson: async (onlyActivePreset = false) => {
    const presetId = onlyActivePreset ? get().activePreset?.id : undefined;
    return api.exportAll(presetId);
  },

  importJson: async (bundle, mode = 'merge') => {
    await api.importBundle(bundle, mode);
    await get().init();
    get().showToast('JSONデータをインポートしました');
  },
}));
