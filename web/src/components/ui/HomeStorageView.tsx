import { useMemo, useState } from 'react';
import {
  Layers,
  Box,
  Plus,
  Car,
  Tent,
  Undo2,
  Trash2,
  Pencil,
  Maximize2,
  Minimize2,
  Sparkles,
  Flame,
  Move,
  RotateCw,
  ArrowRight,
  X,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  COLOR_PALETTE,
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  type ShelfStyle,
} from '../../types';
import { HomeStorageCanvas } from '../scene/HomeStorageCanvas';

export function HomeStorageView() {
  const [leftTab, setLeftTab] = useState<'room' | 'add'>('room');

  const {
    gearCatalog,
    placements,
    homeShelves,
    homeItems,
    activePreset,
    selectedHomeItemId,
    selectedHomeShelfId,
    gizmoMode,
    mobileDrawer,
    setMobileDrawer,
    setGizmoMode,
    setViewMode,
    setEditingGear,
    selectHomeItem,
    selectHomeShelf,
    addHomeShelf,
    updateHomeShelf,
    deleteHomeShelf,
    addHomeItem,
    updateHomeItem,
    deleteHomeItem,
    toggleHomeItemCarryOut,
    moveHomeItemToFloorDisplay,
    moveHomeItemToShelf,
  } = useCampStore();

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const loadedMap = useMemo(
    () => computeLoadedHomeItemMap(homeItems, placements),
    [homeItems, placements]
  );

  const selectedItem = homeItems.find((i) => i.id === selectedHomeItemId);
  const selectedItemGear = selectedItem
    ? gearById.get(selectedItem.gear_id)
    : undefined;
  const selectedShelf = homeShelves.find((s) => s.id === selectedHomeShelfId);
  const itemParentShelf = selectedItem?.shelf_id
    ? homeShelves.find((s) => s.id === selectedItem.shelf_id)
    : undefined;

  const floorItems = useMemo(
    () =>
      homeItems.filter(
        (it) => !it.shelf_id || !homeShelves.some((s) => s.id === it.shelf_id)
      ),
    [homeItems, homeShelves]
  );

  const carriedCount = loadedMap.size;
  const atHomeCount = homeItems.length - carriedCount;

  const rotateItemBy = (delta: number) => {
    if (!selectedItem) return;
    let deg = (selectedItem.rot_y + delta) % 360;
    if (deg > 180) deg -= 360;
    if (deg < -180) deg += 360;
    updateHomeItem(selectedItem.id, { rot_y: Math.round(deg) });
  };

  const rotateShelfBy = (delta: number) => {
    if (!selectedShelf) return;
    let deg = (selectedShelf.rot_y + delta) % 360;
    if (deg > 180) deg -= 360;
    if (deg < -180) deg += 360;
    updateHomeShelf(selectedShelf.id, { rot_y: Math.round(deg) });
  };

  return (
    <div className="workspace">
      {/* LEFT SIDEBAR: Shelves, Items, & Add from Catalog */}
      <aside
        className={`sidebar sidebar-left ${mobileDrawer === 'left' ? 'mobile-open' : ''}`}
      >
        <div className="mobile-sheet-header">
          <strong>家の棚・ギア追加</strong>
          <button className="icon-btn" onClick={() => setMobileDrawer('none')}>
            <X size={18} />
          </button>
        </div>
        <div className="panel-tabs">
          <button
            className={leftTab === 'room' ? 'active' : ''}
            onClick={() => setLeftTab('room')}
          >
            <Layers size={14} />
            棚・収納 ({homeItems.length})
          </button>
          <button
            className={leftTab === 'add' ? 'active' : ''}
            onClick={() => setLeftTab('add')}
          >
            <Box size={14} />
            ギア追加 ({gearCatalog.length})
          </button>
        </div>

        {leftTab === 'room' ? (
          <div className="panel-body">
            <div className="subtoolbar">
              <button
                className="btn btn-primary btn-full"
                onClick={() => addHomeShelf()}
              >
                <Plus size={14} />
                新しい棚を作る
              </button>
            </div>

            <div className="helper-note">
              車載へ持ち出したギアは棚の上で<strong>半透明</strong>になります。
              「車載へ / 車載中」ボタンでワンクリック切替できます。
            </div>

            <div className="scroll-list">
              {/* Each Shelf Group */}
              {homeShelves.map((shelf) => {
                const shelfItems = homeItems
                  .filter((i) => i.shelf_id === shelf.id)
                  .sort((a, b) => b.tier_index - a.tier_index);
                const isShelfSel = selectedHomeShelfId === shelf.id;

                return (
                  <div key={shelf.id} className="shelf-group">
                    <div
                      className={`shelf-group-header ${isShelfSel ? 'selected' : ''}`}
                      onClick={() => selectHomeShelf(shelf.id)}
                    >
                      <Layers size={13} />
                      <div className="list-row-text">
                        <div className="list-row-title">{shelf.name}</div>
                        <div className="list-row-sub">
                          {shelf.tiers}段・{shelf.width_cm}×{shelf.depth_cm}cm ({shelfItems.length}個)
                        </div>
                      </div>
                    </div>

                    {shelfItems.length === 0 ? (
                      <div className="shelf-empty-hint">
                        この棚は空です（「ギア追加」から配置）
                      </div>
                    ) : (
                      shelfItems.map((item) => {
                        const gear = gearById.get(item.gear_id);
                        const isCarried = loadedMap.has(item.id);
                        const isSel = selectedHomeItemId === item.id;

                        return (
                          <div
                            key={item.id}
                            className={`list-row ${isSel ? 'selected' : ''} ${
                              isCarried ? 'row-carried' : ''
                            }`}
                            style={{ paddingLeft: 14 }}
                            onClick={() => selectHomeItem(item.id)}
                          >
                            <span
                              className="color-dot"
                              style={{
                                backgroundColor:
                                  item.color_override || gear?.color || '#888',
                                opacity: isCarried ? 0.35 : 1,
                              }}
                            />
                            <div className="list-row-text">
                              <div className="list-row-title">
                                {item.label || gear?.name}
                              </div>
                              <div className="list-row-sub">
                                {item.tier_index + 1}段目・
                                {item.display_state === 'packed'
                                  ? '収納'
                                  : '展開飾り'}
                              </div>
                            </div>
                            <button
                              className={`btn btn-xs ${
                                isCarried ? 'btn-active' : ''
                              }`}
                              disabled={!activePreset}
                              title={
                                isCarried
                                  ? '車載中（クリックで家に戻す）'
                                  : 'ワンクリックで車載へ持ち出す'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleHomeItemCarryOut(item.id);
                              }}
                            >
                              {isCarried ? '車載中' : '車載へ'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}

              {/* Floor / Showcase Display Area Group */}
              <div className="shelf-group">
                <div className="shelf-group-header">
                  <Sparkles size={13} />
                  <div className="list-row-text">
                    <div className="list-row-title">床・展示スペース</div>
                    <div className="list-row-sub">
                      取り出して飾っているギア ({floorItems.length}個)
                    </div>
                  </div>
                </div>

                {floorItems.length === 0 ? (
                  <div className="shelf-empty-hint">
                    展示中のギアはありません
                  </div>
                ) : (
                  floorItems.map((item) => {
                    const gear = gearById.get(item.gear_id);
                    const isCarried = loadedMap.has(item.id);
                    const isSel = selectedHomeItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`list-row ${isSel ? 'selected' : ''} ${
                          isCarried ? 'row-carried' : ''
                        }`}
                        style={{ paddingLeft: 14 }}
                        onClick={() => selectHomeItem(item.id)}
                      >
                        <span
                          className="color-dot"
                          style={{
                            backgroundColor:
                              item.color_override || gear?.color || '#888',
                            opacity: isCarried ? 0.35 : 1,
                          }}
                        />
                        <div className="list-row-text">
                          <div className="list-row-title">
                            {item.label || gear?.name}
                          </div>
                          <div className="list-row-sub">
                            床・
                            {item.display_state === 'packed' ? '収納' : '展開飾り'}
                          </div>
                        </div>
                        <button
                          className={`btn btn-xs ${
                            isCarried ? 'btn-active' : ''
                          }`}
                          disabled={!activePreset}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleHomeItemCarryOut(item.id);
                          }}
                        >
                          {isCarried ? '車載中' : '車載へ'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Tab 2: Add Gear to Shelf or Display Floor */
          <div className="panel-body">
            <div className="subtoolbar">
              <button
                className="btn btn-primary btn-full"
                onClick={() => setEditingGear('new')}
              >
                <Plus size={14} />
                新規ギアをカタログ登録
              </button>
            </div>

            <div className="helper-note">
              {selectedShelf
                ? `選択中の棚「${selectedShelf.name}」へ収納できます`
                : '「棚に収納」または「床に飾る」で家の倉庫へ配置します'}
            </div>

            <div className="scroll-list">
              {gearCatalog.map((gear) => {
                const countInHome = homeItems.filter(
                  (i) => i.gear_id === gear.id
                ).length;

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
                          倉庫内: {countInHome}個・収納 {gear.packed_w_cm}×
                          {gear.packed_d_cm}×{gear.packed_h_cm}cm
                        </div>
                      </div>
                      <button
                        className="icon-btn"
                        title="ギア詳細を編集"
                        onClick={() => setEditingGear(gear)}
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
                    <div className="catalog-actions">
                      <button
                        className="btn btn-xs btn-primary"
                        onClick={() =>
                          addHomeItem(gear.id, {
                            shelfId:
                              selectedShelf?.id ?? homeShelves[0]?.id ?? null,
                            tierIndex: 0,
                            displayState: 'packed',
                          })
                        }
                      >
                        + 棚に収納
                      </button>
                      <button
                        className="btn btn-xs"
                        onClick={() =>
                          addHomeItem(gear.id, {
                            shelfId: null,
                            tierIndex: 0,
                            displayState: 'deployed',
                          })
                        }
                      >
                        + 床に展開飾り
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* CENTER: 3D GRAPHICAL HOME STORAGE ROOM */}
      <HomeStorageCanvas />

      {/* RIGHT INSPECTOR: Selected Item or Selected Shelf or Room Overview */}
      <aside
        className={`sidebar sidebar-right ${mobileDrawer === 'right' ? 'mobile-open' : ''}`}
      >
        <div className="mobile-sheet-header">
          <strong>家の収納・編集</strong>
          <button className="icon-btn" onClick={() => setMobileDrawer('none')}>
            <X size={18} />
          </button>
        </div>
        {selectedItem && selectedItemGear ? (
          <>
            {/* Carry-out Section */}
            <section className="inspector-section">
              <div className="section-title-row">
                <h3 className="section-title" style={{ margin: 0 }}>
                  車載持ち出し（連動）
                </h3>
                <span
                  className={`pill ${
                    loadedMap.has(selectedItem.id) ? 'pill-car' : 'pill-home'
                  }`}
                >
                  {loadedMap.has(selectedItem.id)
                    ? '車載中（半透明）'
                    : '家に保管中'}
                </span>
              </div>

              <div className="inspector-form">
                <button
                  className={`btn btn-full ${
                    loadedMap.has(selectedItem.id) ? 'btn-amber' : 'btn-primary'
                  }`}
                  disabled={!activePreset}
                  onClick={() => toggleHomeItemCarryOut(selectedItem.id)}
                >
                  {loadedMap.has(selectedItem.id) ? (
                    <>
                      <Undo2 size={14} />
                      車載から家に戻す（実体化）
                    </>
                  ) : (
                    <>
                      <Car size={14} />
                      車載へ持ち出す（半透明化）
                    </>
                  )}
                </button>

                {!loadedMap.has(selectedItem.id) && (
                  <button
                    className="btn btn-xs btn-full"
                    disabled={!activePreset}
                    onClick={() =>
                      toggleHomeItemCarryOut(selectedItem.id, {
                        alsoSetup: true,
                      })
                    }
                  >
                    <Tent size={13} />
                    車載＋設営の両方へ持ち出す
                  </button>
                )}
              </div>
            </section>

            {/* Independent Storage Display State */}
            <section className="inspector-section">
              <h3 className="section-title">家での状態（車載・設営と別管理）</h3>
              <div className="inspector-form">
                <div className="chip-grid">
                  <button
                    className={`chip ${
                      selectedItem.display_state === 'packed' ? 'active' : ''
                    }`}
                    onClick={() =>
                      updateHomeItem(selectedItem.id, {
                        display_state: 'packed',
                      })
                    }
                  >
                    <Minimize2 size={13} />
                    収納状態
                  </button>
                  <button
                    className={`chip ${
                      selectedItem.display_state === 'deployed' ? 'active' : ''
                    }`}
                    onClick={() =>
                      updateHomeItem(selectedItem.id, {
                        display_state: 'deployed',
                      })
                    }
                  >
                    <Maximize2 size={13} />
                    展開して飾る
                  </button>
                </div>

                {selectedItemGear.is_light_source && (
                  <button
                    className={`btn btn-xs btn-full ${
                      selectedItem.is_lit ? 'btn-amber' : ''
                    }`}
                    onClick={() =>
                      updateHomeItem(selectedItem.id, {
                        is_lit: !selectedItem.is_lit,
                      })
                    }
                  >
                    <Flame size={13} />
                    ランタン飾り点灯: {selectedItem.is_lit ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
            </section>

            {/* Placement Spot (Shelf & Tier vs Display Floor) */}
            <section className="inspector-section inspector-grow">
              <h3 className="section-title">置き場所・配置調整</h3>
              <div className="inspector-form">
                <label className="field">
                  <span className="field-label">ラベル名</span>
                  <input
                    type="text"
                    value={selectedItem.label}
                    onChange={(e) =>
                      updateHomeItem(selectedItem.id, { label: e.target.value })
                    }
                  />
                </label>

                <label className="field">
                  <span className="field-label">配置先（棚 / 床ディスプレイ）</span>
                  <select
                    value={selectedItem.shelf_id ?? ''}
                    onChange={(e) => {
                      const nextShelfId = e.target.value || null;
                      if (!nextShelfId) {
                        moveHomeItemToFloorDisplay(selectedItem.id);
                      } else {
                        const sh = homeShelves.find((s) => s.id === nextShelfId);
                        if (sh) {
                          updateHomeItem(selectedItem.id, {
                            shelf_id: sh.id,
                            tier_index: 0,
                            pos_x: 0,
                            pos_y: getShelfTierTopCm(sh, 0),
                            pos_z: 0,
                          });
                        }
                      }
                    }}
                  >
                    <option value="">床・展示スペース（取り出して飾る）</option>
                    {homeShelves.map((sh) => (
                      <option key={sh.id} value={sh.id}>
                        棚: {sh.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Tier Selector if on a Shelf */}
                {itemParentShelf && (
                  <div className="field">
                    <span className="field-label">棚の段（下から）</span>
                    <div className="chip-grid chip-grid-3">
                      {Array.from({ length: itemParentShelf.tiers }).map(
                        (_, idx) => (
                          <button
                            key={idx}
                            className={`chip ${
                              selectedItem.tier_index === idx ? 'active' : ''
                            }`}
                            onClick={() =>
                              updateHomeItem(selectedItem.id, {
                                tier_index: idx,
                                pos_y: getShelfTierTopCm(itemParentShelf, idx),
                              })
                            }
                          >
                            {idx + 1}段目
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                <div className="field">
                  <span className="field-label">3D操作ギズモ (G:移動 / R:回転)</span>
                  <div className="chip-grid">
                    <button
                      className={`chip ${gizmoMode === 'translate' ? 'active' : ''}`}
                      onClick={() => setGizmoMode('translate')}
                    >
                      <Move size={13} />
                      移動
                    </button>
                    <button
                      className={`chip ${gizmoMode === 'rotate' ? 'active' : ''}`}
                      onClick={() => setGizmoMode('rotate')}
                    >
                      <RotateCw size={13} />
                      回転
                    </button>
                  </div>
                </div>

                <div className="form-grid-3">
                  <label>
                    X (cm)
                    <input
                      type="number"
                      step={5}
                      value={selectedItem.pos_x}
                      onChange={(e) =>
                        updateHomeItem(selectedItem.id, {
                          pos_x: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>
                  <label>
                    Y (cm){itemParentShelf ? ' 棚固定' : ''}
                    <input
                      type="number"
                      step={5}
                      min={0}
                      disabled={Boolean(itemParentShelf)}
                      value={
                        itemParentShelf
                          ? getShelfTierTopCm(
                              itemParentShelf,
                              selectedItem.tier_index
                            )
                          : selectedItem.pos_y
                      }
                      onChange={(e) =>
                        updateHomeItem(selectedItem.id, {
                          pos_y: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                  <label>
                    Z (cm)
                    <input
                      type="number"
                      step={5}
                      value={selectedItem.pos_z}
                      onChange={(e) =>
                        updateHomeItem(selectedItem.id, {
                          pos_z: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>
                </div>

                <div className="field">
                  <div className="section-title-row" style={{ marginBottom: 4 }}>
                    <span className="field-label">
                      回転 Y: {selectedItem.rot_y}°
                    </span>
                  </div>
                  <div className="rot-btn-row">
                    <button className="btn btn-xs" onClick={() => rotateItemBy(-90)}>
                      -90°
                    </button>
                    <button className="btn btn-xs" onClick={() => rotateItemBy(-45)}>
                      -45°
                    </button>
                    <button
                      className="btn btn-xs"
                      onClick={() =>
                        updateHomeItem(selectedItem.id, { rot_y: 0 })
                      }
                    >
                      0°
                    </button>
                    <button className="btn btn-xs" onClick={() => rotateItemBy(45)}>
                      +45°
                    </button>
                    <button className="btn btn-xs" onClick={() => rotateItemBy(90)}>
                      +90°
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">カラー選択</span>
                  <div className="swatch-grid">
                    {COLOR_PALETTE.map((c) => (
                      <button
                        key={c.hex}
                        className={`swatch ${
                          (selectedItem.color_override ||
                            selectedItemGear.color) === c.hex
                            ? 'active'
                            : ''
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                        onClick={() =>
                          updateHomeItem(selectedItem.id, {
                            color_override: c.hex,
                          })
                        }
                      />
                    ))}
                  </div>
                </div>

                <button
                  className="btn btn-danger btn-full"
                  onClick={() => deleteHomeItem(selectedItem.id)}
                >
                  <Trash2 size={14} />
                  このアイテムを倉庫から削除
                </button>
              </div>
            </section>
          </>
        ) : selectedShelf ? (
          /* Selected Shelf Inspector */
          <section className="inspector-section inspector-grow">
            <h3 className="section-title">棚の設定を編集</h3>
            <div className="inspector-form">
              <label className="field">
                <span className="field-label">棚の名前</span>
                <input
                  type="text"
                  value={selectedShelf.name}
                  onChange={(e) =>
                    updateHomeShelf(selectedShelf.id, { name: e.target.value })
                  }
                />
              </label>

              <div className="field">
                <span className="field-label">棚のスタイル</span>
                <div className="chip-grid chip-grid-3">
                  {(
                    [
                      ['wood_steel', '木×鉄'],
                      ['metal', 'スチール'],
                      ['wood', 'ウッド'],
                    ] as [ShelfStyle, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      className={`chip ${
                        selectedShelf.style === val ? 'active' : ''
                      }`}
                      onClick={() =>
                        updateHomeShelf(selectedShelf.id, { style: val })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">段数: {selectedShelf.tiers}段</span>
                <input
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={selectedShelf.tiers}
                  onChange={(e) =>
                    updateHomeShelf(selectedShelf.id, {
                      tiers: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="form-grid-3">
                <label>
                  幅 W (cm)
                  <input
                    type="number"
                    min={60}
                    max={300}
                    step={10}
                    value={selectedShelf.width_cm}
                    onChange={(e) =>
                      updateHomeShelf(selectedShelf.id, {
                        width_cm: Number(e.target.value) || 150,
                      })
                    }
                  />
                </label>
                <label>
                  奥行 D
                  <input
                    type="number"
                    min={30}
                    max={110}
                    step={5}
                    value={selectedShelf.depth_cm}
                    onChange={(e) =>
                      updateHomeShelf(selectedShelf.id, {
                        depth_cm: Number(e.target.value) || 55,
                      })
                    }
                  />
                </label>
                <label>
                  高さ H
                  <input
                    type="number"
                    min={60}
                    max={230}
                    step={10}
                    value={selectedShelf.height_cm}
                    onChange={(e) =>
                      updateHomeShelf(selectedShelf.id, {
                        height_cm: Number(e.target.value) || 165,
                      })
                    }
                  />
                </label>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span className="field-label">位置 X (cm)</span>
                  <input
                    type="number"
                    step={10}
                    value={selectedShelf.pos_x}
                    onChange={(e) =>
                      updateHomeShelf(selectedShelf.id, {
                        pos_x: Number(e.target.value) || 0,
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">位置 Z (cm)</span>
                  <input
                    type="number"
                    step={10}
                    value={selectedShelf.pos_z}
                    onChange={(e) =>
                      updateHomeShelf(selectedShelf.id, {
                        pos_z: Number(e.target.value) || -170,
                      })
                    }
                  />
                </label>
              </div>

              <div className="field">
                <span className="field-label">
                  棚の向き: {selectedShelf.rot_y}°
                </span>
                <div className="rot-btn-row">
                  <button className="btn btn-xs" onClick={() => rotateShelfBy(-90)}>
                    -90°
                  </button>
                  <button className="btn btn-xs" onClick={() => rotateShelfBy(-45)}>
                    -45°
                  </button>
                  <button
                    className="btn btn-xs"
                    onClick={() =>
                      updateHomeShelf(selectedShelf.id, { rot_y: 0 })
                    }
                  >
                    0°
                  </button>
                  <button className="btn btn-xs" onClick={() => rotateShelfBy(45)}>
                    +45°
                  </button>
                  <button className="btn btn-xs" onClick={() => rotateShelfBy(90)}>
                    +90°
                  </button>
                </div>
              </div>

              <button
                className="btn btn-danger btn-full"
                onClick={() => {
                  if (
                    window.confirm(
                      `棚「${selectedShelf.name}」を削除しますか？（上のギアは床に移動します）`
                    )
                  ) {
                    deleteHomeShelf(selectedShelf.id);
                  }
                }}
              >
                <Trash2 size={14} />
                この棚を削除
              </button>
            </div>
          </section>
        ) : (
          /* Default Overview when nothing selected */
          <>
            <section className="inspector-section">
              <h3 className="section-title">家の収納ステータス</h3>
              <div className="home-summary-grid">
                <div className="kpi-card kpi-home">
                  <span className="kpi-label">家に保管中</span>
                  <strong className="kpi-value">{atHomeCount}</strong>
                </div>
                <div className="kpi-card kpi-car">
                  <span className="kpi-label">車載中（半透明）</span>
                  <strong className="kpi-value">{carriedCount}</strong>
                </div>
              </div>
              <p className="home-overview-note">
                棚やギアをクリックして選択すると、ワンクリックで車載への持ち出し（半透明化）や「展開して飾る / 収納」の切替ができます。
              </p>
            </section>

            <section className="inspector-section inspector-grow">
              <h3 className="section-title">クイック操作</h3>
              <div className="inspector-form">
                <button
                  className="btn btn-primary btn-full"
                  onClick={() => addHomeShelf()}
                >
                  <Plus size={14} />
                  新しい棚を追加
                </button>
                <button
                  className="btn btn-full"
                  onClick={() => setViewMode('loading')}
                >
                  <Car size={14} />
                  車載3Dシミュレーターへ
                  <ArrowRight size={14} />
                </button>
                <button
                  className="btn btn-full"
                  onClick={() => setViewMode('setup')}
                >
                  <Tent size={14} />
                  設営3Dシミュレーターへ
                  <ArrowRight size={14} />
                </button>
              </div>
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
