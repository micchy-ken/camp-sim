import { useMemo } from 'react';
import {
  X,
  ChevronRight,
  PackageOpen,
  ArrowUpRight,
  Plus,
  Car,
  Tent,
  Undo2,
  FolderInput,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  STORAGE_TIER_LABELS,
  canTierContain,
  computeDeployedLoadingMap,
  computeLoadedHomeItemMap,
  isStorageContainerGear,
  type HomeItem,
  type Placement,
  type StorageTier,
} from '../../types';

export function StorageContainerModal() {
  const {
    storageModalTarget,
    openStorageModal,
    openPopup,
    setTapPlaceTarget,
    gearCatalog,
    homeItems,
    placements,
    activePreset,
    reparentHomeItem,
    reparentPlacement,
    toggleHomeItemCarryOut,
    toggleLoadingPlacementDeployToCamp,
    addPlacement,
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

  if (!storageModalTarget) return null;

  // =========================================================================
  // HOME / GEAR LIST CONTEXT (home_items hierarchy)
  // =========================================================================
  if (storageModalTarget.context === 'home') {
    const container = homeItems.find((h) => h.id === storageModalTarget.containerId);
    if (!container) return null;
    const containerGear = gearById.get(container.gear_id);
    if (!containerGear) return null;

    // Build breadcrumb chain
    const breadcrumbs: HomeItem[] = [];
    let cur: HomeItem | undefined = container;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      breadcrumbs.unshift(cur);
      cur = cur.parent_home_item_id
        ? homeItems.find((h) => h.id === cur!.parent_home_item_id)
        : undefined;
    }

    const children = homeItems.filter(
      (h) => h.parent_home_item_id === container.id
    );

    // Collect descendants to avoid showing self/descendants as add candidates
    const descendantIds = new Set<string>([container.id]);
    const stack = [container.id];
    while (stack.length > 0) {
      const id = stack.pop()!;
      for (const h of homeItems) {
        if (h.parent_home_item_id === id && !descendantIds.has(h.id)) {
          descendantIds.add(h.id);
          stack.push(h.id);
        }
      }
    }

    const addableItems = homeItems.filter((cand) => {
      if (descendantIds.has(cand.id)) return false;
      if (cand.parent_home_item_id === container.id) return false;
      const cg = gearById.get(cand.gear_id);
      return canTierContain(containerGear, cg, 'home');
    });

    const isContainerLoaded = loadedHomeMap.has(container.id);
    const tier: StorageTier = containerGear.storage_tier ?? 'large';

    return (
      <div className="modal-backdrop" onClick={() => openStorageModal(null)}>
        <div
          className="modal-box modal-box-wide"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header">
            <div style={{ minWidth: 0 }}>
              <div className="modal-breadcrumbs">
                <span>家</span>
                {breadcrumbs.map((bc) => (
                  <span key={bc.id} className="crumb-item">
                    <ChevronRight size={12} />
                    <button
                      className={bc.id === container.id ? 'active' : ''}
                      onClick={() =>
                        openStorageModal({ context: 'home', containerId: bc.id })
                      }
                    >
                      {bc.label}
                    </button>
                  </span>
                ))}
              </div>
              <h3 className="modal-title-inline">
                <span
                  className="color-dot"
                  style={{
                    backgroundColor: container.color_override || containerGear.color,
                  }}
                />
                <span className={`tier-badge tier-${tier}`}>
                  {STORAGE_TIER_LABELS[tier]}
                </span>
                {container.label}
              </h3>
              <p className="modal-sub">
                サイズ {containerGear.packed_w_cm}×{containerGear.packed_d_cm}×
                {containerGear.packed_h_cm}cm ・ 収納中 {children.length}個
              </p>
            </div>
            <button className="icon-btn" onClick={() => openStorageModal(null)}>
              <X size={18} />
            </button>
          </div>

          <div className="modal-body">
            {/* Whole-container 1-click Carry Out */}
            <div className="sc-top-bar">
              <button
                className={`btn btn-xs ${
                  isContainerLoaded ? 'btn-amber' : 'btn-primary'
                }`}
                disabled={!activePreset}
                onClick={() => toggleHomeItemCarryOut(container.id)}
              >
                {isContainerLoaded ? (
                  <>
                    <Undo2 size={13} /> この収納ごと家へ戻す
                  </>
                ) : (
                  <>
                    <Car size={13} /> この収納ごと車載へ積む（中身も一緒）
                  </>
                )}
              </button>
              {container.parent_home_item_id && (
                <button
                  className="btn btn-xs"
                  onClick={() => reparentHomeItem(container.id, null)}
                >
                  <ArrowUpRight size={13} /> 親収納から外へ出す
                </button>
              )}
              <button
                className="btn btn-xs"
                onClick={() => {
                  openStorageModal(null);
                  setTapPlaceTarget({ kind: 'homeItem', id: container.id });
                }}
              >
                タップ移動
              </button>
              <button
                className="btn btn-xs"
                onClick={() => {
                  openStorageModal(null);
                  openPopup({ kind: 'homeItem', id: container.id });
                }}
              >
                スペック・詳細
              </button>
            </div>

            {/* Contents Visual Card Grid */}
            <h4 className="modal-section-title">
              中に入っているギア ({children.length})
            </h4>
            {children.length === 0 ? (
              <div className="empty-state">
                まだ空です。下の一覧からタップして中に入れられます。
              </div>
            ) : (
              <div className="vcard-grid">
                {children.map((child) => {
                  const cg = gearById.get(child.gear_id);
                  if (!cg) return null;
                  const childTier: StorageTier = cg.storage_tier ?? 'item';
                  const subCount = homeItems.filter(
                    (h) => h.parent_home_item_id === child.id
                  ).length;
                  const isSubContainer = isStorageContainerGear(cg);
                  const isChildLoaded = loadedHomeMap.has(child.id);

                  return (
                    <div
                      key={child.id}
                      className={`vcard ${isChildLoaded ? 'vcard-ghost' : ''}`}
                    >
                      <div
                        className="vcard-bar"
                        style={{
                          backgroundColor: child.color_override || cg.color,
                        }}
                      />
                      <div className="vcard-body">
                        <div className="vcard-head">
                          <span className={`tier-badge tier-${childTier}`}>
                            {STORAGE_TIER_LABELS[childTier]}
                          </span>
                          {isChildLoaded && (
                            <span className="pill pill-car">車載中</span>
                          )}
                        </div>
                        <div className="vcard-title">{child.label || cg.name}</div>
                        <div className="vcard-dim">
                          {cg.packed_w_cm}×{cg.packed_d_cm}×{cg.packed_h_cm}cm
                        </div>
                        <div className="vcard-actions">
                          {isSubContainer && (
                            <button
                              className="btn btn-xs btn-active"
                              onClick={() =>
                                openStorageModal({
                                  context: 'home',
                                  containerId: child.id,
                                })
                              }
                            >
                              <PackageOpen size={12} /> 中 ({subCount})
                            </button>
                          )}
                          <button
                            className="btn btn-xs"
                            onClick={() =>
                              reparentHomeItem(
                                child.id,
                                container.parent_home_item_id ?? null
                              )
                            }
                          >
                            <ArrowUpRight size={12} /> 出す
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Addable Items Visual Card Picker */}
            <h4 className="modal-section-title">
              <FolderInput size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              タップしてこの中に入れる（{addableItems.length}件）
            </h4>
            {addableItems.length === 0 ? (
              <div className="empty-state">
                この収納に入れられる他アイテムはありません。
              </div>
            ) : (
              <div className="vcard-grid vcard-grid-compact">
                {addableItems.map((cand) => {
                  const cg = gearById.get(cand.gear_id);
                  if (!cg) return null;
                  const cTier: StorageTier = cg.storage_tier ?? 'item';
                  const currentParent = cand.parent_home_item_id
                    ? homeItems.find((h) => h.id === cand.parent_home_item_id)
                    : undefined;

                  return (
                    <button
                      key={cand.id}
                      className="vcard vcard-pick"
                      onClick={() => reparentHomeItem(cand.id, container.id)}
                    >
                      <div
                        className="vcard-bar"
                        style={{
                          backgroundColor: cand.color_override || cg.color,
                        }}
                      />
                      <div className="vcard-body">
                        <div className="vcard-head">
                          <span className={`tier-badge tier-${cTier}`}>
                            {STORAGE_TIER_LABELS[cTier]}
                          </span>
                          <Plus size={13} />
                        </div>
                        <div className="vcard-title">{cand.label || cg.name}</div>
                        <div className="vcard-dim">
                          {currentParent
                            ? `現在: ${currentParent.label}の中`
                            : '現在: 直置き'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LOADING / SETUP CONTEXT (placements hierarchy)
  // =========================================================================
  const mode = storageModalTarget.context;
  const modePlacements = placements.filter((p) => p.mode === mode);
  const container = modePlacements.find(
    (p) => p.id === storageModalTarget.containerId
  );
  if (!container) return null;
  const containerGear = gearById.get(container.gear_id);
  if (!containerGear) return null;

  const breadcrumbs: Placement[] = [];
  let curP: Placement | undefined = container;
  const seenP = new Set<string>();
  while (curP && !seenP.has(curP.id)) {
    seenP.add(curP.id);
    breadcrumbs.unshift(curP);
    curP = curP.parent_placement_id
      ? modePlacements.find((p) => p.id === curP!.parent_placement_id)
      : undefined;
  }

  const children = modePlacements.filter(
    (p) => p.parent_placement_id === container.id
  );

  const descendantIds = new Set<string>([container.id]);
  const stackP = [container.id];
  while (stackP.length > 0) {
    const id = stackP.pop()!;
    for (const p of modePlacements) {
      if (p.parent_placement_id === id && !descendantIds.has(p.id)) {
        descendantIds.add(p.id);
        stackP.push(p.id);
      }
    }
  }

  const addablePlacements = modePlacements.filter((cand) => {
    if (descendantIds.has(cand.id)) return false;
    if (cand.parent_placement_id === container.id) return false;
    const cg = gearById.get(cand.gear_id);
    return canTierContain(containerGear, cg, mode);
  });

  const tier: StorageTier = containerGear.storage_tier ?? 'large';
  const isContainerDeployed =
    mode === 'loading' && deployedLoadingMap.has(container.id);

  return (
    <div className="modal-backdrop" onClick={() => openStorageModal(null)}>
      <div
        className="modal-box modal-box-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <div className="modal-breadcrumbs">
              <span>{mode === 'loading' ? '車載' : 'キャンプ場'}</span>
              {breadcrumbs.map((bc) => (
                <span key={bc.id} className="crumb-item">
                  <ChevronRight size={12} />
                  <button
                    className={bc.id === container.id ? 'active' : ''}
                    onClick={() =>
                      openStorageModal({ context: mode, containerId: bc.id })
                    }
                  >
                    {bc.label}
                  </button>
                </span>
              ))}
            </div>
            <h3 className="modal-title-inline">
              <span
                className="color-dot"
                style={{
                  backgroundColor: container.color_override || containerGear.color,
                }}
              />
              <span className={`tier-badge tier-${tier}`}>
                {containerGear.shape_preset === 'shanty_r'
                  ? 'テント幕内'
                  : STORAGE_TIER_LABELS[tier]}
              </span>
              {container.label}
            </h3>
            <p className="modal-sub">
              収納・配置中 {children.length}個
            </p>
          </div>
          <button className="icon-btn" onClick={() => openStorageModal(null)}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="sc-top-bar">
            {mode === 'loading' && (
              <button
                className={`btn btn-xs ${
                  isContainerDeployed ? 'btn-amber' : 'btn-primary'
                }`}
                onClick={() => toggleLoadingPlacementDeployToCamp(container.id)}
              >
                <Tent size={13} />
                {isContainerDeployed
                  ? 'キャンプ場から車へ片付ける'
                  : 'この収納をキャンプ場へ展開'}
              </button>
            )}
            <button
              className="btn btn-xs"
              onClick={() => {
                openStorageModal(null);
                setTapPlaceTarget({ kind: 'placement', id: container.id });
              }}
            >
              タップ移動
            </button>
            <button
              className="btn btn-xs"
              onClick={() => {
                openStorageModal(null);
                openPopup({ kind: 'placement', id: container.id });
              }}
            >
              スペック・詳細
            </button>
          </div>

          <h4 className="modal-section-title">
            中に入っているギア ({children.length})
          </h4>
          {children.length === 0 ? (
            <div className="empty-state">
              中は空です。下からタップして中に入れられます。
            </div>
          ) : (
            <div className="vcard-grid">
              {children.map((child) => {
                const cg = gearById.get(child.gear_id);
                if (!cg) return null;
                const cTier: StorageTier = cg.storage_tier ?? 'item';
                const subCount = modePlacements.filter(
                  (p) => p.parent_placement_id === child.id
                ).length;
                const isSubContainer = isStorageContainerGear(cg);
                const isChildDeployed =
                  mode === 'loading' && deployedLoadingMap.has(child.id);

                return (
                  <div
                    key={child.id}
                    className={`vcard ${isChildDeployed ? 'vcard-ghost' : ''}`}
                  >
                    <div
                      className="vcard-bar"
                      style={{
                        backgroundColor: child.color_override || cg.color,
                      }}
                    />
                    <div className="vcard-body">
                      <div className="vcard-head">
                        <span className={`tier-badge tier-${cTier}`}>
                          {STORAGE_TIER_LABELS[cTier]}
                        </span>
                        {isChildDeployed && (
                          <span className="pill pill-setup">展開中</span>
                        )}
                      </div>
                      <div className="vcard-title">{child.label || cg.name}</div>
                      <div className="vcard-dim">
                        {cg.packed_w_cm}×{cg.packed_d_cm}×{cg.packed_h_cm}cm
                      </div>
                      <div className="vcard-actions">
                        {isSubContainer && (
                          <button
                            className="btn btn-xs btn-active"
                            onClick={() =>
                              openStorageModal({
                                context: mode,
                                containerId: child.id,
                              })
                            }
                          >
                            <PackageOpen size={12} /> 中 ({subCount})
                          </button>
                        )}
                        {mode === 'loading' && (
                          <button
                            className={`btn btn-xs ${
                              isChildDeployed ? 'btn-amber' : 'btn-primary'
                            }`}
                            onClick={() =>
                              toggleLoadingPlacementDeployToCamp(child.id)
                            }
                          >
                            <Tent size={12} />
                            {isChildDeployed ? '片付' : '展開'}
                          </button>
                        )}
                        <button
                          className="btn btn-xs"
                          onClick={() =>
                            reparentPlacement(
                              child.id,
                              container.parent_placement_id ?? null
                            )
                          }
                        >
                          <ArrowUpRight size={12} /> 出す
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {addablePlacements.length > 0 && (
            <>
              <h4 className="modal-section-title">
                同じ空間の他ギアを中に入れる ({addablePlacements.length})
              </h4>
              <div className="vcard-grid vcard-grid-compact">
                {addablePlacements.map((cand) => {
                  const cg = gearById.get(cand.gear_id);
                  if (!cg) return null;
                  const cTier: StorageTier = cg.storage_tier ?? 'item';
                  return (
                    <button
                      key={cand.id}
                      className="vcard vcard-pick"
                      onClick={() => reparentPlacement(cand.id, container.id)}
                    >
                      <div
                        className="vcard-bar"
                        style={{
                          backgroundColor: cand.color_override || cg.color,
                        }}
                      />
                      <div className="vcard-body">
                        <div className="vcard-head">
                          <span className={`tier-badge tier-${cTier}`}>
                            {STORAGE_TIER_LABELS[cTier]}
                          </span>
                          <Plus size={13} />
                        </div>
                        <div className="vcard-title">{cand.label || cg.name}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <h4 className="modal-section-title">カタログから新規追加</h4>
          <div className="chip-wrap">
            {gearCatalog
              .filter((g) => canTierContain(containerGear, g, mode))
              .map((g) => (
                <button
                  key={g.id}
                  className="chip"
                  onClick={() => addPlacement(g.id, container.id)}
                >
                  <span
                    className="color-dot"
                    style={{ backgroundColor: g.color }}
                  />
                  + {g.name}
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
