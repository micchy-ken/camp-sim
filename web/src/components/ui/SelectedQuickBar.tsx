import { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  RotateCw,
  Archive,
  Info,
  X,
  Package,
  Layers,
  Car,
  Home,
  FlipVertical2,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  canTierContain,
  getShelfTierTopCm,
  type HomeItem,
  type Placement,
} from '../../types';
import { getVerticalOrientation } from '../../utils/placementPhysics';
import {
  LOADING_ZONE_LABELS,
  classifyLoadingZone,
  getVehicleExtendedSpec,
} from '../../utils/vehicleSpecs';

export function SelectedQuickBar() {
  const {
    viewMode,
    mode,
    mobileDrawer,
    activePreset,
    vehicles,
    gearCatalog,
    placements,
    homeShelves,
    homeItems,
    selectedPlacementId,
    siteCarSelected,
    selectedHomeItemId,
    popupTarget,
    storageModalTarget,
    tapPlaceTarget,
    openPopup,
    selectPlacement,
    selectSiteCar,
    updateSiteCar,
    selectHomeItem,
    rotatePlacementBy,
    cyclePlacementVerticalOrientation,
    reparentPlacement,
    storePlacementToWarehouse,
    storePlacementToShelf,
    storeSetupPlacementToCar,
    updateHomeItem,
    reparentHomeItem,
    moveHomeItemToShelf,
    showToast,
  } = useCampStore();

  const [pickerOpen, setPickerOpen] = useState(false);

  // Close destination picker whenever selection or mode changes
  useEffect(() => {
    setPickerOpen(false);
  }, [selectedPlacementId, selectedHomeItemId, viewMode, mode]);

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const shelfById = useMemo(
    () => new Map(homeShelves.map((s) => [s.id, s])),
    [homeShelves]
  );

  // Hide when in gearList, or when detail popup / storage modal / tap-place / mobile drawer is active
  if (
    viewMode === 'gearList' ||
    popupTarget ||
    storageModalTarget ||
    tapPlaceTarget ||
    mobileDrawer !== 'none'
  ) {
    return null;
  }

  // =========================================================================
  // CASE 1: HOME STORAGE (家)
  // =========================================================================
  if (viewMode === 'storage') {
    if (!selectedHomeItemId) return null;
    const item = homeItems.find((i) => i.id === selectedHomeItemId);
    if (!item) return null;
    const gear = gearById.get(item.gear_id);
    if (!gear) return null;

    const currentShelf = item.shelf_id ? shelfById.get(item.shelf_id) : undefined;
    const memHome = item.memory?.home;
    const memParent =
      memHome?.parent_home_item_id &&
      homeItems.find((h) => h.id === memHome.parent_home_item_id);
    const memShelf = memHome?.shelf_id ? shelfById.get(memHome.shelf_id) : undefined;

    // Determine whether a 1-click storage destination is already known
    let directDestinationLabel: string | null = null;
    if (currentShelf && item.display_state === 'deployed') {
      directDestinationLabel = `${currentShelf.name} ${item.tier_index + 1}段目（収納状態）`;
    } else if (!currentShelf && memParent) {
      directDestinationLabel = `${memParent.label} の中`;
    } else if (!currentShelf && memShelf) {
      directDestinationLabel = `${memShelf.name} ${memHome!.tier_index + 1}段目`;
    }

    const handleRotate = (delta: number) => {
      let deg = (item.rot_y + delta) % 360;
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      void updateHomeItem(item.id, { rot_y: Math.round(deg) });
    };

    const handleStoreClick = async () => {
      // 1) Deployed right on a shelf -> fold to packed
      if (currentShelf && item.display_state === 'deployed') {
        await updateHomeItem(item.id, { display_state: 'packed' });
        showToast(`「${item.label || gear.name}」を収納状態にしました`);
        return;
      }
      // 2) On the floor with remembered container -> stow directly into container
      if (!currentShelf && memParent) {
        await reparentHomeItem(item.id, memParent.id);
        selectHomeItem(null);
        return;
      }
      // 3) On the floor with remembered shelf -> stow directly back to shelf
      if (!currentShelf && memShelf && memHome) {
        const clampedTier = Math.max(
          0,
          Math.min(memShelf.tiers - 1, memHome.tier_index)
        );
        const shelfY = getShelfTierTopCm(memShelf, clampedTier);
        await updateHomeItem(item.id, {
          shelf_id: memShelf.id,
          parent_home_item_id: null,
          tier_index: clampedTier,
          display_state: 'packed',
          pos_x: memHome.pos_x,
          pos_y: Math.max(shelfY, memHome.pos_y),
          pos_z: memHome.pos_z,
          rot_y: memHome.rot_y,
        });
        showToast(
          `「${item.label || gear.name}」を${memShelf.name}（${clampedTier + 1}段目）へ収納しました`
        );
        return;
      }
      // 4) Destination undecided (or already packed on shelf and user wants to pick a container/shelf)
      setPickerOpen((prev) => !prev);
    };

    // Compatible home containers for picker
    const containerCandidates = homeItems.filter((cand) => {
      if (cand.id === item.id) return false;
      const cg = gearById.get(cand.gear_id);
      return canTierContain(cg, gear, 'home');
    });

    return (
      <div className="quick-bar-anchor">
        {pickerOpen && (
          <div className="dest-picker-card" role="dialog" aria-label="収納先を選択">
            <div className="dest-picker-header">
              <span>「{item.label || gear.name}」の収納先を選択</span>
              <button
                className="icon-btn"
                onClick={() => setPickerOpen(false)}
                title="閉じる"
              >
                <X size={14} />
              </button>
            </div>

            {containerCandidates.length > 0 && (
              <div className="dest-picker-section">
                <div className="dest-picker-label">
                  <Package size={12} /> コンテナ・収納袋に入れる
                </div>
                <div className="dest-picker-list">
                  {containerCandidates.map((c) => (
                    <button
                      key={c.id}
                      className="btn btn-xs dest-picker-item"
                      onClick={async () => {
                        await reparentHomeItem(item.id, c.id);
                        setPickerOpen(false);
                        selectHomeItem(null);
                      }}
                    >
                      <span
                        className="color-dot"
                        style={{
                          backgroundColor:
                            c.color_override || gearById.get(c.gear_id)?.color || '#888',
                        }}
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {homeShelves.length > 0 && (
              <div className="dest-picker-section">
                <div className="dest-picker-label">
                  <Layers size={12} /> 棚に収納する
                </div>
                <div className="dest-picker-shelves">
                  {homeShelves.map((sh) => (
                    <div key={sh.id} className="dest-picker-shelf-row">
                      <span className="dest-picker-shelf-name">{sh.name}</span>
                      <div className="dest-picker-tiers">
                        {Array.from({ length: sh.tiers }).map((_, idx) => (
                          <button
                            key={idx}
                            className={`btn btn-xs ${
                              item.shelf_id === sh.id &&
                              item.tier_index === idx &&
                              item.display_state === 'packed'
                                ? 'btn-active'
                                : ''
                            }`}
                            onClick={async () => {
                              await moveHomeItemToShelf(item.id, sh.id, idx);
                              setPickerOpen(false);
                            }}
                          >
                            {idx + 1}段
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="selected-quick-bar" role="toolbar" aria-label="選択ギア操作">
          <div className="quick-bar-info">
            <span
              className="color-dot"
              style={{ backgroundColor: item.color_override || gear.color }}
            />
            <span className="quick-bar-name">{item.label || gear.name}</span>
            <span className="quick-bar-angle">{Math.round(item.rot_y)}°</span>
          </div>

          <div className="quick-bar-actions">
            <div className="quick-bar-rot-group" aria-label="回転">
              <button
                className="btn btn-xs quick-bar-btn"
                onClick={() => handleRotate(-45)}
                title="左へ45°回転"
              >
                <RotateCcw size={13} />
                <span>-45°</span>
              </button>
              <button
                className="btn btn-xs quick-bar-btn"
                onClick={() => handleRotate(45)}
                title="右へ45°回転"
              >
                <RotateCw size={13} />
                <span>+45°</span>
              </button>
            </div>

            <button
              className={`btn btn-xs quick-bar-btn ${
                directDestinationLabel ? 'btn-amber' : 'btn-active'
              }`}
              onClick={handleStoreClick}
              title={
                directDestinationLabel
                  ? `ワンタップ収納: ${directDestinationLabel}`
                  : '収納先を選んで収納'
              }
            >
              <Archive size={13} />
              <span>{directDestinationLabel ? '収納' : '収納先'}</span>
            </button>

            <button
              className="btn btn-xs btn-primary quick-bar-btn"
              onClick={() => {
                setPickerOpen(false);
                openPopup({ kind: 'homeItem', id: item.id });
              }}
              title="詳細・スペック・編集を開く"
            >
              <Info size={13} />
              <span>詳細</span>
            </button>

            <button
              className="icon-btn quick-bar-close"
              onClick={() => {
                setPickerOpen(false);
                selectHomeItem(null);
              }}
              title="選択解除"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CASE 1B: CAMPSITE PARKED CAR SELECTED (10m×10m サイト上の車)
  // =========================================================================
  if (viewMode === 'setup' && siteCarSelected && activePreset?.site_car?.enabled) {
    const rawCar = activePreset.site_car;
    const carVehicleId =
      rawCar.vehicle_id ?? activePreset.vehicle_id ?? vehicles[0]?.id ?? null;
    const carVehicle = carVehicleId
      ? vehicles.find((v) => v.id === carVehicleId)
      : undefined;
    const carSpec = getVehicleExtendedSpec(
      carVehicle,
      activePreset.cargo_w_cm,
      activePreset.cargo_h_cm
    );
    const rotY = rawCar.rot_y ?? 0;

    const rotateSiteCar = (delta: number) => {
      let deg = (rotY + delta) % 360;
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      updateSiteCar({ rot_y: Math.round(deg) });
    };

    return (
      <div className="quick-bar-anchor">
        <div className="selected-quick-bar" role="toolbar" aria-label="サイト車両操作">
          <div className="quick-bar-info">
            <Car size={14} style={{ color: '#fbbf24', flexShrink: 0 }} />
            <span className="quick-bar-name">{carSpec.displayName}</span>
            <span className="quick-bar-angle">{Math.round(rotY)}°</span>
          </div>

          <div className="quick-bar-actions">
            {vehicles.slice(0, 3).map((v) => {
              const vSpec = getVehicleExtendedSpec(v);
              return (
                <button
                  key={v.id}
                  className={`btn btn-xs quick-bar-btn ${
                    carVehicleId === v.id ? 'btn-active' : ''
                  }`}
                  onClick={() =>
                    updateSiteCar({
                      vehicle_id: v.id,
                      color: vSpec.defaultColor,
                    })
                  }
                >
                  {v.name}
                </button>
              );
            })}

            <div className="quick-bar-rot-group" aria-label="回転">
              <button
                className="btn btn-xs quick-bar-btn"
                onClick={() => rotateSiteCar(-45)}
                title="左へ45°回転"
              >
                <RotateCcw size={13} />
              </button>
              <button
                className="btn btn-xs quick-bar-btn"
                onClick={() => rotateSiteCar(45)}
                title="右へ45°回転"
              >
                <RotateCw size={13} />
              </button>
            </div>

            <button
              className={`btn btn-xs quick-bar-btn ${
                rawCar.hatch_open ? 'btn-amber' : ''
              }`}
              onClick={() => updateSiteCar({ hatch_open: !rawCar.hatch_open })}
              title="リアゲートの開閉を切替"
            >
              ゲート:{rawCar.hatch_open ? '開' : '閉'}
            </button>

            <button
              className="btn btn-xs btn-danger quick-bar-btn"
              onClick={() => updateSiteCar({ enabled: false })}
              title="サイトから車を非表示にする"
            >
              撤収
            </button>

            <button
              className="icon-btn quick-bar-close"
              onClick={() => selectSiteCar(false)}
              title="選択解除"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CASE 2: CAR LOADING (車) & CAMPSITE SETUP (キャンプ場)
  // =========================================================================
  if (!selectedPlacementId) return null;
  const pl = placements.find((p) => p.id === selectedPlacementId && p.mode === mode);
  if (!pl) return null;
  const gear = gearById.get(pl.gear_id);
  if (!gear) return null;

  const loadingPlacements = placements.filter((p) => p.mode === 'loading');
  const activeVehicle = activePreset?.vehicle_id
    ? vehicles.find((v) => v.id === activePreset.vehicle_id)
    : undefined;
  const loadingVehicleSpec = getVehicleExtendedSpec(
    activeVehicle,
    activePreset?.cargo_w_cm ?? 120,
    activePreset?.cargo_h_cm ?? 85
  );
  const currentLoadingZone =
    pl.mode === 'loading' && !pl.parent_placement_id && activePreset
      ? classifyLoadingZone(
          pl.pos_x,
          pl.pos_z,
          activePreset.cargo_w_cm,
          activePreset.cargo_d_cm,
          loadingVehicleSpec.rearSeatW,
          loadingVehicleSpec.rearSeatD
        )
      : null;
  const linkedHomeId =
    typeof pl.config?.homeItemId === 'string' ? pl.config.homeItemId : null;
  const homeItem: HomeItem | undefined =
    (linkedHomeId && homeItems.find((h) => h.id === linkedHomeId)) ||
    homeItems.find((h) => h.gear_id === pl.gear_id);

  // Check if a car container is already remembered and currently loaded in the car
  const rememberedCarParentHomeId =
    homeItem?.memory?.car?.parent_home_item_id ??
    homeItem?.parent_home_item_id ??
    null;
  const rememberedCarContainerPl: Placement | undefined =
    rememberedCarParentHomeId
      ? loadingPlacements.find(
          (lp) =>
            lp.id !== pl.id &&
            lp.config?.homeItemId === rememberedCarParentHomeId &&
            canTierContain(gearById.get(lp.gear_id), gear, 'loading')
        )
      : undefined;

  const existingCarForSetup: Placement | undefined =
    pl.mode === 'setup'
      ? loadingPlacements.find(
          (lp) =>
            (linkedHomeId && lp.config?.homeItemId === linkedHomeId) ||
            (!linkedHomeId && lp.gear_id === pl.gear_id)
        )
      : undefined;

  const knownHomeShelf =
    (homeItem?.shelf_id && shelfById.get(homeItem.shelf_id)) ||
    (homeItem?.memory?.home?.shelf_id &&
      shelfById.get(homeItem.memory.home.shelf_id)) ||
    undefined;
  const knownHomeParent =
    (homeItem?.parent_home_item_id &&
      homeItems.find((h) => h.id === homeItem.parent_home_item_id)) ||
    (homeItem?.memory?.home?.parent_home_item_id &&
      homeItems.find((h) => h.id === homeItem.memory!.home!.parent_home_item_id)) ||
    undefined;

  // Determine whether a 1-click storage destination is already decided
  type DirectAction =
    | { kind: 'carContainer'; targetPl: Placement; label: string }
    | { kind: 'setupToCar'; label: string }
    | { kind: 'warehouse'; label: string };

  let directAction: DirectAction | null = null;

  if (pl.mode === 'loading') {
    if (!pl.parent_placement_id && rememberedCarContainerPl) {
      directAction = {
        kind: 'carContainer',
        targetPl: rememberedCarContainerPl,
        label: `車載「${rememberedCarContainerPl.label}」の中`,
      };
    } else if (knownHomeParent) {
      directAction = {
        kind: 'warehouse',
        label: `家「${knownHomeParent.label}」`,
      };
    } else if (knownHomeShelf) {
      directAction = {
        kind: 'warehouse',
        label: `家「${knownHomeShelf.name}」`,
      };
    }
  } else {
    // setup mode
    if (existingCarForSetup || homeItem?.memory?.car || rememberedCarContainerPl) {
      directAction = {
        kind: 'setupToCar',
        label: rememberedCarContainerPl
          ? `車載「${rememberedCarContainerPl.label}」`
          : '車載（記憶位置）',
      };
    } else if (knownHomeParent || knownHomeShelf) {
      directAction = {
        kind: 'warehouse',
        label: knownHomeParent
          ? `家「${knownHomeParent.label}」`
          : `家「${knownHomeShelf!.name}」`,
      };
    }
  }

  const handlePlacementStoreClick = async () => {
    if (!directAction) {
      setPickerOpen((prev) => !prev);
      return;
    }
    if (directAction.kind === 'carContainer') {
      reparentPlacement(pl.id, directAction.targetPl.id);
      showToast(
        `「${pl.label || gear.name}」を「${directAction.targetPl.label}」へ収納しました`
      );
      selectPlacement(null);
      return;
    }
    if (directAction.kind === 'setupToCar') {
      storeSetupPlacementToCar(
        pl.id,
        rememberedCarContainerPl ? rememberedCarContainerPl.id : undefined
      );
      return;
    }
    await storePlacementToWarehouse(pl.id);
    selectPlacement(null);
  };

  // Compatible car containers for destination picker
  const carContainerCandidates = loadingPlacements.filter((cand) => {
    if (cand.id === pl.id) return false;
    const cg = gearById.get(cand.gear_id);
    return canTierContain(cg, gear, 'loading');
  });

  const verticalOrient =
    pl.mode === 'loading' ? getVerticalOrientation(pl.config) : 'flat';

  return (
    <div className="quick-bar-anchor">
      {pickerOpen && (
        <div className="dest-picker-card" role="dialog" aria-label="収納先を選択">
          <div className="dest-picker-header">
            <span>「{pl.label || gear.name}」の収納先を選択</span>
            <button
              className="icon-btn"
              onClick={() => setPickerOpen(false)}
              title="閉じる"
            >
              <X size={14} />
            </button>
          </div>

          {carContainerCandidates.length > 0 && (
            <div className="dest-picker-section">
              <div className="dest-picker-label">
                <Package size={12} /> 車載コンテナに入れる
              </div>
              <div className="dest-picker-list">
                {carContainerCandidates.map((c) => (
                  <button
                    key={c.id}
                    className="btn btn-xs dest-picker-item"
                    onClick={() => {
                      const targetHomeId =
                        typeof c.config?.homeItemId === 'string'
                          ? c.config.homeItemId
                          : null;
                      if (pl.mode === 'loading') {
                        reparentPlacement(pl.id, c.id);
                        showToast(
                          `「${pl.label || gear.name}」を「${c.label}」へ収納しました`
                        );
                        selectPlacement(null);
                      } else {
                        storeSetupPlacementToCar(pl.id, c.id);
                      }
                      if (homeItem && targetHomeId) {
                        void updateHomeItem(homeItem.id, {
                          parent_home_item_id: targetHomeId,
                          shelf_id: null,
                          display_state: 'packed',
                        });
                      }
                      setPickerOpen(false);
                    }}
                  >
                    <span
                      className="color-dot"
                      style={{
                        backgroundColor:
                          c.color_override || gearById.get(c.gear_id)?.color || '#888',
                      }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {pl.mode === 'setup' && (
            <div className="dest-picker-section">
              <div className="dest-picker-label">
                <Car size={12} /> 車載へ収納
              </div>
              <button
                className="btn btn-xs btn-full"
                onClick={() => {
                  storeSetupPlacementToCar(pl.id, null);
                  setPickerOpen(false);
                }}
              >
                <Car size={12} /> 車載（直置き）に収納する
              </button>
            </div>
          )}

          {homeShelves.length > 0 && (
            <div className="dest-picker-section">
              <div className="dest-picker-label">
                <Layers size={12} /> 家の棚に収納（倉庫へ戻す）
              </div>
              <div className="dest-picker-shelves">
                {homeShelves.map((sh) => (
                  <div key={sh.id} className="dest-picker-shelf-row">
                    <span className="dest-picker-shelf-name">{sh.name}</span>
                    <div className="dest-picker-tiers">
                      {Array.from({ length: sh.tiers }).map((_, idx) => (
                        <button
                          key={idx}
                          className="btn btn-xs"
                          onClick={async () => {
                            await storePlacementToShelf(pl.id, sh.id, idx);
                            setPickerOpen(false);
                          }}
                        >
                          {idx + 1}段
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="dest-picker-section">
            <button
              className="btn btn-xs btn-full"
              onClick={async () => {
                await storePlacementToShelf(pl.id, null, 0);
                setPickerOpen(false);
              }}
            >
              <Home size={12} /> 家の床スペースへ収納（倉庫へ戻す）
            </button>
          </div>
        </div>
      )}

      <div className="selected-quick-bar" role="toolbar" aria-label="選択ギア操作">
        <div className="quick-bar-info">
          <span
            className="color-dot"
            style={{ backgroundColor: pl.color_override || gear.color }}
          />
          <span className="quick-bar-name">{pl.label || gear.name}</span>
          {currentLoadingZone && (
            <span className={`zone-badge zone-${currentLoadingZone}`}>
              {LOADING_ZONE_LABELS[currentLoadingZone]}
            </span>
          )}
          <span className="quick-bar-angle">{Math.round(pl.rot_y)}°</span>
        </div>

        <div className="quick-bar-actions">
          <div className="quick-bar-rot-group" aria-label="回転">
            <button
              className="btn btn-xs quick-bar-btn"
              onClick={() => rotatePlacementBy(pl.id, -45)}
              title="左へ45°回転"
            >
              <RotateCcw size={13} />
              <span>-45°</span>
            </button>
            <button
              className="btn btn-xs quick-bar-btn"
              onClick={() => rotatePlacementBy(pl.id, 45)}
              title="右へ45°回転"
            >
              <RotateCw size={13} />
              <span>+45°</span>
            </button>
            {pl.mode === 'loading' && (
              <button
                className={`btn btn-xs quick-bar-btn ${
                  verticalOrient !== 'flat' ? 'btn-amber' : ''
                }`}
                onClick={() => cyclePlacementVerticalOrientation(pl.id)}
                title="縦回転（平置き → 縦立て前後 → 縦立て左右）"
              >
                <FlipVertical2 size={13} />
                <span>
                  {verticalOrient === 'flat'
                    ? '縦回転'
                    : verticalOrient === 'stand_depth'
                      ? '縦A'
                      : '縦B'}
                </span>
              </button>
            )}
          </div>

          <button
            className={`btn btn-xs quick-bar-btn ${
              directAction ? 'btn-amber' : 'btn-active'
            }`}
            onClick={handlePlacementStoreClick}
            title={
              directAction
                ? `ワンタップ収納: ${directAction.label}`
                : '収納先を選んで収納'
            }
          >
            <Archive size={13} />
            <span>{directAction ? '収納' : '収納先'}</span>
          </button>

          <button
            className="btn btn-xs btn-primary quick-bar-btn"
            onClick={() => {
              setPickerOpen(false);
              openPopup({ kind: 'placement', id: pl.id });
            }}
            title="詳細・スペック・編集を開く"
          >
            <Info size={13} />
            <span>詳細</span>
          </button>

          <button
            className="icon-btn quick-bar-close"
            onClick={() => {
              setPickerOpen(false);
              selectPlacement(null);
            }}
            title="選択解除"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
