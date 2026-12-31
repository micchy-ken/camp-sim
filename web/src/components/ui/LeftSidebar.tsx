import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  LayoutGrid,
  Package,
  Plus,
  Pencil,
  Trash2,
  Box,
  X,
  Car,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import type { GearItem, Placement } from '../../types';
import {
  LOADING_ZONE_LABELS,
  classifyLoadingZone,
  getVehicleExtendedSpec,
} from '../../utils/vehicleSpecs';

export function LeftSidebar() {
  const [tab, setTab] = useState<'placements' | 'catalog'>('placements');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const {
    mode,
    activePreset,
    vehicles,
    placements,
    homeItems,
    gearCatalog,
    selectedPlacementId,
    siteCarSelected,
    nestingViewMode,
    mobileDrawer,
    setMobileDrawer,
    setNestingViewMode,
    selectPlacement,
    selectSiteCar,
    updateSiteCar,
    openContainerModal,
    addPlacement,
    deletePlacement,
    setEditingGear,
  } = useCampStore();

  const activeVehicle = activePreset?.vehicle_id
    ? vehicles.find((v) => v.id === activePreset.vehicle_id)
    : undefined;
  const loadingVehicleSpec = useMemo(
    () =>
      getVehicleExtendedSpec(
        activeVehicle,
        activePreset?.cargo_w_cm ?? 120,
        activePreset?.cargo_h_cm ?? 85
      ),
    [activeVehicle, activePreset?.cargo_w_cm, activePreset?.cargo_h_cm]
  );

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const modePlacements = useMemo(
    () => placements.filter((p) => p.mode === mode),
    [placements, mode]
  );

  const validIds = useMemo(
    () => new Set(modePlacements.map((p) => p.id)),
    [modePlacements]
  );

  const rootPlacements = useMemo(
    () =>
      modePlacements.filter(
        (p) => !p.parent_placement_id || !validIds.has(p.parent_placement_id)
      ),
    [modePlacements, validIds]
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string, Placement[]>();
    for (const p of modePlacements) {
      if (p.parent_placement_id && validIds.has(p.parent_placement_id)) {
        const list = map.get(p.parent_placement_id) ?? [];
        list.push(p);
        map.set(p.parent_placement_id, list);
      }
    }
    return map;
  }, [modePlacements, validIds]);

  const selectedPlacement = modePlacements.find(
    (p) => p.id === selectedPlacementId
  );
  const selectedGear = selectedPlacement
    ? gearById.get(selectedPlacement.gear_id)
    : undefined;
  const selectedCanContain = selectedGear
    ? mode === 'loading'
      ? selectedGear.can_contain_loading
      : selectedGear.can_contain_setup
    : false;

  const isContainerGear = (gear?: GearItem) => {
    if (!gear) return false;
    return mode === 'loading' ? gear.can_contain_loading : gear.can_contain_setup;
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const renderTreeNode = (pl: Placement, depth = 0) => {
    const gear = gearById.get(pl.gear_id);
    const kids = childrenMap.get(pl.id) ?? [];
    const isExpanded = expanded[pl.id] ?? true;
    const isSelected = selectedPlacementId === pl.id;
    const canHold = isContainerGear(gear);
    const loadingZone =
      mode === 'loading' && depth === 0 && activePreset
        ? classifyLoadingZone(
            pl.pos_x,
            pl.pos_z,
            activePreset.cargo_w_cm,
            activePreset.cargo_d_cm,
            loadingVehicleSpec.rearSeatW,
            loadingVehicleSpec.rearSeatD
          )
        : null;

    return (
      <div key={pl.id}>
        <div
          className={`list-row ${isSelected ? 'selected' : ''}`}
          style={{ paddingLeft: `${8 + depth * 16}px` }}
          onClick={() => selectPlacement(pl.id)}
        >
          <button
            className="icon-btn"
            style={{ visibility: kids.length > 0 || canHold ? 'visible' : 'hidden' }}
            onClick={(e) => {
              e.stopPropagation();
              toggleExpand(pl.id);
            }}
          >
            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          <span
            className="color-dot"
            style={{ backgroundColor: pl.color_override || gear?.color || '#888' }}
          />

          <div className="list-row-text">
            <div className="list-row-title">{pl.label || gear?.name || '不明なギア'}</div>
            <div className="list-row-sub">
              {loadingZone && (
                <span className={`zone-badge zone-${loadingZone}`} style={{ marginRight: 5 }}>
                  {LOADING_ZONE_LABELS[loadingZone]}
                </span>
              )}
              {canHold ? `収納可 (${kids.length})` : gear?.category}
            </div>
          </div>

          <button
            className="icon-btn danger"
            title="配置を削除"
            onClick={(e) => {
              e.stopPropagation();
              deletePlacement(pl.id);
            }}
          >
            <Trash2 size={13} />
          </button>
        </div>

        {isExpanded && kids.map((child) => renderTreeNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <aside
      className={`sidebar sidebar-left ${mobileDrawer === 'left' ? 'mobile-open' : ''}`}
    >
      <div className="mobile-sheet-header">
        <strong>配置・ギア一覧</strong>
        <button className="icon-btn" onClick={() => setMobileDrawer('none')}>
          <X size={18} />
        </button>
      </div>
      <div className="panel-tabs">
        <button
          className={tab === 'placements' ? 'active' : ''}
          onClick={() => setTab('placements')}
        >
          <Package size={14} />
          配置 ({modePlacements.length})
        </button>
        <button
          className={tab === 'catalog' ? 'active' : ''}
          onClick={() => setTab('catalog')}
        >
          <Box size={14} />
          ギア一覧 ({gearCatalog.length})
        </button>
      </div>

      {tab === 'placements' ? (
        <div className="panel-body">
          {/* Quick Campsite Car Placement Shortcut in Setup Mode */}
          {mode === 'setup' && activePreset && (
            <div className="subtoolbar" style={{ justifyContent: 'space-between' }}>
              <button
                className={`btn btn-xs btn-full ${
                  activePreset.site_car?.enabled
                    ? siteCarSelected
                      ? 'btn-active'
                      : ''
                    : 'btn-primary'
                }`}
                onClick={() => {
                  if (!activePreset.site_car?.enabled) {
                    updateSiteCar({
                      enabled: true,
                      vehicle_id:
                        activePreset.vehicle_id ?? vehicles[0]?.id ?? null,
                    });
                  }
                  selectSiteCar(true);
                  setMobileDrawer('none');
                }}
              >
                <Car size={13} />
                {activePreset.site_car?.enabled
                  ? 'サイト上の車を選択（アクア / シエンタ）'
                  : '10m×10m サイトに車を配置'}
              </button>
            </div>
          )}

          {/* Tree vs Modal Switcher (Spec 1) */}
          <div className="subtoolbar">
            <span className="subtoolbar-label">入れ子UI:</span>
            <div className="segmented segmented-sm">
              <button
                className={nestingViewMode === 'tree' ? 'active' : ''}
                onClick={() => setNestingViewMode('tree')}
                title="階層ツリーで表示"
              >
                <FolderTree size={13} />
                ツリー
              </button>
              <button
                className={nestingViewMode === 'modal' ? 'active' : ''}
                onClick={() => setNestingViewMode('modal')}
                title="コンテナの中身をモーダルで表示"
              >
                <LayoutGrid size={13} />
                モーダル
              </button>
            </div>
          </div>

          <div className="helper-note">
            全ギア直置き可。コンテナ・小分け袋{mode === 'setup' ? '・シャンティR' : ''}
            への入れ子収納は任意です。
          </div>

          <div className="scroll-list">
            {rootPlacements.length === 0 ? (
              <div className="empty-state">
                配置データがありません。「ギア一覧」タブから追加してください。
              </div>
            ) : nestingViewMode === 'tree' ? (
              rootPlacements.map((root) => renderTreeNode(root, 0))
            ) : (
              /* Modal View: Root cards with "中身を開く" button */
              rootPlacements.map((root) => {
                const gear = gearById.get(root.gear_id);
                const kids = childrenMap.get(root.id) ?? [];
                const canHold = isContainerGear(gear);
                const isSelected = selectedPlacementId === root.id;

                return (
                  <div
                    key={root.id}
                    className={`modal-card-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => selectPlacement(root.id)}
                  >
                    <div className="modal-card-main">
                      <span
                        className="color-dot"
                        style={{
                          backgroundColor:
                            root.color_override || gear?.color || '#888',
                        }}
                      />
                      <div className="list-row-text">
                        <div className="list-row-title">
                          {root.label || gear?.name}
                        </div>
                        <div className="list-row-sub">
                          直置き {canHold ? `・内部 ${kids.length}件` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="modal-card-actions">
                      {(canHold || kids.length > 0) && (
                        <button
                          className="btn btn-xs btn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            openContainerModal(root.id);
                          }}
                        >
                          中身 ({kids.length})
                        </button>
                      )}
                      <button
                        className="icon-btn danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePlacement(root.id);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="panel-body">
          <div className="subtoolbar">
            <button
              className="btn btn-primary btn-full"
              onClick={() => setEditingGear('new')}
            >
              <Plus size={14} />
              新規ギア登録
            </button>
          </div>

          {selectedCanContain && selectedPlacement && (
            <div className="helper-note highlight">
              選択中の親: <strong>{selectedPlacement.label}</strong>
              <br />
              「中へ」ボタンで入れ子追加できます。
            </div>
          )}

          <div className="scroll-list">
            {gearCatalog.map((gear) => {
              const sizeStr =
                mode === 'loading'
                  ? `${gear.packed_w_cm}×${gear.packed_d_cm}×${gear.packed_h_cm}cm`
                  : `${gear.deployed_w_cm}×${gear.deployed_d_cm}×${gear.deployed_h_cm}cm`;
              const homeCount = homeItems.filter((h) => h.gear_id === gear.id).length;
              const ownedCount =
                homeCount > 0 ? homeCount : Math.max(0, gear.owned_qty ?? 1);
              const placedInMode = placements.filter(
                (p) => p.mode === mode && p.gear_id === gear.id
              ).length;
              const remaining = Math.max(0, ownedCount - placedInMode);
              const isExhausted = remaining <= 0;

              return (
                <div key={gear.id} className="catalog-item">
                  <div className="catalog-head">
                    <span
                      className="color-dot"
                      style={{ backgroundColor: gear.color }}
                    />
                    <div className="list-row-text">
                      <div className="list-row-title">{gear.name}</div>
                      <div className="list-row-sub">
                        {sizeStr} ・ 所持:{ownedCount} / {mode === 'loading' ? '車載' : '設営'}:{placedInMode} (残:{remaining})
                      </div>
                    </div>
                    <button
                      className="icon-btn"
                      title="ギア編集"
                      onClick={() => setEditingGear(gear)}
                    >
                      <Pencil size={13} />
                    </button>
                  </div>
                  <div className="catalog-actions">
                    <button
                      className="btn btn-xs"
                      disabled={isExhausted}
                      onClick={() => addPlacement(gear.id, null)}
                    >
                      {isExhausted
                        ? `上限済 (${placedInMode}/${ownedCount})`
                        : `+ 直置き (残${remaining})`}
                    </button>
                    {selectedCanContain && selectedPlacement && (
                      <button
                        className="btn btn-xs btn-primary"
                        disabled={isExhausted}
                        onClick={() =>
                          addPlacement(gear.id, selectedPlacement.id)
                        }
                      >
                        + 選択中の中へ
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
