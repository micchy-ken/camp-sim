import { useEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useCampStore } from '../../store/useCampStore';
import {
  SHANTY_PATTERNS,
  computeDeployedLoadingMap,
  isStorageContainerGear,
  type ShantyConfig,
  type SimMode,
} from '../../types';
import { EnvironmentScene } from './EnvironmentScene';
import { PlacementTree3D } from './PlacementTree3D';

function CameraRig({ mode }: { mode: SimMode }) {
  const { camera } = useThree();

  useEffect(() => {
    if (mode === 'loading') {
      camera.position.set(1.55, 1.35, 1.75);
      camera.lookAt(0, 0.3, 0);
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
    gizmoMode,
    xrayContainers,
    showGhostStatus,
    isDragging3D,
    tapPlaceTarget,
    selectPlacement,
    openPopup,
    openStorageModal,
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

  const cargoW = activePreset?.cargo_w_cm ?? 120;
  const cargoD = activePreset?.cargo_d_cm ?? 100;
  const cargoH = activePreset?.cargo_h_cm ?? 85;
  const siteType = activePreset?.site_type ?? 'grass';
  const locationType = activePreset?.location_type ?? 'meadow';
  const weather = activePreset?.weather ?? 'sunny';
  const timeOfDay = activePreset?.time_of_day ?? 'day';
  const snowDepthCm = activePreset?.snow_depth_cm ?? 0;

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
          siteType={siteType}
          locationType={locationType}
          weather={weather}
          timeOfDay={timeOfDay}
          snowDepthCm={snowDepthCm}
        />

        <PlacementTree3D
          placements={placements}
          gearById={gearById}
          mode={mode}
          cargoW={cargoW}
          cargoD={cargoD}
          cargoH={cargoH}
          timeOfDay={timeOfDay}
          snowDepthCm={snowDepthCm}
          selectedPlacementId={selectedPlacementId}
          gizmoMode={gizmoMode}
          xrayContainers={xrayContainers}
          showGhostStatus={showGhostStatus}
          deployedLoadingIds={deployedLoadingIds}
          tapPlacePlacementId={tapPlacePlacementId}
          onSelectAndPopup={(id) => {
            selectPlacement(id);
            const pl = placements.find((p) => p.id === id);
            const g = pl ? gearById.get(pl.gear_id) : undefined;
            if (pl && isStorageContainerGear(g)) {
              openStorageModal({ context: pl.mode, containerId: pl.id });
            } else {
              openPopup({ kind: 'placement', id });
            }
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
            ? `${activeVehicle ? `${activeVehicle.name} ` : ''}車載: ${cargoW}×${cargoD}×${cargoH} cm`
            : `キャンプ場: 10m × 10m`}
        </span>
        {mode === 'loading' && deployedLoadingIds.size > 0 && (
          <span className="hud-pill">
            キャンプ場展開中: {deployedLoadingIds.size}個（
            {showGhostStatus ? '半透明' : '通常表示'}）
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
          ドラッグで移動・積み重ね / クリックでスペック＆操作 / Q・E ±45°回転
        </span>
      </div>
    </div>
  );
}
