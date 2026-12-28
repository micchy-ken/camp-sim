import { useMemo, useState } from 'react';
import {
  ListTree,
  LayoutList,
  Plus,
  Car,
  Tent,
  PackageOpen,
  Copy,
  Pencil,
  Trash2,
  Search,
  ChevronDown,
  ChevronRight,
  BookmarkCheck,
  Truck,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  STORAGE_TIER_LABELS,
  canTierContain,
  computeDeployedHomeItemMap,
  computeLoadedHomeItemMap,
  isStorageContainerGear,
  type HomeItem,
  type StorageTier,
} from '../../types';

type StatusFilter = 'all' | 'home_only' | 'loaded' | 'deployed';
type TierFilter = 'all' | StorageTier;

export function GearListView() {
  const {
    gearCatalog,
    homeItems,
    homeShelves,
    placements,
    activePreset,
    vehicles,
    setEditingGear,
    setVehicleModalOpen,
    openStorageModal,
    reparentHomeItem,
    toggleHomeItemCarryOut,
    toggleHomeItemDeployToCamp,
    duplicateHomeItem,
    deleteHomeItem,
    addHomeItem,
  } = useCampStore();

  const [listMode, setListMode] = useState<'tree' | 'flat'>('tree');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );
  const shelfById = useMemo(
    () => new Map(homeShelves.map((s) => [s.id, s])),
    [homeShelves]
  );

  const loadedMap = useMemo(
    () => computeLoadedHomeItemMap(homeItems, placements),
    [homeItems, placements]
  );
  const deployedMap = useMemo(
    () => computeDeployedHomeItemMap(homeItems, placements),
    [homeItems, placements]
  );

  const activeVehicle = activePreset?.vehicle_id
    ? vehicles.find((v) => v.id === activePreset.vehicle_id)
    : undefined;

  const childrenMap = useMemo(() => {
    const map = new Map<string, HomeItem[]>();
    for (const it of homeItems) {
      if (it.parent_home_item_id) {
        const arr = map.get(it.parent_home_item_id) ?? [];
        arr.push(it);
        map.set(it.parent_home_item_id, arr);
      }
    }
    return map;
  }, [homeItems]);

  const counts = useMemo(() => {
    let loaded = 0;
    let deployed = 0;
    let homeOnly = 0;
    for (const it of homeItems) {
      const isL = loadedMap.has(it.id);
      const isD = deployedMap.has(it.id);
      if (isL) loaded++;
      if (isD) deployed++;
      if (!isL && !isD) homeOnly++;
    }
    return { total: homeItems.length, homeOnly, loaded, deployed };
  }, [homeItems, loadedMap, deployedMap]);

  const matchesFilter = (it: HomeItem): boolean => {
    const g = gearById.get(it.gear_id);
    if (!g) return false;
    const tier: StorageTier = g.storage_tier ?? 'item';
    if (tierFilter !== 'all' && tier !== tierFilter) return false;

    const isL = loadedMap.has(it.id);
    const isD = deployedMap.has(it.id);
    if (statusFilter === 'home_only' && (isL || isD)) return false;
    if (statusFilter === 'loaded' && !isL) return false;
    if (statusFilter === 'deployed' && !isD) return false;

    const q = query.trim().toLowerCase();
    if (q) {
      const hay = `${it.label} ${g.name} ${g.category} ${g.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  // In tree mode, show root items that match OR have a descendant that matches
  const subtreeMatches = (it: HomeItem): boolean => {
    if (matchesFilter(it)) return true;
    const kids = childrenMap.get(it.id) ?? [];
    return kids.some((k) => subtreeMatches(k));
  };

  const validHomeIds = useMemo(
    () => new Set(homeItems.map((i) => i.id)),
    [homeItems]
  );

  const rootItems = useMemo(
    () =>
      homeItems.filter(
        (it) =>
          (!it.parent_home_item_id || !validHomeIds.has(it.parent_home_item_id)) &&
          subtreeMatches(it)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [homeItems, validHomeIds, tierFilter, statusFilter, query, loadedMap, deployedMap]
  );

  const flatItems = useMemo(
    () => homeItems.filter(matchesFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [homeItems, tierFilter, statusFilter, query, loadedMap, deployedMap]
  );

  // Eligible parent storage containers for a given item
  const getEligibleParents = (item: HomeItem): HomeItem[] => {
    const childGear = gearById.get(item.gear_id);
    if (!childGear) return [];
    return homeItems.filter((cand) => {
      if (cand.id === item.id) return false;
      const parentGear = gearById.get(cand.gear_id);
      return canTierContain(parentGear, childGear, 'home');
    });
  };

  const renderRow = (item: HomeItem, depth = 0) => {
    const gear = gearById.get(item.gear_id);
    if (!gear) return null;

    const kids = childrenMap.get(item.id) ?? [];
    const isContainer = isStorageContainerGear(gear);
    const isCollapsed = collapsed[item.id] ?? false;
    const isLoaded = loadedMap.has(item.id);
    const isDeployed = deployedMap.has(item.id);
    const shelf = item.shelf_id ? shelfById.get(item.shelf_id) : undefined;
    const eligibleParents = getEligibleParents(item);
    const tier: StorageTier = gear.storage_tier ?? 'item';
    const hasCarMem = Boolean(item.memory?.car);
    const hasCampMem = Boolean(item.memory?.camp);

    return (
      <div key={item.id} className="gl-node">
        <div
          className={`gl-row ${isLoaded ? 'gl-row-loaded' : ''} ${
            isDeployed ? 'gl-row-deployed' : ''
          }`}
          style={{ marginLeft: listMode === 'tree' ? depth * 18 : 0 }}
        >
          <div className="gl-row-main">
            {listMode === 'tree' && (
              <button
                className="icon-btn"
                style={{
                  visibility: kids.length > 0 || isContainer ? 'visible' : 'hidden',
                }}
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [item.id]: !isCollapsed }))
                }
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
            )}

            <span
              className="color-dot"
              style={{ backgroundColor: item.color_override || gear.color }}
            />

            <div className="gl-row-info">
              <div className="gl-row-title-line">
                <span className={`tier-badge tier-${tier}`}>
                  {STORAGE_TIER_LABELS[tier]}
                </span>
                <strong className="gl-row-name">{item.label || gear.name}</strong>
                {isLoaded && <span className="pill pill-car">車載中</span>}
                {isDeployed && <span className="pill pill-setup">展開中</span>}
                {(hasCarMem || hasCampMem) && (
                  <span
                    className="pill pill-muted"
                    title="前回の配置位置を記憶済み（ワンクリック復元対応）"
                  >
                    <BookmarkCheck size={11} /> 記憶あり
                  </span>
                )}
              </div>

              <div className="gl-row-sub">
                <span>
                  収納 {gear.packed_w_cm}×{gear.packed_d_cm}×{gear.packed_h_cm}cm
                </span>
                <span>
                  展開 {gear.deployed_w_cm}×{gear.deployed_d_cm}×{gear.deployed_h_cm}cm
                </span>
                <span>
                  家:{' '}
                  {item.parent_home_item_id
                    ? `${homeItems.find((h) => h.id === item.parent_home_item_id)?.label ?? '収納'}の中`
                    : shelf
                      ? `${shelf.name} ${item.tier_index + 1}段目`
                      : '床展示'}
                </span>
              </div>
            </div>
          </div>

          {/* Controls: Nest Selector + Container Modal + 1-Click Car/Camp */}
          <div className="gl-row-controls">
            {eligibleParents.length > 0 && (
              <select
                className="gl-parent-select"
                value={item.parent_home_item_id ?? ''}
                onChange={(e) =>
                  reparentHomeItem(
                    item.id,
                    e.target.value ? e.target.value : null
                  )
                }
                title="収納先をツリー移動"
              >
                <option value="">直置き（棚/床）</option>
                {eligibleParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    ↳ {p.label} の中
                  </option>
                ))}
              </select>
            )}

            {isContainer && (
              <button
                className="btn btn-xs btn-active"
                onClick={() =>
                  openStorageModal({ context: 'home', containerId: item.id })
                }
                title="中身をグラフィカルモーダルで管理"
              >
                <PackageOpen size={13} />
                中身 ({kids.length})
              </button>
            )}

            <button
              className={`btn btn-xs ${isLoaded ? 'btn-amber' : 'btn-primary'}`}
              disabled={!activePreset}
              onClick={() => toggleHomeItemCarryOut(item.id)}
              title={
                isLoaded
                  ? '車載から家へ戻す（位置を記憶）'
                  : 'ワンクリックで車載へ積む（前回位置を復元）'
              }
            >
              <Car size={12} />
              {isLoaded ? '家へ戻す' : '車へ積む'}
            </button>

            <button
              className={`btn btn-xs ${isDeployed ? 'btn-amber' : ''}`}
              disabled={!activePreset}
              onClick={() => toggleHomeItemDeployToCamp(item.id)}
              title={
                isDeployed
                  ? 'キャンプ場から片付ける（位置を記憶）'
                  : 'ワンクリックでキャンプ場へ展開（前回位置を復元）'
              }
            >
              <Tent size={12} />
              {isDeployed ? '片付ける' : '展開'}
            </button>

            <button
              className="icon-btn"
              title="同じギアをもう1個追加（複製）"
              onClick={() => duplicateHomeItem(item.id)}
            >
              <Copy size={13} />
            </button>

            <button
              className="icon-btn"
              title="ギアのスペック・種別を編集"
              onClick={() => setEditingGear(gear)}
            >
              <Pencil size={13} />
            </button>

            <button
              className="icon-btn danger"
              title="この所有ギアを削除"
              onClick={() => {
                if (window.confirm(`「${item.label}」を所有ギアから削除しますか？`)) {
                  deleteHomeItem(item.id);
                }
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {listMode === 'tree' &&
          !isCollapsed &&
          kids
            .filter((k) => subtreeMatches(k))
            .map((child) => renderRow(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="gl-workspace">
      {/* Header & KPI Bar */}
      <div className="gl-header">
        <div>
          <h2 className="gl-title">
            <ListTree size={19} />
            ギア一覧（所有個体・大/中収納ツリー管理）
          </h2>
          <p className="gl-subtitle">
            現在のパッキング:{' '}
            <strong>{activePreset?.name ?? '未選択'}</strong>
            {activeVehicle && (
              <>
                {' '}
                / 車種: <strong>{activeVehicle.name}</strong>（
                {activeVehicle.cargo_w_cm}×{activeVehicle.cargo_d_cm}×
                {activeVehicle.cargo_h_cm}cm）
              </>
            )}
          </p>
        </div>

        <div className="gl-header-actions">
          <div className="gl-kpis">
            <span className="pill pill-muted">総数: {counts.total}</span>
            <span className="pill pill-home">家のみ: {counts.homeOnly}</span>
            <span className="pill pill-car">車載中: {counts.loaded}</span>
            <span className="pill pill-setup">展開中: {counts.deployed}</span>
          </div>
          <button
            className="btn"
            onClick={() => setVehicleModalOpen(true)}
          >
            <Truck size={14} />
            車種管理
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setEditingGear('new')}
          >
            <Plus size={14} />
            新規ギア登録
          </button>
        </div>
      </div>

      {/* Filter & View Switcher Toolbar */}
      <div className="gl-toolbar">
        <div className="gl-toolbar-group">
          <div className="segmented segmented-sm">
            <button
              className={listMode === 'tree' ? 'active' : ''}
              onClick={() => setListMode('tree')}
            >
              <ListTree size={13} />
              ツリー
            </button>
            <button
              className={listMode === 'flat' ? 'active' : ''}
              onClick={() => setListMode('flat')}
            >
              <LayoutList size={13} />
              フラット
            </button>
          </div>

          <div className="gl-filter-pills">
            {(
              [
                ['all', '全種別'],
                ['large', '大収納'],
                ['medium', '中収納'],
                ['item', '通常ギア'],
              ] as [TierFilter, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                className={`chip ${tierFilter === val ? 'active' : ''}`}
                onClick={() => setTierFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="gl-filter-pills">
            {(
              [
                ['all', '全状態'],
                ['home_only', '家のみ'],
                ['loaded', '車載中'],
                ['deployed', '展開中'],
              ] as [StatusFilter, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                className={`chip ${statusFilter === val ? 'active' : ''}`}
                onClick={() => setStatusFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="search-input-wrap">
          <Search size={13} />
          <input
            type="text"
            placeholder="ギア名・カテゴリで検索..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Main List */}
      <div className="gl-list">
        {listMode === 'tree' ? (
          rootItems.length === 0 ? (
            <div className="empty-state">
              該当するギアがありません。右上の「新規ギア登録」から追加してください。
            </div>
          ) : (
            rootItems.map((root) => renderRow(root, 0))
          )
        ) : flatItems.length === 0 ? (
          <div className="empty-state">該当するギアがありません。</div>
        ) : (
          flatItems.map((item) => renderRow(item, 0))
        )}

        {/* Quick Catalog Add Strip if a catalog template has 0 instances in home */}
        {gearCatalog.some((g) => !homeItems.some((h) => h.gear_id === g.id)) && (
          <div className="gl-unplaced-catalog">
            <span>カタログにある未所有ギアを家へ追加:</span>
            {gearCatalog
              .filter((g) => !homeItems.some((h) => h.gear_id === g.id))
              .map((g) => (
                <button
                  key={g.id}
                  className="btn btn-xs"
                  onClick={() => addHomeItem(g.id, { displayState: 'packed' })}
                >
                  + {g.name}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
