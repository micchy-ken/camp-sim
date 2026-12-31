import { useEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useCampStore } from '../../store/useCampStore';
import {
  SHANTY_PATTERNS,
  computeDeployedLoadingMap,
  type ShantyConfig,
  type SimMode,
  type SiteCarConfig,
} from '../../types';
import {
  classifyLoadingZone,
  getVehicleExtendedSpec,
} from '../../utils/vehicleSpecs';
import { EnvironmentScene } from './EnvironmentScene';
import { PlacementTree3D } from './PlacementTree3D';
import { SiteCarNode3D } from './SiteCarNode3D';

function CameraRig({ mode }: { mode: SimMode }) {
  const { camera } = useThree();

  useEffect(() => {
    if (mode === 'loading') {
      camera.position.set(2.45, 2.25, 2.55);
      camera.lookAt(0, 0.25, -0.35);
    } else {
      camera.position.set(4.8, 3.8, 6.2);
      camera.lookAt(0, 0.7, 0);
    }
  }, [mode, camera]);

  return null;
}

export function CampCanvas() {
  const {
    mode,
    activePreset,
    vehicles,
    placements,
    gearCatalog,
    selectedPlacementId,
    siteCarSelected,
    gizmoMode,
    xrayContainers,
    showGhostStatus,
    isDragging3D,
    tapPlaceTarget,
    selectPlacement,
    selectSiteCar,
    updateSiteCar,
    openPopup,
    updatePlacement,
    batchUpdatePlacements,
    setIsDragging3D,
    setTapPlaceTarget,
  } = useCampStore();

  const [shantyStatus, setShantyStatus] = useState<'loaded' | 'fallback' | null>(
    null
  );

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const deployedLoadingIds = useMemo(
    () => new Set(computeDeployedLoadingMap(placements).keys()),
    [placements]
  );

  const activeVehicle = activePreset?.vehicle_id
    ? vehicles.find((v) => v.id === activePreset.vehicle_id)
    : undefined;

  const cargoW = activePreset?.cargo_w_cm ?? 120;
  const cargoD = activePreset?.cargo_d_cm ?? 100;
  const cargoH = activePreset?.cargo_h_cm ?? 85;
  const siteType = activePreset?.site_type ?? 'grass';
  const locationType = activePreset?.location_type ?? 'meadow';
  const weather = activePreset?.weather ?? 'sunny';
  const timeOfDay = activePreset?.time_of_day ?? 'day';
  const snowDepthCm = activePreset?.snow_depth_cm ?? 0;

  const loadingVehicleSpec = useMemo(
    () => getVehicleExtendedSpec(activeVehicle, cargoW, cargoH),
    [activeVehicle, cargoW, cargoH]
  );

  // Campsite parked car config (defaults to active preset's vehicle)
  const rawSiteCar = activePreset?.site_car;
  const siteCar: SiteCarConfig = useMemo(
    () => ({
      enabled: rawSiteCar?.enabled ?? false,
      vehicle_id:
        rawSiteCar?.vehicle_id ??
        activePreset?.vehicle_id ??
        vehicles[0]?.id ??
        null,
      pos_x: rawSiteCar?.pos_x ?? -290,
      pos_z: rawSiteCar?.pos_z ?? -110,
      rot_y: rawSiteCar?.rot_y ?? 0,
      color: rawSiteCar?.color,
      hatch_open: rawSiteCar?.hatch_open ?? false,
    }),
    [rawSiteCar, activePreset?.vehicle_id, vehicles]
  );

  const siteCarVehicle = siteCar.vehicle_id
    ? vehicles.find((v) => v.id === siteCar.vehicle_id)
    : activeVehicle;
  const siteCarSpec = useMemo(
    () => getVehicleExtendedSpec(siteCarVehicle, cargoW, cargoH),
    [siteCarVehicle, cargoW, cargoH]
  );

  // Count top-level loading placements across Trunk / Rear Seat / Outside
  const loadingZoneCounts = useMemo(() => {
    const counts = { trunk: 0, rear_seat: 0, outside: 0 };
    if (mode !== 'loading') return counts;
    const loadingList = placements.filter(
      (p) => p.mode === 'loading' && !p.parent_placement_id
    );
    for (const p of loadingList) {
      const zone = classifyLoadingZone(
        p.pos_x,
        p.pos_z,
        cargoW,
        cargoD,
        loadingVehicleSpec.rearSeatW,
        loadingVehicleSpec.rearSeatD
      );
      counts[zone] += 1;
    }
    return counts;
  }, [
    mode,
    placements,
    cargoW,
    cargoD,
    loadingVehicleSpec.rearSeatW,
    loadingVehicleSpec.rearSeatD,
  ]);

  const shantyPlacement = useMemo(() => {
    if (mode !== 'setup') return undefined;
    return placements.find(
      (p) =>
        p.mode === 'setup' &&
        gearById.get(p.gear_id)?.shape_preset === 'shanty_r'
    );
  }, [mode, placements, gearById]);

  const activeShantyPatternName = useMemo(() => {
    if (!shantyPlacement) return null;
    const cfg = (shantyPlacement.config ?? {}) as ShantyConfig;
    const id = cfg.shantyPattern ?? 6;
    return SHANTY_PATTERNS.find((p) => p.id === id)?.name ?? null;
  }, [shantyPlacement]);

  const tapPlacePlacementId =
    tapPlaceTarget?.kind === 'placement' ? tapPlaceTarget.id : null;
  const tapPlaceLabel = tapPlacePlacementId
    ? placements.find((p) => p.id === tapPlacePlacementId)?.label || 'ギア'
    : null;

  return (
    <div className="canvas-wrapper">
      {tapPlaceLabel && (
        <div className="tap-place-banner">
          <span>
            「<strong>{tapPlaceLabel}</strong>」の移動先（床や他ギアの上）をタップしてください
          </span>
          <button
            className="btn btn-xs"
            onClick={() => setTapPlaceTarget(null)}
          >
            キャンセル
          </button>
        </div>
      )}

      <Canvas
        shadows
        camera={{ position: [4.8, 3.8, 6.2], fov: 45, near: 0.05, far: 150 }}
        onPointerMissed={() => {
          if (!tapPlacePlacementId) {
            selectPlacement(null);
            selectSiteCar(false);
            openPopup(null);
          }
        }}
      >
        <CameraRig mode={mode} />
        <OrbitControls
          makeDefault
          enabled={!isDragging3D}
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.03}
          minDistance={0.6}
          maxDistance={24}
        />

        <EnvironmentScene
          mode={mode}
          cargoW={cargoW}
          cargoD={cargoD}
          cargoH={cargoH}
          rearSeatW={loadingVehicleSpec.rearSeatW}
          rearSeatD={loadingVehicleSpec.rearSeatD}
          rearSeatH={loadingVehicleSpec.rearSeatH}
          siteType={siteType}
          locationType={locationType}
          weather={weather}
          timeOfDay={timeOfDay}
          snowDepthCm={snowDepthCm}
        />

        {mode === 'setup' && siteCar.enabled && (
          <SiteCarNode3D
            siteCar={siteCar}
            spec={siteCarSpec}
            timeOfDay={timeOfDay}
            snowDepthCm={snowDepthCm}
            isSelected={siteCarSelected}
            onSelect={() => selectSiteCar(true)}
            onUpdate={updateSiteCar}
            onDraggingChange={setIsDragging3D}
          />
        )}

        <PlacementTree3D
          placements={placements}
          gearById={gearById}
          mode={mode}
          cargoW={cargoW}
          cargoD={cargoD}
          cargoH={cargoH}
          rearSeatW={loadingVehicleSpec.rearSeatW}
          rearSeatD={loadingVehicleSpec.rearSeatD}
          rearSeatH={loadingVehicleSpec.rearSeatH}
          siteCarObstacle={
            mode === 'setup' && siteCar.enabled
              ? {
                  x: siteCar.pos_x,
                  z: siteCar.pos_z,
                  rotY: siteCar.rot_y,
                  widthCm: siteCarSpec.widthCm,
                  lengthCm: siteCarSpec.lengthCm,
                  heightCm: siteCarSpec.heightCm,
                }
              : null
          }
          timeOfDay={timeOfDay}
          snowDepthCm={snowDepthCm}
          selectedPlacementId={selectedPlacementId}
          gizmoMode={gizmoMode}
          xrayContainers={xrayContainers}
          showGhostStatus={showGhostStatus}
          deployedLoadingIds={deployedLoadingIds}
          tapPlacePlacementId={tapPlacePlacementId}
          onSelectItem={(id) => {
            selectPlacement(id);
            openPopup(null);
          }}
          onUpdatePlacement={updatePlacement}
          onBatchUpdate={batchUpdatePlacements}
          onDraggingChange={setIsDragging3D}
          onTapPlaceComplete={() => setTapPlaceTarget(null)}
          onShantyStatus={setShantyStatus}
        />
      </Canvas>

      {/* Viewport HUD */}
      <div className="canvas-hud">
        <span className="hud-pill">
          {mode === 'loading'
            ? `${activeVehicle ? `${activeVehicle.name} ` : ''}荷室 ${cargoW}×${cargoD}×${cargoH} / 後席 ${loadingVehicleSpec.rearSeatW}×${loadingVehicleSpec.rearSeatD}×${loadingVehicleSpec.rearSeatH}cm`
            : `キャンプ場: 10m × 10m`}
        </span>
        {mode === 'loading' && (
          <span
            className={`hud-pill ${
              loadingZoneCounts.outside > 0 ? 'hud-pill-amber' : ''
            }`}
          >
            荷室 {loadingZoneCounts.trunk} / 後部座席 {loadingZoneCounts.rear_seat} /
            車外 {loadingZoneCounts.outside}
          </span>
        )}
        {mode === 'loading' && deployedLoadingIds.size > 0 && (
          <span className="hud-pill">
            キャンプ場展開中: {deployedLoadingIds.size}個（
            {showGhostStatus ? '半透明' : '通常表示'}）
          </span>
        )}
        {mode === 'setup' && siteCar.enabled && (
          <span className="hud-pill">
            車両配置中: {siteCarSpec.displayName} ({Math.round(siteCarSpec.lengthCm)}×
            {Math.round(siteCarSpec.widthCm)}cm)
          </span>
        )}
        {mode === 'setup' && shantyStatus && (
          <span className="hud-pill">
            シャンティR:{' '}
            {shantyStatus === 'loaded'
              ? 'GLB読込済'
              : activeShantyPatternName || 'プロシージャル3D (9種アレンジ対応)'}
          </span>
        )}
        {mode === 'setup' && timeOfDay === 'night' && (
          <span className="hud-pill hud-pill-amber">
            夜モード: ランタン光源＆幕内透過光 ON
          </span>
        )}
        <span className="hud-pill desktop-only">
          タップで選択リング表示（外周ドラッグで回転 / 中心ドラッグで移動）
        </span>
      </div>
    </div>
  );
}
