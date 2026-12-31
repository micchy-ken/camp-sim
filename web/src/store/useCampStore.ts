import { create } from 'zustand';
import {
  getLoadingCeilingCm,
  getVehicleExtendedSpec,
} from '../utils/vehicleSpecs';
import { api, ApiError, setStoredApiKey } from '../api/client';
import {
  buildHomeSpaceBoxes,
  buildPlacementWorldBoxes,
  computePlacementWorldPoses,
  findStackedRiders,
  getPlacementDescendantIds,
  getTiltedDimsCm,
  getVerticalOrientation,
  normalizeAngleDeg,
  transformRiderWithBase,
  worldPoseToLocalPlacement,
  type VerticalOrientation,
} from '../utils/placementPhysics';
import {
  computeDeployedHomeItemMap,
  computeDeployedLoadingMap,
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  type DisplayState,
  type ExportBundle,
  type GearInput,
  type GearItem,
  type GearSpotMemory,
  type GizmoMode,
  type HomeItem,
  type HomeItemInput,
  type HomeShelf,
  type HomeShelfInput,
  type LoadoutPresetSummary,
  type LoadingZone,
  type NestingViewMode,
  type Placement,
  type SimMode,
  type SiteCarConfig,
  type Vehicle,
  type VehicleInput,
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
  editVersion: number;
  lastSavedAt: string | null;

  vehicles: Vehicle[];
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
  showGhostStatus: boolean;

  selectedPlacementId: string | null;
  siteCarSelected: boolean;
  selectedHomeItemId: string | null;
  selectedHomeShelfId: string | null;
  popupTarget:
    | { kind: 'placement'; id: string }
    | { kind: 'homeItem'; id: string }
    | null;
  storageModalTarget:
    | { context: 'home' | 'loading' | 'setup'; containerId: string }
    | null;
  vehicleModalOpen: boolean;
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
  saveActivePreset: (opts?: { silent?: boolean }) => Promise<void>;
  createNewPreset: (name: string, vehicleId?: string | null) => Promise<void>;
  deleteActivePreset: () => Promise<void>;

  // Vehicles
  setVehicleModalOpen: (open: boolean) => void;
  saveVehicle: (input: VehicleInput, existingId?: string) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  assignVehicleToActivePreset: (vehicleId: string | null) => void;

  // UI toggles
  setMode: (mode: SimMode) => void;
  setViewMode: (viewMode: ViewMode) => void;
  setNestingViewMode: (view: NestingViewMode) => void;
  setGizmoMode: (gizmo: GizmoMode) => void;
  toggleXrayContainers: () => void;
  toggleShowGhostStatus: () => void;
  selectPlacement: (id: string | null) => void;
  selectSiteCar: (selected: boolean) => void;
  updateSiteCar: (patch: Partial<SiteCarConfig>) => void;
  selectHomeItem: (id: string | null) => void;
  selectHomeShelf: (id: string | null) => void;
  openPopup: (
    target:
      | { kind: 'placement'; id: string }
      | { kind: 'homeItem'; id: string }
      | null
  ) => void;
  openStorageModal: (
    target: { context: 'home' | 'loading' | 'setup'; containerId: string } | null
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
        | 'vehicle_id'
        | 'cargo_w_cm'
        | 'cargo_d_cm'
        | 'cargo_h_cm'
        | 'site_type'
        | 'location_type'
        | 'weather'
        | 'time_of_day'
        | 'snow_depth_cm'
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
  setPlacementVerticalOrientation: (
    id: string,
    orientation: VerticalOrientation
  ) => void;
  cyclePlacementVerticalOrientation: (id: string) => void;
  deletePlacement: (id: string) => void;
  reparentPlacement: (id: string, newParentId: string | null) => void;
  storePlacementToWarehouse: (placementId: string) => Promise<void>;
  storePlacementToShelf: (
    placementId: string,
    shelfId: string | null,
    tierIndex?: number
  ) => Promise<void>;
  storeSetupPlacementToCar: (
    placementId: string,
    containerPlacementId?: string | null
  ) => void;
  movePlacementToLoadingZone: (placementId: string, zone: LoadingZone) => void;
  addPlacementToOtherMode: (placementId: string) => void;

  // Home Storage 3D Shelves & Items
  addHomeShelf: (input?: Partial<HomeShelfInput>) => Promise<void>;
  updateHomeShelf: (id: string, patch: Partial<HomeShelfInput>) => Promise<void>;
  deleteHomeShelf: (id: string) => Promise<void>;
  addHomeItem: (
    gearId: string,
    opts?: {
      shelfId?: string | null;
      parentHomeItemId?: string | null;
      tierIndex?: number;
      displayState?: DisplayState;
      label?: string;
    }
  ) => Promise<void>;
  duplicateHomeItem: (homeItemId: string) => Promise<void>;
  reparentHomeItem: (
    homeItemId: string,
    newParentHomeItemId: string | null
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
  toggleHomeItemDeployToCamp: (homeItemId: string) => void;
  toggleLoadingPlacementDeployToCamp: (loadingPlacementId: string) => void;
  rememberPlacementSpot: (placementId: string) => void;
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

export const useCampStore = create<CampState>((rawSet, get) => {
  const set: typeof rawSet = (partial, replace) => {
    rawSet((state) => {
      const next =
        typeof partial === 'function'
          ? (partial as (s: CampState) => Partial<CampState>)(state)
          : (partial as Partial<CampState>);
      if (next && next.isDirty === true) {
        return { ...next, editVersion: state.editVersion + 1 };
      }
      return next;
    }, replace as never);
  };

  return {
  apiStatus: 'connecting',
  authRequired: false,
  authLocked: false,
  authError: null,
  mobileDrawer: 'none',
  errorMessage: null,
  toastMessage: null,
  isSaving: false,
  isDirty: false,
  editVersion: 0,
  lastSavedAt: null,

  vehicles: [],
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
  showGhostStatus: true,

  selectedPlacementId: null,
  siteCarSelected: false,
  selectedHomeItemId: null,
  selectedHomeShelfId: null,
  popupTarget: null,
  storageModalTarget: null,
  vehicleModalOpen: false,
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

      const [vehicles, gearCatalog, presets, homeData] = await Promise.all([
        api.listVehicles(),
        api.listGear(),
        api.listPresets(),
        api.getHomeStorage(),
      ]);
      set({
        vehicles,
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

  saveActivePreset: async (opts) => {
    const { activePreset, placements, isSaving, editVersion } = get();
    if (!activePreset || isSaving) return;
    const startVersion = editVersion;
    const targetPresetId = activePreset.id;
    set({ isSaving: true, errorMessage: null });
    try {
      const saved = await api.savePreset(targetPresetId, {
        name: activePreset.name,
        description: activePreset.description,
        vehicle_id: activePreset.vehicle_id ?? null,
        cargo_w_cm: activePreset.cargo_w_cm,
        cargo_d_cm: activePreset.cargo_d_cm,
        cargo_h_cm: activePreset.cargo_h_cm,
        site_type: activePreset.site_type,
        location_type: activePreset.location_type ?? 'meadow',
        weather: activePreset.weather,
        time_of_day: activePreset.time_of_day,
        snow_depth_cm: activePreset.snow_depth_cm ?? 0,
        site_car: activePreset.site_car ?? {},
        placements,
      });
      const presets = await api.listPresets();
      const savedTime = new Date().toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const curr = get();
      const samePreset = curr.activePreset?.id === targetPresetId;
      const noNewEdits = curr.editVersion === startVersion;

      if (samePreset && noNewEdits) {
        const { placements: savedPlacements, ...summary } = saved;
        set({
          activePreset: opts?.silent ? curr.activePreset : summary,
          placements: opts?.silent ? curr.placements : savedPlacements,
          presets,
          isSaving: false,
          isDirty: false,
          lastSavedAt: savedTime,
        });
      } else {
        // Newer edits occurred while saving -> keep isDirty so auto-save flushes latest state!
        set({
          presets,
          isSaving: false,
          lastSavedAt: savedTime,
        });
      }
      if (!opts?.silent) {
        get().showToast('プリセットをPostgreSQLに保存しました');
      }
    } catch (err) {
      set({
        isSaving: false,
        errorMessage: err instanceof Error ? err.message : '保存に失敗しました',
      });
    }
  },

  createNewPreset: async (name, vehicleId) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const chosenVehicle = vehicleId
      ? get().vehicles.find((v) => v.id === vehicleId)
      : get().vehicles[0];
    try {
      const created = await api.createPreset({
        name: trimmed,
        description: '',
        vehicle_id: chosenVehicle?.id ?? null,
        cargo_w_cm: chosenVehicle?.cargo_w_cm ?? 120,
        cargo_d_cm: chosenVehicle?.cargo_d_cm ?? 100,
        cargo_h_cm: chosenVehicle?.cargo_h_cm ?? 85,
        site_type: 'grass',
        location_type: 'meadow',
        weather: 'sunny',
        time_of_day: 'day',
        snow_depth_cm: 0,
        site_car: {
          enabled: true,
          vehicle_id: chosenVehicle?.id ?? null,
          pos_x: -290,
          pos_z: -110,
          rot_y: 0,
          hatch_open: false,
        },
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
      get().showToast(
        chosenVehicle
          ? `パッキング「${trimmed}」（${chosenVehicle.name}）を作成しました`
          : `新規パッキング「${trimmed}」を作成しました`
      );
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'プリセット作成に失敗しました',
      });
    }
  },

  setVehicleModalOpen: (vehicleModalOpen) => set({ vehicleModalOpen }),

  saveVehicle: async (input, existingId) => {
    try {
      if (existingId) {
        const updated = await api.updateVehicle(existingId, input);
        set((s) => ({
          vehicles: s.vehicles.map((v) => (v.id === existingId ? updated : v)),
          activePreset:
            s.activePreset && s.activePreset.vehicle_id === existingId
              ? {
                  ...s.activePreset,
                  cargo_w_cm: updated.cargo_w_cm,
                  cargo_d_cm: updated.cargo_d_cm,
                  cargo_h_cm: updated.cargo_h_cm,
                  vehicle_name: updated.name,
                }
              : s.activePreset,
        }));
        get().showToast(`車種「${updated.name}」を更新しました`);
      } else {
        const created = await api.createVehicle(input);
        set((s) => ({ vehicles: [...s.vehicles, created] }));
        get().showToast(`車種「${created.name}」を登録しました`);
      }
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : '車種の保存に失敗しました',
      });
    }
  },

  deleteVehicle: async (id) => {
    try {
      await api.deleteVehicle(id);
      set((s) => ({
        vehicles: s.vehicles.filter((v) => v.id !== id),
        activePreset:
          s.activePreset && s.activePreset.vehicle_id === id
            ? { ...s.activePreset, vehicle_id: null, vehicle_name: null }
            : s.activePreset,
      }));
      get().showToast('車種を削除しました');
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : '車種の削除に失敗しました',
      });
    }
  },

  assignVehicleToActivePreset: (vehicleId) => {
    const vehicle = vehicleId
      ? get().vehicles.find((v) => v.id === vehicleId)
      : undefined;
    set((s) =>
      s.activePreset
        ? {
            activePreset: {
              ...s.activePreset,
              vehicle_id: vehicle?.id ?? null,
              vehicle_name: vehicle?.name ?? null,
              cargo_w_cm: vehicle ? vehicle.cargo_w_cm : s.activePreset.cargo_w_cm,
              cargo_d_cm: vehicle ? vehicle.cargo_d_cm : s.activePreset.cargo_d_cm,
              cargo_h_cm: vehicle ? vehicle.cargo_h_cm : s.activePreset.cargo_h_cm,
            },
            isDirty: true,
          }
        : s
    );
    if (vehicle) {
      get().showToast(
        `車種を「${vehicle.name}」(${vehicle.cargo_w_cm}×${vehicle.cargo_d_cm}×${vehicle.cargo_h_cm}cm) に切替えました`
      );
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
      siteCarSelected: false,
      modalContainerId: null,
    }),

  setViewMode: (viewMode) =>
    set((s) => ({
      viewMode,
      mode:
        viewMode === 'loading' || viewMode === 'setup' ? viewMode : s.mode,
      selectedPlacementId: null,
      siteCarSelected: false,
      popupTarget: null,
      tapPlaceTarget: null,
      modalContainerId: null,
      mobileDrawer: 'none',
    })),

  setNestingViewMode: (nestingViewMode) => set({ nestingViewMode }),
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  toggleXrayContainers: () =>
    set((s) => ({ xrayContainers: !s.xrayContainers })),
  toggleShowGhostStatus: () =>
    set((s) => ({ showGhostStatus: !s.showGhostStatus })),
  openStorageModal: (storageModalTarget) =>
    set({
      storageModalTarget,
      popupTarget: storageModalTarget ? null : undefined,
    }),
  selectPlacement: (selectedPlacementId) =>
    set((s) => ({
      selectedPlacementId,
      siteCarSelected: selectedPlacementId ? false : s.siteCarSelected,
      popupTarget: selectedPlacementId ? s.popupTarget : null,
    })),
  selectSiteCar: (siteCarSelected) =>
    set({
      siteCarSelected,
      selectedPlacementId: siteCarSelected ? null : undefined,
      popupTarget: null,
    }),
  updateSiteCar: (patch) =>
    set((s) => {
      if (!s.activePreset) return s;
      const prev = s.activePreset.site_car ?? {};
      const fallbackVehicleId =
        prev.vehicle_id ??
        s.activePreset.vehicle_id ??
        s.vehicles[0]?.id ??
        null;
      const next: SiteCarConfig = {
        enabled: prev.enabled ?? false,
        vehicle_id: fallbackVehicleId,
        pos_x: prev.pos_x ?? -290,
        pos_z: prev.pos_z ?? -110,
        rot_y: prev.rot_y ?? 0,
        color: prev.color,
        hatch_open: prev.hatch_open ?? false,
        ...patch,
      };
      return {
        activePreset: {
          ...s.activePreset,
          site_car: next,
        },
        siteCarSelected: next.enabled ? s.siteCarSelected : false,
        isDirty: true,
      };
    }),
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
    const { gearCatalog, mode, placements, homeItems, activePreset } = get();
    const gear = gearCatalog.find((g) => g.id === gearId);
    if (!gear || !activePreset) return;

    // Enforce owned gear count limit (physical homeItems count or catalog owned_qty)
    const matchingHomeItems = homeItems.filter((h) => h.gear_id === gear.id);
    const ownedCount =
      matchingHomeItems.length > 0
        ? matchingHomeItems.length
        : Math.max(0, gear.owned_qty ?? 1);
    const existingSameMode = placements.filter((p) => p.mode === mode);
    const placedSameGear = existingSameMode.filter((p) => p.gear_id === gear.id);

    if (placedSameGear.length >= ownedCount) {
      get().showToast(
        `「${gear.name}」は所持数（${ownedCount}個）すべて配置済みです`
      );
      return;
    }

    // Link to an unused homeItem of the same gear if available
    const usedHomeIds = new Set(
      placedSameGear
        .map((p) =>
          typeof p.config?.homeItemId === 'string' ? p.config.homeItemId : null
        )
        .filter((x): x is string => Boolean(x))
    );
    const freeHomeItem = matchingHomeItems.find((h) => !usedHomeIds.has(h.id));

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

    const baseConfig: Record<string, unknown> =
      gear.shape_preset === 'shanty_r'
        ? { shantyPattern: 6, sideMesh: true }
        : {};
    if (freeHomeItem) {
      baseConfig.homeItemId = freeHomeItem.id;
    }

    const newPlacement: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode,
      parent_placement_id: parentPlacementId,
      label: freeHomeItem?.label || gear.name,
      pos_x: Math.round(pos_x),
      pos_y: Math.round(pos_y),
      pos_z: Math.round(pos_z),
      rot_y: 0,
      color_override: freeHomeItem?.color_override ?? null,
      is_lit: gear.is_light_source,
      config: baseConfig,
    };

    set({
      placements: [...placements, newPlacement],
      selectedPlacementId: newPlacement.id,
      siteCarSelected: false,
      isDirty: true,
    });
  },

  updatePlacement: (id, patch) =>
    set((s) => {
      const target = s.placements.find((p) => p.id === id);
      if (!target) return s;

      const gearById = new Map(s.gearCatalog.map((g) => [g.id, g]));
      const targetGear = gearById.get(target.gear_id);
      const isTentOnlyLocked =
        target.mode === 'setup' &&
        (targetGear?.shape_preset === 'shanty_r' ||
          targetGear?.category === 'tent');

      const nextTarget: Placement = { ...target, ...patch };
      if (isTentOnlyLocked) {
        nextTarget.pos_y = 0;
      } else if (nextTarget.pos_y < 0) {
        nextTarget.pos_y = 0;
      }

      const spatialChanged =
        nextTarget.pos_x !== target.pos_x ||
        nextTarget.pos_y !== target.pos_y ||
        nextTarget.pos_z !== target.pos_z ||
        nextTarget.rot_y !== target.rot_y;

      const riderPatches = new Map<string, Partial<Placement>>();

      if (spatialChanged) {
        const modeList = s.placements.filter((p) => p.mode === target.mode);
        const oldPoses = computePlacementWorldPoses(modeList);
        const oldBase = oldPoses.get(id);
        const boxes = buildPlacementWorldBoxes(
          modeList,
          oldPoses,
          gearById,
          target.mode
        );
        const descendants = getPlacementDescendantIds(id, modeList);
        const riders = findStackedRiders(id, boxes).filter(
          (r) => !descendants.has(r.id)
        );

        if (oldBase && riders.length > 0) {
          const nextModeList = modeList.map((p) =>
            p.id === id ? nextTarget : p
          );
          const newPoses = computePlacementWorldPoses(nextModeList);
          const newBase = newPoses.get(id);
          if (newBase) {
            const byId = new Map(modeList.map((p) => [p.id, p]));
            for (const r of riders) {
              const rPl = byId.get(r.id);
              const oldRiderPose = oldPoses.get(r.id);
              if (!rPl || !oldRiderPose) continue;
              const newRiderWorld = transformRiderWithBase(
                oldRiderPose,
                oldBase,
                newBase
              );
              const riderParentPose = rPl.parent_placement_id
                ? newPoses.get(rPl.parent_placement_id)
                : undefined;
              riderPatches.set(
                r.id,
                worldPoseToLocalPlacement(newRiderWorld, riderParentPose)
              );
            }
          }
        }
      }

      return {
        placements: s.placements.map((p) => {
          if (p.id === id) return nextTarget;
          const rp = riderPatches.get(p.id);
          return rp ? { ...p, ...rp } : p;
        }),
        isDirty: true,
      };
    }),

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

    // Remember current spot before removing from car/setup
    get().rememberPlacementSpot(pl.id);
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

  storePlacementToShelf: async (placementId, shelfId, tierIndex = 0) => {
    const { placements, homeItems, homeShelves, gearCatalog } = get();
    const pl = placements.find((p) => p.id === placementId);
    if (!pl) return;
    const gear = gearCatalog.find((g) => g.id === pl.gear_id);
    if (!gear) return;

    const shelf = shelfId
      ? homeShelves.find((s) => s.id === shelfId)
      : undefined;
    const clampedTier = shelf
      ? Math.max(0, Math.min(shelf.tiers - 1, tierIndex))
      : 0;
    const destY = shelf ? getShelfTierTopCm(shelf, clampedTier) : 0;

    // Remember current spot before removing from car/setup
    get().rememberPlacementSpot(pl.id);
    get().deletePlacement(pl.id);
    set({ popupTarget: null, selectedPlacementId: null });

    const linkedHomeId =
      typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
    const homeItem =
      (linkedHomeId && homeItems.find((h) => h.id === linkedHomeId)) ||
      homeItems.find((h) => h.gear_id === pl.gear_id);

    if (homeItem) {
      const nextHomeSpot = {
        shelf_id: shelf?.id ?? null,
        tier_index: clampedTier,
        parent_home_item_id: null,
        pos_x: shelf ? 0 : homeItem.pos_x,
        pos_y: destY,
        pos_z: shelf ? 0 : homeItem.pos_z,
        rot_y: 0,
      };
      await get().updateHomeItem(homeItem.id, {
        shelf_id: shelf?.id ?? null,
        parent_home_item_id: null,
        tier_index: clampedTier,
        display_state: 'packed',
        pos_x: nextHomeSpot.pos_x,
        pos_y: destY,
        pos_z: nextHomeSpot.pos_z,
        rot_y: 0,
        memory: { ...(homeItem.memory ?? {}), home: nextHomeSpot },
      });
    } else {
      await get().addHomeItem(gear.id, {
        shelfId: shelf?.id ?? null,
        tierIndex: clampedTier,
        displayState: 'packed',
        label: pl.label || gear.name,
      });
    }

    get().showToast(
      shelf
        ? `「${pl.label || gear.name}」を${shelf.name}（${clampedTier + 1}段目）へ収納しました`
        : `「${pl.label || gear.name}」を家の床スペースへ収納しました`
    );
  },

  storeSetupPlacementToCar: (placementId, containerPlacementId) => {
    const { placements, gearCatalog, activePreset } = get();
    const pl = placements.find((p) => p.id === placementId && p.mode === 'setup');
    if (!pl || !activePreset) return;
    const gear = gearCatalog.find((g) => g.id === pl.gear_id);
    if (!gear) return;

    // Remember campsite spot
    get().rememberPlacementSpot(pl.id);

    const linkedHomeId =
      typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
    const existingCar = placements.find(
      (p) =>
        p.mode === 'loading' &&
        ((linkedHomeId && p.config?.homeItemId === linkedHomeId) ||
          (!linkedHomeId && p.gear_id === pl.gear_id))
    );

    const containerPl = containerPlacementId
      ? placements.find((p) => p.id === containerPlacementId && p.mode === 'loading')
      : undefined;

    if (existingCar) {
      // Remove from setup and optionally reparent inside chosen car container
      const nextPlacements = placements
        .filter((p) => p.id !== pl.id)
        .map((p) => {
          if (p.parent_placement_id === pl.id) {
            return { ...p, parent_placement_id: null };
          }
          if (p.id === existingCar.id && containerPlacementId !== undefined) {
            return {
              ...p,
              parent_placement_id: containerPlacementId,
              pos_x: containerPlacementId ? 0 : p.pos_x,
              pos_y: containerPlacementId ? 4 : p.pos_y,
              pos_z: containerPlacementId ? 0 : p.pos_z,
            };
          }
          return p;
        });
      set({
        placements: nextPlacements,
        selectedPlacementId: null,
        popupTarget: null,
        isDirty: true,
      });
      if (containerPlacementId !== undefined) {
        get().rememberPlacementSpot(existingCar.id);
      }
      get().showToast(
        containerPl
          ? `「${pl.label || gear.name}」を車載「${containerPl.label}」へ収納しました`
          : `「${pl.label || gear.name}」を車載へ収納しました`
      );
      return;
    }

    // Create loading placement (either inside chosen container or direct on trunk floor)
    const loadingCount = placements.filter((p) => p.mode === 'loading').length;
    const offset = (loadingCount % 5) * 18 - 36;
    const newCarId = createUuid();
    const newCar: Placement = {
      id: newCarId,
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'loading',
      parent_placement_id: containerPlacementId ?? null,
      label: pl.label || gear.name,
      pos_x: containerPlacementId ? 0 : offset,
      pos_y: containerPlacementId ? 4 : 0,
      pos_z: 0,
      rot_y: 0,
      color_override: pl.color_override,
      is_lit: gear.is_light_source,
      config: linkedHomeId ? { homeItemId: linkedHomeId } : {},
    };

    const nextPlacements = [
      ...placements
        .filter((p) => p.id !== pl.id)
        .map((p) =>
          p.parent_placement_id === pl.id
            ? { ...p, parent_placement_id: null }
            : p
        ),
      newCar,
    ];
    set({
      placements: nextPlacements,
      selectedPlacementId: null,
      popupTarget: null,
      isDirty: true,
    });
    get().rememberPlacementSpot(newCarId);
    get().showToast(
      containerPl
        ? `「${pl.label || gear.name}」を車載「${containerPl.label}」へ収納しました`
        : `「${pl.label || gear.name}」を車載へ収納しました`
    );
  },

  movePlacementToLoadingZone: (placementId, zone) => {
    const { placements, activePreset, vehicles, gearCatalog } = get();
    const pl = placements.find((p) => p.id === placementId && p.mode === 'loading');
    if (!pl || !activePreset) return;
    const gear = gearCatalog.find((g) => g.id === pl.gear_id);
    const vehicle = activePreset.vehicle_id
      ? vehicles.find((v) => v.id === activePreset.vehicle_id)
      : undefined;
    const spec = getVehicleExtendedSpec(
      vehicle,
      activePreset.cargo_w_cm,
      activePreset.cargo_h_cm
    );

    const cargoW = activePreset.cargo_w_cm;
    const cargoD = activePreset.cargo_d_cm;
    const sameZoneCount = placements.filter(
      (p) => p.mode === 'loading' && p.id !== pl.id && !p.parent_placement_id
    ).length;
    const stagger = ((sameZoneCount % 4) - 1.5) * 28;

    let targetX = 0;
    let targetZ = 0;
    let zoneName = '荷室';

    if (zone === 'trunk') {
      targetX = Math.round(Math.max(-cargoW / 2 + 20, Math.min(cargoW / 2 - 20, stagger * 0.6)));
      targetZ = 0;
      zoneName = '荷室（ラゲッジ）';
    } else if (zone === 'rear_seat') {
      targetX = Math.round(
        Math.max(-spec.rearSeatW / 2 + 20, Math.min(spec.rearSeatW / 2 - 20, stagger * 0.7))
      );
      targetZ = Math.round(-cargoD / 2 - spec.rearSeatD / 2);
      zoneName = '後部座席';
    } else {
      // Outside staging area right beside/behind the car
      targetX = Math.round(cargoW / 2 + 65 + (sameZoneCount % 2) * 35);
      targetZ = Math.round(((sameZoneCount % 4) - 1.5) * 48);
      zoneName = '車外（検討エリア）';
    }

    // Detach from any container if moving to a different zone directly
    if (pl.parent_placement_id) {
      get().reparentPlacement(pl.id, null);
    }
    get().updatePlacement(pl.id, { pos_x: targetX, pos_y: 0, pos_z: targetZ });
    get().showToast(`「${pl.label || gear?.name || 'ギア'}」を${zoneName}へ移動しました`);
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

  rotatePlacementBy: (id, deltaDeg) => {
    const target = get().placements.find((p) => p.id === id);
    if (!target) return;
    const nextDeg = Math.round(normalizeAngleDeg(target.rot_y + deltaDeg));
    get().updatePlacement(id, { rot_y: nextDeg });
  },

  setPlacementVerticalOrientation: (id, orientation) => {
    const { placements, gearCatalog, activePreset, vehicles } = get();
    const target = placements.find((p) => p.id === id && p.mode === 'loading');
    if (!target) return;
    const gear = gearCatalog.find((g) => g.id === target.gear_id);
    if (!gear) return;

    const oldDims = getTiltedDimsCm(
      gear.packed_w_cm,
      gear.packed_d_cm,
      gear.packed_h_cm,
      target.config
    );
    const nextRotX = orientation === 'stand_depth' ? 90 : 0;
    const nextRotZ = orientation === 'stand_width' ? 90 : 0;
    const nextConfig: Record<string, unknown> = {
      ...(target.config ?? {}),
      rot_x: nextRotX,
      rot_z: nextRotZ,
    };
    const newDims = getTiltedDimsCm(
      gear.packed_w_cm,
      gear.packed_d_cm,
      gear.packed_h_cm,
      nextConfig
    );

    const gearById = new Map(gearCatalog.map((g) => [g.id, g]));
    const loadingList = placements.filter((p) => p.mode === 'loading');
    const poses = computePlacementWorldPoses(loadingList);
    const boxes = buildPlacementWorldBoxes(loadingList, poses, gearById, 'loading');
    const descendants = getPlacementDescendantIds(id, loadingList);
    const riders = findStackedRiders(id, boxes).filter((r) => !descendants.has(r.id));
    const dh = newDims.h - oldDims.h;
    const riderIds = new Set(riders.map((r) => r.id));

    set((s) => ({
      placements: s.placements.map((p) => {
        if (p.id === id) return { ...p, config: nextConfig };
        if (riderIds.has(p.id)) {
          return { ...p, pos_y: Math.max(0, Math.round((p.pos_y + dh) * 2) / 2) };
        }
        return p;
      }),
      isDirty: true,
    }));

    if (activePreset && !target.parent_placement_id) {
      const v = activePreset.vehicle_id
        ? vehicles.find((x) => x.id === activePreset.vehicle_id)
        : undefined;
      const spec = getVehicleExtendedSpec(
        v,
        activePreset.cargo_w_cm,
        activePreset.cargo_h_cm
      );
      const ceiling = getLoadingCeilingCm(
        target.pos_x,
        target.pos_z,
        activePreset.cargo_w_cm,
        activePreset.cargo_d_cm,
        activePreset.cargo_h_cm,
        spec.rearSeatW,
        spec.rearSeatD,
        spec.rearSeatH
      );
      if (target.pos_y + newDims.h > ceiling + 0.5) {
        get().showToast(
          `縦置き（高さ ${newDims.h}cm）が天井 ${ceiling}cm を超えています。後部座席や車外へ移動できます`
        );
      }
    }
  },

  cyclePlacementVerticalOrientation: (id) => {
    const target = get().placements.find((p) => p.id === id && p.mode === 'loading');
    if (!target) return;
    const curr = getVerticalOrientation(target.config);
    const next: VerticalOrientation =
      curr === 'flat'
        ? 'stand_depth'
        : curr === 'stand_depth'
          ? 'stand_width'
          : 'flat';
    get().setPlacementVerticalOrientation(id, next);
  },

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
    get().rememberPlacementSpot(id);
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

    const parentHomeItemId = opts?.parentHomeItemId ?? null;
    const shelfId = parentHomeItemId
      ? null
      : opts?.shelfId !== undefined
        ? opts.shelfId
        : homeShelves[0]?.id ?? null;
    const shelf = shelfId
      ? homeShelves.find((s) => s.id === shelfId)
      : undefined;
    const tierIndex = opts?.tierIndex ?? 0;
    const displayState: DisplayState =
      opts?.displayState ?? (parentHomeItemId || shelf ? 'packed' : 'deployed');

    const sameSpotCount = homeItems.filter(
      (i) => i.shelf_id === (shelf?.id ?? null) && i.tier_index === tierIndex
    ).length;

    const existingSameGear = homeItems.filter((i) => i.gear_id === gear.id).length;
    const defaultLabel =
      opts?.label ??
      (existingSameGear > 0 ? `${gear.name} #${existingSameGear + 1}` : gear.name);

    const input: HomeItemInput = {
      gear_id: gear.id,
      shelf_id: shelf?.id ?? null,
      parent_home_item_id: parentHomeItemId,
      tier_index: shelf ? Math.min(tierIndex, shelf.tiers - 1) : 0,
      label: defaultLabel,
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
      memory: {},
    };

    try {
      const created = await api.createHomeItem(input);
      set((s) => ({
        homeItems: [...s.homeItems, created],
        selectedHomeItemId: created.id,
        selectedHomeShelfId: null,
      }));
      get().showToast(
        parentHomeItemId
          ? `「${defaultLabel}」を収納の中に追加しました`
          : shelf
            ? `「${defaultLabel}」を${shelf.name}に収納しました`
            : `「${defaultLabel}」を展示スペースに配置しました`
      );
    } catch (err) {
      set({
        errorMessage:
          err instanceof Error ? err.message : '収納アイテムの追加に失敗しました',
      });
    }
  },

  duplicateHomeItem: async (homeItemId) => {
    const item = get().homeItems.find((i) => i.id === homeItemId);
    if (!item) return;
    await get().addHomeItem(item.gear_id, {
      shelfId: item.shelf_id,
      parentHomeItemId: item.parent_home_item_id ?? null,
      tierIndex: item.tier_index,
      displayState: item.display_state,
    });
  },

  reparentHomeItem: async (homeItemId, newParentHomeItemId) => {
    const { homeItems, homeShelves } = get();
    if (homeItemId === newParentHomeItemId) return;

    // Cycle check
    if (newParentHomeItemId) {
      let cur = homeItems.find((i) => i.id === newParentHomeItemId);
      const seen = new Set<string>();
      while (cur && cur.parent_home_item_id) {
        if (cur.parent_home_item_id === homeItemId) {
          get().showToast('循環参照になるため、子収納の中には入れられません');
          return;
        }
        if (seen.has(cur.id)) break;
        seen.add(cur.id);
        cur = homeItems.find((i) => i.id === cur!.parent_home_item_id);
      }
    }

    const item = homeItems.find((i) => i.id === homeItemId);
    if (!item) return;

    if (newParentHomeItemId) {
      const parent = homeItems.find((i) => i.id === newParentHomeItemId);
      const nextMemory: GearSpotMemory = {
        ...(item.memory ?? {}),
        home: {
          shelf_id: null,
          tier_index: 0,
          parent_home_item_id: newParentHomeItemId,
          pos_x: 0,
          pos_y: 0,
          pos_z: 0,
          rot_y: 0,
        },
      };
      await get().updateHomeItem(homeItemId, {
        parent_home_item_id: newParentHomeItemId,
        shelf_id: null,
        display_state: 'packed',
        pos_x: 0,
        pos_y: 0,
        pos_z: 0,
        memory: nextMemory,
      });
      get().showToast(
        `「${item.label}」を「${parent?.label ?? '収納'}」の中に入れました`
      );
    } else {
      const defaultShelf = homeShelves[0];
      await get().updateHomeItem(homeItemId, {
        parent_home_item_id: null,
        shelf_id: defaultShelf?.id ?? null,
        tier_index: 0,
        pos_x: 0,
        pos_y: defaultShelf ? getShelfTierTopCm(defaultShelf, 0) : 0,
        pos_z: defaultShelf ? 0 : 45,
      });
      get().showToast(`「${item.label}」を収納から外に出しました`);
    }
  },

  rememberPlacementSpot: (placementId) => {
    const { placements, homeItems } = get();
    const pl = placements.find((p) => p.id === placementId);
    if (!pl) return;

    const linkedHomeId =
      typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
    const homeItem = linkedHomeId
      ? homeItems.find((h) => h.id === linkedHomeId)
      : undefined;
    if (!homeItem) return;

    const parentPl = pl.parent_placement_id
      ? placements.find((p) => p.id === pl.parent_placement_id)
      : undefined;
    const parentHomeId =
      parentPl && typeof parentPl.config?.homeItemId === 'string'
        ? parentPl.config.homeItemId
        : null;

    const spot = {
      parent_home_item_id: parentHomeId,
      pos_x: pl.pos_x,
      pos_y: pl.pos_y,
      pos_z: pl.pos_z,
      rot_y: pl.rot_y,
    };

    const nextMemory: GearSpotMemory = {
      ...(homeItem.memory ?? {}),
      ...(pl.mode === 'loading' ? { car: spot } : { camp: spot }),
    };

    void get().updateHomeItem(homeItem.id, { memory: nextMemory });
  },

  updateHomeItem: async (id, patch) => {
    const state = get();
    const current = state.homeItems.find((it) => it.id === id);
    if (!current) return;

    const nextItem: HomeItem = { ...current, ...patch };
    const spatialChanged =
      nextItem.pos_x !== current.pos_x ||
      nextItem.pos_y !== current.pos_y ||
      nextItem.pos_z !== current.pos_z ||
      nextItem.rot_y !== current.rot_y ||
      nextItem.shelf_id !== current.shelf_id ||
      nextItem.tier_index !== current.tier_index;

    const updates: { id: string; patch: Partial<HomeItemInput> }[] = [
      { id, patch },
    ];

    if (spatialChanged && patch.display_state === undefined) {
      const shelfById = new Map(state.homeShelves.map((sh) => [sh.id, sh]));
      const gearById = new Map(state.gearCatalog.map((g) => [g.id, g]));
      const origShelfId =
        current.shelf_id && shelfById.has(current.shelf_id)
          ? current.shelf_id
          : null;
      const destShelfId =
        nextItem.shelf_id && shelfById.has(nextItem.shelf_id)
          ? nextItem.shelf_id
          : null;
      const origShelf = origShelfId ? shelfById.get(origShelfId) : undefined;
      const destShelf = destShelfId ? shelfById.get(destShelfId) : undefined;

      const origBoxes = buildHomeSpaceBoxes(
        state.homeItems,
        origShelfId,
        current.tier_index,
        shelfById,
        gearById
      );
      const riders = findStackedRiders(id, origBoxes);

      if (riders.length > 0) {
        const origBaseY = origShelf
          ? Math.max(getShelfTierTopCm(origShelf, current.tier_index), current.pos_y)
          : Math.max(0, current.pos_y);
        const destFloorY = destShelf
          ? getShelfTierTopCm(destShelf, nextItem.tier_index)
          : 0;
        const destBaseY = Math.max(destFloorY, nextItem.pos_y);

        const oldBase = {
          x: current.pos_x,
          y: origBaseY,
          z: current.pos_z,
          rotY: current.rot_y,
        };
        const newBase = {
          x: nextItem.pos_x,
          y: destBaseY,
          z: nextItem.pos_z,
          rotY: nextItem.rot_y,
        };

        for (const r of riders) {
          const transformed = transformRiderWithBase(
            { x: r.x, y: r.y, z: r.z, rotY: r.rotY },
            oldBase,
            newBase
          );
          updates.push({
            id: r.id,
            patch: {
              shelf_id: destShelfId,
              tier_index: destShelfId ? nextItem.tier_index : 0,
              pos_x: transformed.x,
              pos_y: Math.max(destFloorY, transformed.y),
              pos_z: transformed.z,
              rot_y: Math.round(transformed.rotY),
            },
          });
        }
      }
    }

    if (updates.length > 1) {
      await get().batchUpdateHomeItems(updates, true);
      return;
    }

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

    // Collect nested home descendants so moving a container moves its contents together!
    const collectHomeDescendants = (rootId: string): HomeItem[] => {
      const res: HomeItem[] = [];
      const queue = [rootId];
      const seen = new Set<string>([rootId]);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const h of homeItems) {
          if (h.parent_home_item_id === cur && !seen.has(h.id)) {
            seen.add(h.id);
            res.push(h);
            queue.push(h.id);
          }
        }
      }
      return res;
    };

    if (existingLoadingId) {
      // Remember current car spot before returning to House!
      get().rememberPlacementSpot(existingLoadingId);
      const desc = collectHomeDescendants(homeItemId);
      const removeIds = new Set<string>([existingLoadingId]);
      for (const d of desc) {
        const lid = loadedMap.get(d.id);
        if (lid) {
          get().rememberPlacementSpot(lid);
          removeIds.add(lid);
        }
      }

      const nextPlacements = placements
        .filter((p) => !removeIds.has(p.id))
        .map((p) =>
          p.parent_placement_id && removeIds.has(p.parent_placement_id)
            ? { ...p, parent_placement_id: null }
            : p
        );
      set({ placements: nextPlacements, isDirty: true });
      get().showToast(
        desc.length > 0
          ? `「${item.label}」と中身(${desc.length}個)を車載から家に戻しました`
          : `「${item.label || gear.name}」を車載から家に戻しました`
      );
      return;
    }

    // Bring out to car -> restore remembered car spot if available!
    const existingLoading = placements.filter((p) => p.mode === 'loading');
    const offset = (existingLoading.length % 5) * 18 - 36;
    const memCar = item.memory?.car;

    // Resolve remembered parent container in car if it's loaded
    let resolvedParentLoadingId = opts?.loadingParentId ?? null;
    if (!resolvedParentLoadingId && memCar?.parent_home_item_id) {
      resolvedParentLoadingId = loadedMap.get(memCar.parent_home_item_id) ?? null;
    } else if (!resolvedParentLoadingId && item.parent_home_item_id) {
      resolvedParentLoadingId = loadedMap.get(item.parent_home_item_id) ?? null;
    }

    const rootLoadingId = createUuid();
    const newLoading: Placement = {
      id: rootLoadingId,
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'loading',
      parent_placement_id: resolvedParentLoadingId,
      label: item.label || gear.name,
      pos_x: memCar ? memCar.pos_x : resolvedParentLoadingId ? 0 : offset,
      pos_y: memCar ? memCar.pos_y : resolvedParentLoadingId ? 4 : 0,
      pos_z: memCar ? memCar.pos_z : 0,
      rot_y: memCar ? memCar.rot_y : 0,
      color_override: item.color_override,
      is_lit: gear.is_light_source,
      config: { homeItemId: item.id },
    };

    const additions: Placement[] = [newLoading];
    const homeToNewLoadingId = new Map<string, string>([[item.id, rootLoadingId]]);

    // Also load any nested children inside this container!
    const desc = collectHomeDescendants(homeItemId);
    for (const child of desc) {
      if (loadedMap.has(child.id)) continue;
      const cg = gearCatalog.find((g) => g.id === child.gear_id);
      if (!cg) continue;
      const childLoadingId = createUuid();
      homeToNewLoadingId.set(child.id, childLoadingId);
      const pLoadingId =
        (child.parent_home_item_id &&
          (homeToNewLoadingId.get(child.parent_home_item_id) ??
            loadedMap.get(child.parent_home_item_id))) ||
        rootLoadingId;
      additions.push({
        id: childLoadingId,
        preset_id: activePreset.id,
        gear_id: cg.id,
        mode: 'loading',
        parent_placement_id: pLoadingId,
        label: child.label || cg.name,
        pos_x: 0,
        pos_y: 4,
        pos_z: 0,
        rot_y: 0,
        color_override: child.color_override,
        is_lit: cg.is_light_source,
        config: { homeItemId: child.id },
      });
    }

    if (opts?.alsoSetup) {
      const memCamp = item.memory?.camp;
      const deployedMap = computeDeployedHomeItemMap(homeItems, placements);
      const campParentId = memCamp?.parent_home_item_id
        ? deployedMap.get(memCamp.parent_home_item_id) ?? null
        : null;
      const existingSetup = placements.filter((p) => p.mode === 'setup');
      const setupOffset = (existingSetup.length % 5) * 35 - 70;
      additions.push({
        id: createUuid(),
        preset_id: activePreset.id,
        gear_id: gear.id,
        mode: 'setup',
        parent_placement_id: campParentId,
        label: item.label || gear.name,
        pos_x: memCamp ? memCamp.pos_x : setupOffset,
        pos_y: memCamp ? memCamp.pos_y : 0,
        pos_z: memCamp ? memCamp.pos_z : 140,
        rot_y: memCamp ? memCamp.rot_y : 0,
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
      desc.length > 0
        ? `「${item.label}」と中身(${desc.length}個)を車載へ積み込みました`
        : memCar
          ? `「${item.label || gear.name}」を前回の車載位置へ復元しました`
          : `「${item.label || gear.name}」を車載へ持ち出しました`
    );
  },

  toggleHomeItemDeployToCamp: (homeItemId) => {
    const { homeItems, placements, gearCatalog, activePreset } = get();
    const item = homeItems.find((i) => i.id === homeItemId);
    if (!item || !activePreset) return;
    const gear = gearCatalog.find((g) => g.id === item.gear_id);
    if (!gear) return;

    const deployedMap = computeDeployedHomeItemMap(homeItems, placements);
    const existingSetupId = deployedMap.get(homeItemId);

    if (existingSetupId) {
      // Remember camp spot before packing away!
      get().rememberPlacementSpot(existingSetupId);
      get().deletePlacement(existingSetupId);
      get().showToast(`「${item.label || gear.name}」をキャンプ場から片付けました`);
      return;
    }

    // Deploy to camp restoring remembered memory.camp spot!
    const memCamp = item.memory?.camp;
    const campParentId = memCamp?.parent_home_item_id
      ? deployedMap.get(memCamp.parent_home_item_id) ?? null
      : null;
    const existingSetup = placements.filter((p) => p.mode === 'setup');
    const setupOffset = (existingSetup.length % 5) * 35 - 70;

    const newSetup: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'setup',
      parent_placement_id: campParentId,
      label: item.label || gear.name,
      pos_x: memCamp ? memCamp.pos_x : setupOffset,
      pos_y: memCamp ? memCamp.pos_y : 0,
      pos_z: memCamp ? memCamp.pos_z : 140,
      rot_y: memCamp ? memCamp.rot_y : 0,
      color_override: item.color_override,
      is_lit: gear.is_light_source,
      config:
        gear.shape_preset === 'shanty_r'
          ? { shantyPattern: 6, sideMesh: true, homeItemId: item.id }
          : { homeItemId: item.id },
    };

    set({
      placements: [...placements, newSetup],
      isDirty: true,
    });
    get().showToast(
      memCamp
        ? `「${item.label || gear.name}」を前回のキャンプ場位置へ展開しました`
        : `「${item.label || gear.name}」をキャンプ場へ展開しました`
    );
  },

  toggleLoadingPlacementDeployToCamp: (loadingPlacementId) => {
    const { placements, homeItems, gearCatalog, activePreset } = get();
    const loadingPl = placements.find(
      (p) => p.id === loadingPlacementId && p.mode === 'loading'
    );
    if (!loadingPl || !activePreset) return;

    const deployedLoadingMap = computeDeployedLoadingMap(placements);
    const existingSetupId = deployedLoadingMap.get(loadingPlacementId);
    if (existingSetupId) {
      get().rememberPlacementSpot(existingSetupId);
      get().deletePlacement(existingSetupId);
      get().showToast(`「${loadingPl.label}」を車載へ片付けました`);
      return;
    }

    const linkedHomeId =
      typeof loadingPl.config?.homeItemId === 'string'
        ? loadingPl.config.homeItemId
        : null;
    if (linkedHomeId && homeItems.some((h) => h.id === linkedHomeId)) {
      get().toggleHomeItemDeployToCamp(linkedHomeId);
      return;
    }

    const gear = gearCatalog.find((g) => g.id === loadingPl.gear_id);
    if (!gear) return;
    const existingSetup = placements.filter((p) => p.mode === 'setup');
    const setupOffset = (existingSetup.length % 5) * 35 - 70;
    const newSetup: Placement = {
      id: createUuid(),
      preset_id: activePreset.id,
      gear_id: gear.id,
      mode: 'setup',
      parent_placement_id: null,
      label: loadingPl.label || gear.name,
      pos_x: setupOffset,
      pos_y: 0,
      pos_z: 140,
      rot_y: 0,
      color_override: loadingPl.color_override,
      is_lit: gear.is_light_source,
      config:
        gear.shape_preset === 'shanty_r'
          ? { shantyPattern: 6, sideMesh: true }
          : {},
    };
    set({
      placements: [...placements, newSetup],
      isDirty: true,
    });
    get().showToast(`「${newSetup.label}」をキャンプ場へ展開しました`);
  },

  moveHomeItemToFloorDisplay: async (homeItemId) => {
    const item = get().homeItems.find((i) => i.id === homeItemId);
    if (!item) return;
    // Remember previous shelf/container destination so 1-click 「収納」 returns right back!
    const prevHomeMemory =
      item.shelf_id || item.parent_home_item_id
        ? {
            shelf_id: item.shelf_id,
            tier_index: item.tier_index,
            parent_home_item_id: item.parent_home_item_id ?? null,
            pos_x: item.pos_x,
            pos_y: item.pos_y,
            pos_z: item.pos_z,
            rot_y: item.rot_y,
          }
        : item.memory?.home;
    await get().updateHomeItem(homeItemId, {
      shelf_id: null,
      parent_home_item_id: null,
      tier_index: 0,
      display_state: 'deployed',
      pos_x: 0,
      pos_y: 0,
      pos_z: 45,
      rot_y: 0,
      ...(prevHomeMemory
        ? { memory: { ...(item.memory ?? {}), home: prevHomeMemory } }
        : {}),
    });
    get().showToast(`「${item.label}」を棚から取り出して展開展示しました`);
  },

  moveHomeItemToShelf: async (homeItemId, shelfId, tierIndex) => {
    const shelf = get().homeShelves.find((s) => s.id === shelfId);
    const item = get().homeItems.find((i) => i.id === homeItemId);
    if (!shelf || !item) return;
    const clampedTier = Math.max(0, Math.min(shelf.tiers - 1, tierIndex));
    const shelfY = getShelfTierTopCm(shelf, clampedTier);
    const homeSpot = {
      shelf_id: shelf.id,
      tier_index: clampedTier,
      parent_home_item_id: null,
      pos_x: 0,
      pos_y: shelfY,
      pos_z: 0,
      rot_y: 0,
    };
    await get().updateHomeItem(homeItemId, {
      shelf_id: shelf.id,
      parent_home_item_id: null,
      tier_index: clampedTier,
      display_state: 'packed',
      pos_x: 0,
      pos_y: shelfY,
      pos_z: 0,
      rot_y: 0,
      memory: { ...(item.memory ?? {}), home: homeSpot },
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
        // Automatically register 1 owned instance in the House so every gear lives in Home Storage
        await get().addHomeItem(created.id, { displayState: 'packed' });
        get().showToast(`ギア「${created.name}」を登録し、家の収納に追加しました`);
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
  };
});
