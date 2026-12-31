import { useMemo } from 'react';
import {
  X,
  Car,
  Tent,
  Home,
  Undo2,
  Maximize2,
  Minimize2,
  Sparkles,
  Layers,
  Crosshair,
  RotateCcw,
  RotateCw,
  Flame,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Package,
  PackageOpen,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  SHAPE_PRESET_LABELS,
  computeDeployedLoadingMap,
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  isStorageContainerGear,
} from '../../types';
import {
  getVerticalOrientation,
  type VerticalOrientation,
} from '../../utils/placementPhysics';

export function GearActionPopup() {
  const {
    popupTarget,
    openPopup,
    openStorageModal,
    setTapPlaceTarget,
    setMobileDrawer,
    setEditingGear,
    gearCatalog,
    placements,
    homeShelves,
    homeItems,
    activePreset,
    mode,
    rotatePlacementBy,
    updatePlacement,
    reparentPlacement,
    deletePlacement,
    storePlacementToWarehouse,
    addPlacementToOtherMode,
    movePlacementToLoadingZone,
    setPlacementVerticalOrientation,
    updateHomeItem,
    deleteHomeItem,
    toggleHomeItemCarryOut,
    toggleHomeItemDeployToCamp,
    toggleLoadingPlacementDeployToCamp,
    moveHomeItemToFloorDisplay,
    moveHomeItemToShelf,
  } = useCampStore();

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const loadedHomeMap = useMemo(
    () => computeLoadedHomeItemMap(homeItems, placements),
    [homeItems, placements]
  );

  const deployedLoadingMap = useMemo(
    () => computeDeployedLoadingMap(placements),
    [placements]
  );

  if (!popupTarget) return null;

  // =========================================================================
  // Case A: Home Storage Item Popup (倉庫)
  // =========================================================================
  if (popupTarget.kind === 'homeItem') {
    const item = homeItems.find((i) => i.id === popupTarget.id);
    if (!item) return null;
    const gear = gearById.get(item.gear_id);
    if (!gear) return null;

    const shelf = item.shelf_id
      ? homeShelves.find((s) => s.id === item.shelf_id)
      : undefined;
    const isCarriedOut = loadedHomeMap.has(item.id);

    const rotateHomeItem = (delta: number) => {
      let deg = (item.rot_y + delta) % 360;
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      updateHomeItem(item.id, { rot_y: Math.round(deg) });
    };

    return (
      <div className="gear-popup-card" role="dialog" aria-label={gear.name}>
        <div className="gear-popup-header">
          <div className="gear-popup-title-row">
            <span
              className="color-dot"
              style={{ backgroundColor: item.color_override || gear.color }}
            />
            <div>
              <div className="gear-popup-title">{item.label || gear.name}</div>
              <div className="gear-popup-sub">
                {gear.name} ・ {SHAPE_PRESET_LABELS[gear.shape_preset]}
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={() => openPopup(null)} title="閉じる">
            <X size={17} />
          </button>
        </div>

        {/* Specs Grid */}
        <div className="gear-spec-grid">
          <div className="gear-spec-cell">
            <span>収納サイズ</span>
            <strong>
              {gear.packed_w_cm}×{gear.packed_d_cm}×{gear.packed_h_cm} cm
            </strong>
          </div>
          <div className="gear-spec-cell">
            <span>展開サイズ</span>
            <strong>
              {gear.deployed_w_cm}×{gear.deployed_d_cm}×{gear.deployed_h_cm} cm
            </strong>
          </div>
          <div className="gear-spec-cell">
            <span>倉庫の置き場所</span>
            <strong>
              {shelf ? `${shelf.name} ${item.tier_index + 1}段目` : '床・展示スペース'}
            </strong>
          </div>
          <div className="gear-spec-cell">
            <span>状態</span>
            <strong>
              {item.display_state === 'packed' ? '収納中' : '展開飾り'} /{' '}
              {isCarriedOut ? '車載中(半透明)' : '家保管'}
            </strong>
          </div>
        </div>

        {gear.notes && <p className="gear-popup-notes">{gear.notes}</p>}

        {/* Primary Actions */}
        <div className="gear-popup-actions">
          {isStorageContainerGear(gear) && (
            <button
              className="btn btn-active btn-full"
              onClick={() =>
                openStorageModal({ context: 'home', containerId: item.id })
              }
            >
              <PackageOpen size={14} />
              収納の中身を編集する (
              {homeItems.filter((h) => h.parent_home_item_id === item.id).length}個)
            </button>
          )}

          <button
            className={`btn btn-full ${isCarriedOut ? 'btn-amber' : 'btn-primary'}`}
            disabled={!activePreset}
            onClick={() => toggleHomeItemCarryOut(item.id)}
          >
            {isCarriedOut ? (
              <>
                <Undo2 size={14} />
                車載から倉庫に戻す（実体化）
              </>
            ) : (
              <>
                <Car size={14} />
                車載へ持ち出す（半透明化）
              </>
            )}
          </button>

          {!isCarriedOut && (
            <button
              className="btn btn-xs btn-full"
              disabled={!activePreset}
              onClick={() => toggleHomeItemCarryOut(item.id, { alsoSetup: true })}
            >
              <Tent size={13} />
              車載＋キャンプ場へ一括持ち出し
            </button>
          )}
          <button
            className="btn btn-xs btn-full"
            disabled={!activePreset}
            onClick={() => toggleHomeItemDeployToCamp(item.id)}
          >
            <Tent size={13} />
            キャンプ場へワンクリック展開 / 片付け
          </button>

          <div className="gear-popup-btn-row">
            <button
              className="btn btn-xs"
              onClick={() =>
                updateHomeItem(item.id, {
                  display_state:
                    item.display_state === 'packed' ? 'deployed' : 'packed',
                })
              }
            >
              {item.display_state === 'packed' ? (
                <>
                  <Maximize2 size={12} /> 展開して飾る
                </>
              ) : (
                <>
                  <Minimize2 size={12} /> 収納状態にする
                </>
              )}
            </button>

            {shelf ? (
              <button
                className="btn btn-xs"
                onClick={() => moveHomeItemToFloorDisplay(item.id)}
              >
                <Sparkles size={12} /> 床に出して飾る
              </button>
            ) : (
              homeShelves.length > 0 && (
                <button
                  className="btn btn-xs"
                  onClick={() =>
                    moveHomeItemToShelf(item.id, homeShelves[0].id, 0)
                  }
                >
                  <Layers size={12} /> 棚に収納
                </button>
              )
            )}
          </div>

          {/* Shelf & Tier Quick Picker when on a shelf */}
          {shelf && (
            <div className="gear-popup-tier-row">
              <span>段移動:</span>
              {Array.from({ length: shelf.tiers }).map((_, idx) => (
                <button
                  key={idx}
                  className={`btn btn-xs ${item.tier_index === idx ? 'btn-active' : ''}`}
                  onClick={() =>
                    updateHomeItem(item.id, {
                      tier_index: idx,
                      pos_y: getShelfTierTopCm(shelf, idx),
                    })
                  }
                >
                  {idx + 1}段
                </button>
              ))}
            </div>
          )}

          {gear.is_light_source && (
            <button
              className={`btn btn-xs btn-full ${item.is_lit ? 'btn-amber' : ''}`}
              onClick={() => updateHomeItem(item.id, { is_lit: !item.is_lit })}
            >
              <Flame size={13} />
              ランタン点灯: {item.is_lit ? 'ON' : 'OFF'}
            </button>
          )}

          {/* Tap-to-Place & Quick Rotate */}
          <div className="gear-popup-btn-row-3">
            <button
              className="btn btn-xs btn-active"
              onClick={() =>
                setTapPlaceTarget({ kind: 'homeItem', id: item.id })
              }
              title="移動先をタップして配置"
            >
              <Crosshair size={12} /> タップ移動
            </button>
            <button className="btn btn-xs" onClick={() => rotateHomeItem(-45)}>
              <RotateCcw size={12} /> -45°
            </button>
            <button className="btn btn-xs" onClick={() => rotateHomeItem(45)}>
              <RotateCw size={12} /> +45°
            </button>
          </div>
        </div>

        <div className="gear-popup-footer">
          <button
            className="btn btn-xs"
            onClick={() => {
              openPopup(null);
              setMobileDrawer('right');
            }}
          >
            <SlidersHorizontal size={12} /> 詳細
          </button>
          <button
            className="btn btn-xs"
            onClick={() => {
              openPopup(null);
              setEditingGear(gear);
            }}
          >
            <Pencil size={12} /> スペック編集
          </button>
          <button
            className="btn btn-xs btn-danger"
            onClick={() => {
              deleteHomeItem(item.id);
              openPopup(null);
            }}
          >
            <Trash2 size={12} /> 削除
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Case B: Loading / Setup Placement Popup (車載 / 設営)
  // =========================================================================
  const pl = placements.find((p) => p.id === popupTarget.id);
  if (!pl) return null;
  const gear = gearById.get(pl.gear_id);
  if (!gear) return null;

  const sameModePlacements = placements.filter((p) => p.mode === pl.mode);
  const parentPl = pl.parent_placement_id
    ? sameModePlacements.find((p) => p.id === pl.parent_placement_id)
    : undefined;

  const containerCandidates = sameModePlacements.filter((cand) => {
    if (cand.id === pl.id) return false;
    const cg = gearById.get(cand.gear_id);
    if (!cg) return false;
    return pl.mode === 'loading' ? cg.can_contain_loading : cg.can_contain_setup;
  });

  const shantyPl =
    pl.mode === 'setup'
      ? sameModePlacements.find(
          (p) => gearById.get(p.gear_id)?.shape_preset === 'shanty_r'
        )
      : undefined;

  return (
    <div className="gear-popup-card" role="dialog" aria-label={gear.name}>
      <div className="gear-popup-header">
        <div className="gear-popup-title-row">
          <span
            className="color-dot"
            style={{ backgroundColor: pl.color_override || gear.color }}
          />
          <div>
            <div className="gear-popup-title">{pl.label || gear.name}</div>
            <div className="gear-popup-sub">
              {gear.name} ・ {SHAPE_PRESET_LABELS[gear.shape_preset]}
            </div>
          </div>
        </div>
        <button className="icon-btn" onClick={() => openPopup(null)} title="閉じる">
          <X size={17} />
        </button>
      </div>

      {/* Specs Grid */}
      <div className="gear-spec-grid">
        <div className="gear-spec-cell">
          <span>収納サイズ</span>
          <strong>
            {gear.packed_w_cm}×{gear.packed_d_cm}×{gear.packed_h_cm} cm
          </strong>
        </div>
        <div className="gear-spec-cell">
          <span>展開サイズ</span>
          <strong>
            {gear.deployed_w_cm}×{gear.deployed_d_cm}×{gear.deployed_h_cm} cm
          </strong>
        </div>
        <div className="gear-spec-cell">
          <span>配置先 ({pl.mode === 'loading' ? '車載' : '設営'})</span>
          <strong>
            {parentPl ? `${parentPl.label} の中` : '直置き'}
          </strong>
        </div>
        <div className="gear-spec-cell">
          <span>座標 / 向き</span>
          <strong>
            ({pl.pos_x}, {pl.pos_y}, {pl.pos_z}) / {pl.rot_y}°
          </strong>
        </div>
      </div>

      {gear.notes && <p className="gear-popup-notes">{gear.notes}</p>}

      <div className="gear-popup-actions">
        {(isStorageContainerGear(gear) ||
          (pl.mode === 'setup' && gear.shape_preset === 'shanty_r')) && (
          <button
            className="btn btn-active btn-full"
            onClick={() =>
              openStorageModal({ context: pl.mode, containerId: pl.id })
            }
          >
            <PackageOpen size={14} />
            中身をモーダルで編集 (
            {sameModePlacements.filter((p) => p.parent_placement_id === pl.id).length}個)
          </button>
        )}

        {/* Deploy to Camp (1-click toggle when in Car) */}
        {pl.mode === 'loading' ? (
          <>
            <div className="gear-popup-btn-row-3">
              <button
                className="btn btn-xs"
                onClick={() => movePlacementToLoadingZone(pl.id, 'trunk')}
              >
                荷室へ
              </button>
              <button
                className="btn btn-xs"
                onClick={() => movePlacementToLoadingZone(pl.id, 'rear_seat')}
              >
                後部座席へ
              </button>
              <button
                className="btn btn-xs btn-amber"
                onClick={() => movePlacementToLoadingZone(pl.id, 'outside')}
              >
                車外へ出す
              </button>
            </div>
            <div className="gear-popup-btn-row-3">
              {(
                [
                  ['flat', '平置き'],
                  ['stand_depth', '縦置きA'],
                  ['stand_width', '縦置きB'],
                ] as [VerticalOrientation, string][]
              ).map(([ori, label]) => (
                <button
                  key={ori}
                  className={`btn btn-xs ${
                    getVerticalOrientation(pl.config) === ori ? 'btn-active' : ''
                  }`}
                  onClick={() => setPlacementVerticalOrientation(pl.id, ori)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className={`btn btn-full ${
                deployedLoadingMap.has(pl.id) ? 'btn-amber' : 'btn-primary'
              }`}
              onClick={() => toggleLoadingPlacementDeployToCamp(pl.id)}
            >
              <Tent size={14} />
              {deployedLoadingMap.has(pl.id)
                ? 'キャンプ場から車へ片付ける（実体化）'
                : 'キャンプ場へワンクリック展開（半透明化）'}
            </button>
          </>
        ) : (
          <button
            className="btn btn-xs btn-full"
            onClick={() => addPlacementToOtherMode(pl.id)}
          >
            <Car size={13} /> 車載にも追加する
          </button>
        )}

        {/* Move to Warehouse (Home Storage) */}
        <button
          className="btn btn-amber btn-full"
          onClick={() => storePlacementToWarehouse(pl.id)}
        >
          <Home size={14} />
          倉庫（家の収納）へ戻す
        </button>

        {/* Nesting / Container / Shanty R Tent Placement */}
        {pl.mode === 'setup' && shantyPl && shantyPl.id !== pl.id && (
          <button
            className="btn btn-xs btn-primary btn-full"
            onClick={() =>
              reparentPlacement(
                pl.id,
                pl.parent_placement_id === shantyPl.id ? null : shantyPl.id
              )
            }
          >
            <Tent size={13} />
            {pl.parent_placement_id === shantyPl.id
              ? 'シャンティR 幕外（直置き）に出す'
              : 'シャンティR 幕内に収納配置'}
          </button>
        )}

        {containerCandidates.length > 0 && (
          <div className="gear-popup-nest-row">
            <Package size={13} />
            <select
              value={pl.parent_placement_id ?? ''}
              onChange={(e) =>
                reparentPlacement(pl.id, e.target.value ? e.target.value : null)
              }
            >
              <option value="">収納先: 直置き（ルート）</option>
              {containerCandidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} の中に収納
                </option>
              ))}
            </select>
          </div>
        )}

        {gear.is_light_source && (
          <button
            className={`btn btn-xs btn-full ${pl.is_lit ? 'btn-amber' : ''}`}
            onClick={() => updatePlacement(pl.id, { is_lit: !pl.is_lit })}
          >
            <Flame size={13} />
            ランタン光源: {pl.is_lit ? '点灯 (夜モード有効)' : '消灯'}
          </button>
        )}

        {/* Tap-to-Place & Quick Rotate */}
        <div className="gear-popup-btn-row-3">
          <button
            className="btn btn-xs btn-active"
            onClick={() =>
              setTapPlaceTarget({ kind: 'placement', id: pl.id })
            }
            title="移動先をタップして配置"
          >
            <Crosshair size={12} /> タップ移動
          </button>
          <button
            className="btn btn-xs"
            onClick={() => rotatePlacementBy(pl.id, -45)}
          >
            <RotateCcw size={12} /> -45°
          </button>
          <button
            className="btn btn-xs"
            onClick={() => rotatePlacementBy(pl.id, 45)}
          >
            <RotateCw size={12} /> +45°
          </button>
        </div>
      </div>

      <div className="gear-popup-footer">
        <button
          className="btn btn-xs"
          onClick={() => {
            openPopup(null);
            setMobileDrawer('right');
          }}
        >
          <SlidersHorizontal size={12} /> 詳細
        </button>
        <button
          className="btn btn-xs"
          onClick={() => {
            openPopup(null);
            setEditingGear(gear);
          }}
        >
          <Pencil size={12} /> スペック編集
        </button>
        <button
          className="btn btn-xs btn-danger"
          onClick={() => {
            deletePlacement(pl.id);
            openPopup(null);
          }}
        >
          <Trash2 size={12} /> {mode === 'loading' ? '降ろす' : '削除'}
        </button>
      </div>
    </div>
  );
}
