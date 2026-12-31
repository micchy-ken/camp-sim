import { useMemo, type ReactNode } from 'react';
import {
  Sun,
  Cloud,
  CloudRain,
  Snowflake,
  Trees,
  Waves,
  Mountain,
  Sunrise,
  Sunset,
  Moon,
  Flame,
  Tent,
  Trash2,
  Move,
  RotateCw,
  X,
  Truck,
  Car,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  COLOR_PALETTE,
  SHANTY_PATTERNS,
  isGroundLockedInSetup,
  type LoadingZone,
  type LocationType,
  type ShantyConfig,
  type ShantyPatternId,
  type SiteType,
  type TimeOfDay,
  type WeatherType,
} from '../../types';
import {
  VEHICLE_COLOR_PRESETS,
  classifyLoadingZone,
  getVehicleExtendedSpec,
} from '../../utils/vehicleSpecs';
import {
  getVerticalOrientation,
  type VerticalOrientation,
} from '../../utils/placementPhysics';

export function RightInspector() {
  const {
    mode,
    activePreset,
    vehicles,
    placements,
    gearCatalog,
    selectedPlacementId,
    siteCarSelected,
    gizmoMode,
    mobileDrawer,
    setMobileDrawer,
    setGizmoMode,
    setVehicleModalOpen,
    assignVehicleToActivePreset,
    selectSiteCar,
    updateSiteCar,
    movePlacementToLoadingZone,
    setPlacementVerticalOrientation,
    updateActivePresetMeta,
    updatePlacement,
    rotatePlacementBy,
    reparentPlacement,
    deletePlacement,
  } = useCampStore();

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const modePlacements = useMemo(
    () => placements.filter((p) => p.mode === mode),
    [placements, mode]
  );

  const selected = modePlacements.find((p) => p.id === selectedPlacementId);
  const selectedGear = selected ? gearById.get(selected.gear_id) : undefined;
  const isSelectedGroundLocked = isGroundLockedInSetup(selectedGear, mode);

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

  const loadingZoneSummary = useMemo(() => {
    const counts = { trunk: 0, rear_seat: 0, outside: 0 };
    if (mode !== 'loading' || !activePreset) return counts;
    for (const p of modePlacements) {
      if (p.parent_placement_id) continue;
      const z = classifyLoadingZone(
        p.pos_x,
        p.pos_z,
        activePreset.cargo_w_cm,
        activePreset.cargo_d_cm,
        loadingVehicleSpec.rearSeatW,
        loadingVehicleSpec.rearSeatD
      );
      counts[z] += 1;
    }
    return counts;
  }, [mode, activePreset, modePlacements, loadingVehicleSpec]);

  const rawSiteCar = activePreset?.site_car;
  const siteCarEnabled = rawSiteCar?.enabled ?? false;
  const siteCarVehicleId =
    rawSiteCar?.vehicle_id ?? activePreset?.vehicle_id ?? vehicles[0]?.id ?? null;
  const siteCarVehicle = siteCarVehicleId
    ? vehicles.find((v) => v.id === siteCarVehicleId)
    : activeVehicle;
  const siteCarSpec = useMemo(
    () =>
      getVehicleExtendedSpec(
        siteCarVehicle,
        activePreset?.cargo_w_cm ?? 120,
        activePreset?.cargo_h_cm ?? 85
      ),
    [siteCarVehicle, activePreset?.cargo_w_cm, activePreset?.cargo_h_cm]
  );

  // Potential parents (containers / pouches / Shanty R in setup mode)
  const parentCandidates = useMemo(() => {
    if (!selected) return [];
    return modePlacements.filter((p) => {
      if (p.id === selected.id) return false;
      const g = gearById.get(p.gear_id);
      if (!g) return false;
      return mode === 'loading' ? g.can_contain_loading : g.can_contain_setup;
    });
  }, [modePlacements, selected, gearById, mode]);

  const shantyPlacement = useMemo(() => {
    if (mode !== 'setup') return undefined;
    return modePlacements.find(
      (p) => gearById.get(p.gear_id)?.shape_preset === 'shanty_r'
    );
  }, [mode, modePlacements, gearById]);

  const shantyConfig = (shantyPlacement?.config ?? {}) as ShantyConfig;
  const activeShantyPattern: ShantyPatternId = shantyConfig.shantyPattern ?? 6;
  const activeSideMesh =
    shantyConfig.sideMesh !== undefined
      ? shantyConfig.sideMesh
      : activeShantyPattern !== 1;
  const activePatternMeta =
    SHANTY_PATTERNS.find((p) => p.id === activeShantyPattern) ??
    SHANTY_PATTERNS[5];

  const setShantyPattern = (patternId: ShantyPatternId) => {
    if (!shantyPlacement) return;
    const meta = SHANTY_PATTERNS.find((p) => p.id === patternId);
    updatePlacement(shantyPlacement.id, {
      config: {
        ...(shantyPlacement.config ?? {}),
        shantyPattern: patternId,
        sideMesh: meta ? meta.defaultSideMesh : true,
      },
    });
  };

  const toggleShantySideMesh = () => {
    if (!shantyPlacement) return;
    updatePlacement(shantyPlacement.id, {
      config: {
        ...(shantyPlacement.config ?? {}),
        shantyPattern: activeShantyPattern,
        sideMesh: !activeSideMesh,
      },
    });
  };

  return (
    <aside
      className={`sidebar sidebar-right ${mobileDrawer === 'right' ? 'mobile-open' : ''}`}
    >
      <div className="mobile-sheet-header">
        <strong>{mode === 'setup' ? '設営環境・アイテム編集' : '車載設定・アイテム編集'}</strong>
        <button className="icon-btn" onClick={() => setMobileDrawer('none')}>
          <X size={18} />
        </button>
      </div>
      {/* Environment / Cargo Panel */}
      <section className="inspector-section">
        <h3 className="section-title">
          {mode === 'loading' ? '車載スペース設定 (cm)' : '設営サイト＆環境設定'}
        </h3>

        {activePreset && mode === 'loading' && (
          <div className="inspector-form">
            <div className="field">
              <div className="section-title-row" style={{ marginBottom: 4 }}>
                <span className="field-label">車種（荷室テンプレート）</span>
                <button
                  className="btn btn-xs"
                  onClick={() => setVehicleModalOpen(true)}
                >
                  <Truck size={12} /> 車種管理
                </button>
              </div>
              <select
                value={activePreset.vehicle_id ?? ''}
                onChange={(e) =>
                  assignVehicleToActivePreset(
                    e.target.value ? e.target.value : null
                  )
                }
              >
                <option value="">カスタム寸法</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.cargo_w_cm}×{v.cargo_d_cm}×{v.cargo_h_cm}cm)
                  </option>
                ))}
              </select>
            </div>

            <div className="form-grid-3">
              <label>
                幅 W
                <input
                  type="number"
                  min={40}
                  max={300}
                  value={activePreset.cargo_w_cm}
                  onChange={(e) =>
                    updateActivePresetMeta({ cargo_w_cm: Number(e.target.value) || 120 })
                  }
                />
              </label>
              <label>
                奥行 D
                <input
                  type="number"
                  min={40}
                  max={300}
                  value={activePreset.cargo_d_cm}
                  onChange={(e) =>
                    updateActivePresetMeta({ cargo_d_cm: Number(e.target.value) || 100 })
                  }
                />
              </label>
              <label>
                高さ H
                <input
                  type="number"
                  min={30}
                  max={200}
                  value={activePreset.cargo_h_cm}
                  onChange={(e) =>
                    updateActivePresetMeta({ cargo_h_cm: Number(e.target.value) || 85 })
                  }
                />
              </label>
            </div>

            {/* 3-Zone Summary: Trunk / Rear Seat / Outside */}
            <div className="loading-zone-summary">
              <div className="lz-cell lz-trunk">
                <span>荷室</span>
                <strong>{loadingZoneSummary.trunk}</strong>
              </div>
              <div className="lz-cell lz-rear">
                <span>後部座席</span>
                <strong>{loadingZoneSummary.rear_seat}</strong>
              </div>
              <div
                className={`lz-cell lz-outside ${
                  loadingZoneSummary.outside > 0 ? 'has-overflow' : ''
                }`}
              >
                <span>車外(検討)</span>
                <strong>{loadingZoneSummary.outside}</strong>
              </div>
            </div>
            <p className="helper-note" style={{ margin: 0 }}>
              後部座席 ({loadingVehicleSpec.rearSeatW}×{loadingVehicleSpec.rearSeatD}×
              {loadingVehicleSpec.rearSeatH}cm) や車外エリアへドラッグして積載を検討できます。
            </p>
          </div>
        )}

        {activePreset && mode === 'setup' && (
          <div className="env-controls">
            {/* Campsite Car Placement Card (10m×10m) */}
            <div className="site-car-box">
              <div className="section-title-row" style={{ marginBottom: 6 }}>
                <span className="field-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Car size={13} /> サイトに車を配置 (10m×10m)
                </span>
                <button
                  className={`btn btn-xs ${siteCarEnabled ? 'btn-active' : 'btn-primary'}`}
                  onClick={() => {
                    const nextEnabled = !siteCarEnabled;
                    updateSiteCar({
                      enabled: nextEnabled,
                      vehicle_id: siteCarVehicleId,
                    });
                    if (nextEnabled) selectSiteCar(true);
                  }}
                >
                  {siteCarEnabled ? '配置中 ON' : '配置する'}
                </button>
              </div>

              <div className="chip-grid">
                {vehicles.map((v) => {
                  const vSpec = getVehicleExtendedSpec(v);
                  const isActiveCar = siteCarEnabled && siteCarVehicleId === v.id;
                  return (
                    <button
                      key={v.id}
                      className={`chip ${isActiveCar ? 'active' : ''}`}
                      onClick={() => {
                        updateSiteCar({
                          enabled: true,
                          vehicle_id: v.id,
                          color: vSpec.defaultColor,
                        });
                        selectSiteCar(true);
                      }}
                    >
                      <Car size={12} />
                      {v.name}
                    </button>
                  );
                })}
              </div>

              {siteCarEnabled && (
                <div className="site-car-controls">
                  <div className="site-car-meta">
                    <span>
                      {siteCarSpec.displayName}: {Math.round(siteCarSpec.lengthCm)}×
                      {Math.round(siteCarSpec.widthCm)}×{Math.round(siteCarSpec.heightCm)}cm
                    </span>
                    <button
                      className={`btn btn-xs ${siteCarSelected ? 'btn-active' : ''}`}
                      onClick={() => selectSiteCar(!siteCarSelected)}
                    >
                      {siteCarSelected ? '選択中' : '選択'}
                    </button>
                  </div>

                  <div className="form-grid-3" style={{ marginTop: 6 }}>
                    <button
                      className="btn btn-xs"
                      onClick={() =>
                        updateSiteCar({
                          rot_y: Math.round(((rawSiteCar?.rot_y ?? 0) - 45 + 540) % 360 - 180),
                        })
                      }
                    >
                      -45°
                    </button>
                    <button
                      className="btn btn-xs"
                      onClick={() =>
                        updateSiteCar({
                          rot_y: Math.round(((rawSiteCar?.rot_y ?? 0) + 45 + 540) % 360 - 180),
                        })
                      }
                    >
                      +45°
                    </button>
                    <button
                      className={`btn btn-xs ${rawSiteCar?.hatch_open ? 'btn-amber' : ''}`}
                      onClick={() =>
                        updateSiteCar({ hatch_open: !(rawSiteCar?.hatch_open ?? false) })
                      }
                    >
                      ゲート:{rawSiteCar?.hatch_open ? '開' : '閉'}
                    </button>
                  </div>

                  <div className="swatch-grid" style={{ marginTop: 6 }}>
                    {VEHICLE_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        className={`swatch ${
                          (rawSiteCar?.color || siteCarSpec.defaultColor) === c.hex
                            ? 'active'
                            : ''
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                        onClick={() => updateSiteCar({ color: c.hex })}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <span className="field-label">ロケーション（景色）</span>
              <div className="chip-grid chip-grid-3">
                {(
                  [
                    ['meadow', '草原', <Mountain size={13} key="me" />],
                    ['forest', '森林', <Trees size={13} key="fo" />],
                    ['riverside', '川辺', <Waves size={13} key="ri" />],
                  ] as [LocationType, string, ReactNode][]
                ).map(([val, label, icon]) => (
                  <button
                    key={val}
                    className={`chip ${
                      (activePreset.location_type ?? 'meadow') === val ? 'active' : ''
                    }`}
                    onClick={() => updateActivePresetMeta({ location_type: val })}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">地面タイプ</span>
              <div className="chip-grid">
                {(
                  [
                    ['grass', '芝・草原'],
                    ['gravel', '砂利'],
                    ['wood_chip', 'ウッドチップ'],
                    ['dirt', '土'],
                    ['wood_deck', 'ウッドデッキ'],
                  ] as [SiteType, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    className={`chip ${activePreset.site_type === val ? 'active' : ''}`}
                    onClick={() => updateActivePresetMeta({ site_type: val })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">天気</span>
              <div className="chip-grid">
                {(
                  [
                    ['sunny', '晴れ', <Sun size={13} key="s" />],
                    ['cloudy', '曇り', <Cloud size={13} key="c" />],
                    ['rain', '雨', <CloudRain size={13} key="r" />],
                    ['snow', '雪', <Snowflake size={13} key="sn" />],
                  ] as [WeatherType, string, ReactNode][]
                ).map(([val, label, icon]) => (
                  <button
                    key={val}
                    className={`chip ${activePreset.weather === val ? 'active' : ''}`}
                    onClick={() =>
                      updateActivePresetMeta({
                        weather: val,
                        ...(val === 'snow' && (activePreset.snow_depth_cm ?? 0) === 0
                          ? { snow_depth_cm: 12 }
                          : {}),
                      })
                    }
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <div className="section-title-row" style={{ marginBottom: 4 }}>
                <span className="field-label">
                  積雪量: {activePreset.snow_depth_cm ?? 0} cm
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[0, 5, 15, 30].map((cm) => (
                    <button
                      key={cm}
                      className={`btn btn-xs ${
                        (activePreset.snow_depth_cm ?? 0) === cm ? 'btn-active' : ''
                      }`}
                      onClick={() =>
                        updateActivePresetMeta({ snow_depth_cm: cm })
                      }
                    >
                      {cm === 0 ? 'なし' : `${cm}cm`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={activePreset.snow_depth_cm ?? 0}
                onChange={(e) =>
                  updateActivePresetMeta({
                    snow_depth_cm: Number(e.target.value),
                  })
                }
              />
            </div>

            <div className="field">
              <span className="field-label">時間帯</span>
              <div className="chip-grid">
                {(
                  [
                    ['morning', '朝', <Sunrise size={13} key="m" />],
                    ['day', '昼', <Sun size={13} key="d" />],
                    ['evening', '夕方', <Sunset size={13} key="e" />],
                    ['night', '夜', <Moon size={13} key="n" />],
                  ] as [TimeOfDay, string, ReactNode][]
                ).map(([val, label, icon]) => (
                  <button
                    key={val}
                    className={`chip ${activePreset.time_of_day === val ? 'active' : ''}`}
                    onClick={() => updateActivePresetMeta({ time_of_day: val })}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Shanty R 9-Pattern Front Flap & Side Mesh Arrangement (Setup Mode) */}
      {mode === 'setup' && shantyPlacement && (
        <section className="inspector-section">
          <div className="section-title-row">
            <h3 className="section-title" style={{ margin: 0 }}>
              シャンティR 張り方アレンジ (9種)
            </h3>
            <span className="badge-subtle">
              ポール {activePatternMeta.poles}本
            </span>
          </div>

          <div className="shanty-grid-3x3">
            {SHANTY_PATTERNS.map((pt) => (
              <button
                key={pt.id}
                className={`shanty-cell ${
                  activeShantyPattern === pt.id ? 'active' : ''
                }`}
                onClick={() => setShantyPattern(pt.id)}
                title={`${pt.name}: ${pt.description}`}
              >
                <span className="shanty-cell-num">#{pt.id}</span>
                <span className="shanty-cell-label">
                  {pt.shortName.replace(/^\d+\.\s*/, '')}
                </span>
              </button>
            ))}
          </div>

          <div className="shanty-meta-bar">
            <div className="shanty-meta-desc">
              <strong>{activePatternMeta.name}</strong>
              <span>{activePatternMeta.description}</span>
            </div>
            <button
              className={`btn btn-xs ${activeSideMesh ? 'btn-active' : ''}`}
              onClick={toggleShantySideMesh}
              title="側面パネルのメッシュ / クローズを個別に切替"
            >
              側面: {activeSideMesh ? 'メッシュ' : 'クローズ'}
            </button>
          </div>
        </section>
      )}

      {/* Selected Placement Inspector */}
      <section className="inspector-section inspector-grow">
        <h3 className="section-title">選択アイテム編集</h3>

        {!selected || !selectedGear ? (
          <div className="empty-state">
            3Dビューまたは左パネルからギアを選択すると、座標・回転・収納先（入れ子）・カラーを編集できます。
          </div>
        ) : (
          <div className="inspector-form">
            <label className="field">
              <span className="field-label">ラベル名</span>
              <input
                type="text"
                value={selected.label}
                onChange={(e) =>
                  updatePlacement(selected.id, { label: e.target.value })
                }
              />
            </label>

            {mode === 'loading' && (
              <>
                <div className="field">
                  <span className="field-label">積載エリア移動</span>
                  <div className="chip-grid chip-grid-3">
                    {(
                      [
                        ['trunk', '荷室へ'],
                        ['rear_seat', '後部座席へ'],
                        ['outside', '車外へ'],
                      ] as [LoadingZone, string][]
                    ).map(([z, label]) => (
                      <button
                        key={z}
                        className="chip"
                        onClick={() => movePlacementToLoadingZone(selected.id, z)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">縦回転（立てて積む）</span>
                  <div className="chip-grid chip-grid-3">
                    {(
                      [
                        ['flat', '平置き'],
                        ['stand_depth', '縦置きA'],
                        ['stand_width', '縦置きB'],
                      ] as [VerticalOrientation, string][]
                    ).map(([ori, label]) => (
                      <button
                        key={ori}
                        className={`chip ${
                          getVerticalOrientation(selected.config) === ori
                            ? 'active'
                            : ''
                        }`}
                        onClick={() =>
                          setPlacementVerticalOrientation(selected.id, ori)
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Parent / Nesting Selector */}
            <div className="field">
              <span className="field-label">
                配置先（任意入れ子 / 直置き可）
              </span>
              <select
                value={selected.parent_placement_id ?? ''}
                onChange={(e) =>
                  reparentPlacement(
                    selected.id,
                    e.target.value ? e.target.value : null
                  )
                }
              >
                <option value="">直置き（ルート空間）</option>
                {parentCandidates.map((cand) => {
                  const cg = gearById.get(cand.gear_id);
                  return (
                    <option key={cand.id} value={cand.id}>
                      {cand.label || cg?.name} の中
                    </option>
                  );
                })}
              </select>

              {/* One-click Shanty R interior placement shortcut */}
              {mode === 'setup' &&
                shantyPlacement &&
                shantyPlacement.id !== selected.id && (
                  <div className="quick-parent-row">
                    {selected.parent_placement_id !== shantyPlacement.id ? (
                      <button
                        className="btn btn-xs btn-primary btn-full"
                        onClick={() =>
                          reparentPlacement(selected.id, shantyPlacement.id)
                        }
                      >
                        <Tent size={13} />
                        シャンティRの幕内に配置
                      </button>
                    ) : (
                      <button
                        className="btn btn-xs btn-full"
                        onClick={() => reparentPlacement(selected.id, null)}
                      >
                        幕外（サイト直置き）に出す
                      </button>
                    )}
                  </div>
                )}
            </div>

            {/* Coordinates (cm) */}
            <div className="form-grid-3">
              <label>
                X (cm)
                <input
                  type="number"
                  step={5}
                  value={selected.pos_x}
                  onChange={(e) =>
                    updatePlacement(selected.id, {
                      pos_x: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label>
                Y (cm){isSelectedGroundLocked ? ' 接地固定' : ''}
                <input
                  type="number"
                  step={5}
                  min={0}
                  disabled={isSelectedGroundLocked}
                  value={isSelectedGroundLocked ? 0 : selected.pos_y}
                  onChange={(e) =>
                    updatePlacement(selected.id, {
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
                  value={selected.pos_z}
                  onChange={(e) =>
                    updatePlacement(selected.id, {
                      pos_z: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
            </div>

            {!isSelectedGroundLocked && selected.pos_y > 0 && (
              <button
                className="btn btn-xs btn-full"
                onClick={() => updatePlacement(selected.id, { pos_y: 0 })}
              >
                地面に接地する (Y = 0cm)
              </button>
            )}

            {/* Quick 3D Gizmo Mode Toggle */}
            <div className="field">
              <span className="field-label">3D操作ギズモ (G:移動 / R:回転)</span>
              <div className="chip-grid">
                <button
                  className={`chip ${gizmoMode === 'translate' ? 'active' : ''}`}
                  onClick={() => setGizmoMode('translate')}
                >
                  <Move size={13} />
                  移動モード
                </button>
                <button
                  className={`chip ${gizmoMode === 'rotate' ? 'active' : ''}`}
                  onClick={() => setGizmoMode('rotate')}
                >
                  <RotateCw size={13} />
                  回転モード
                </button>
              </div>
            </div>

            <div className="field">
              <div className="section-title-row" style={{ marginBottom: 4 }}>
                <span className="field-label">回転 Y (向き): {selected.rot_y}°</span>
                <input
                  type="number"
                  step={15}
                  min={-180}
                  max={180}
                  style={{ width: 68, padding: '3px 6px' }}
                  value={selected.rot_y}
                  onChange={(e) =>
                    updatePlacement(selected.id, {
                      rot_y: Math.max(-180, Math.min(180, Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={selected.rot_y}
                onChange={(e) =>
                  updatePlacement(selected.id, { rot_y: Number(e.target.value) })
                }
              />
              <div className="rot-btn-row">
                <button
                  className="btn btn-xs"
                  onClick={() => rotatePlacementBy(selected.id, -90)}
                >
                  -90°
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() => rotatePlacementBy(selected.id, -45)}
                >
                  -45°
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() => updatePlacement(selected.id, { rot_y: 0 })}
                >
                  0°
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() => rotatePlacementBy(selected.id, 45)}
                >
                  +45°
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() => rotatePlacementBy(selected.id, 90)}
                >
                  +90°
                </button>
              </div>
            </div>

            {/* Lantern Light Switch */}
            {selectedGear.is_light_source && (
              <div className="field">
                <button
                  className={`btn btn-full ${selected.is_lit ? 'btn-amber' : ''}`}
                  onClick={() =>
                    updatePlacement(selected.id, { is_lit: !selected.is_lit })
                  }
                >
                  <Flame size={14} />
                  ランタン光源: {selected.is_lit ? '点灯 (夜モード有効)' : '消灯'}
                </button>
              </div>
            )}

            {/* Color Override */}
            <div className="field">
              <span className="field-label">カラー選択 (個別上書き可)</span>
              <div className="swatch-grid">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    className={`swatch ${
                      (selected.color_override || selectedGear.color) === c.hex
                        ? 'active'
                        : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                    onClick={() =>
                      updatePlacement(selected.id, { color_override: c.hex })
                    }
                  />
                ))}
              </div>
              <div className="color-picker-row">
                <input
                  type="color"
                  value={selected.color_override || selectedGear.color}
                  onChange={(e) =>
                    updatePlacement(selected.id, {
                      color_override: e.target.value,
                    })
                  }
                />
                <button
                  className="btn btn-xs"
                  onClick={() =>
                    updatePlacement(selected.id, { color_override: null })
                  }
                >
                  標準色に戻す
                </button>
              </div>
            </div>

            <button
              className="btn btn-danger btn-full"
              onClick={() => deletePlacement(selected.id)}
            >
              <Trash2 size={14} />
              この配置を削除
            </button>
          </div>
        )}
      </section>
    </aside>
  );
}
