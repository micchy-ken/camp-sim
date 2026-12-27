import { useEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useCampStore } from '../../store/useCampStore';
import { SHANTY_PATTERNS, type ShantyConfig, type SimMode } from '../../types';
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
    placements,
    gearCatalog,
    selectedPlacementId,
    gizmoMode,
    xrayContainers,
    selectPlacement,
    updatePlacement,
  } = useCampStore();

  const [shantyStatus, setShantyStatus] = useState<'loaded' | 'fallback' | null>(
    null
  );

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const shantyPlacement = useMemo(() => {
    if (mode !== 'setup') return undefined;
    return placements.find(
      (p) => p.mode === 'setup' && gearById.get(p.gear_id)?.shape_preset === 'shanty_r'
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
  const weather = activePreset?.weather ?? 'sunny';
  const timeOfDay = activePreset?.time_of_day ?? 'day';

  return (
    <div className="canvas-wrapper">
      <Canvas
        shadows
        camera={{ position: [4.8, 3.8, 6.2], fov: 45, near: 0.05, far: 150 }}
        onPointerMissed={() => selectPlacement(null)}
      >
        <CameraRig mode={mode} />
        <OrbitControls
          makeDefault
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
          weather={weather}
          timeOfDay={timeOfDay}
        />

        <PlacementTree3D
          placements={placements}
          gearById={gearById}
          mode={mode}
          timeOfDay={timeOfDay}
          selectedPlacementId={selectedPlacementId}
          gizmoMode={gizmoMode}
          xrayContainers={xrayContainers}
          onSelect={selectPlacement}
          onTransformEnd={(id, patch) => updatePlacement(id, patch)}
          onShantyStatus={setShantyStatus}
        />
      </Canvas>

      {/* Bottom-left Viewport HUD */}
      <div className="canvas-hud">
        <span className="hud-pill">
          {mode === 'loading'
            ? `車載空間: ${cargoW} × ${cargoD} × ${cargoH} cm`
            : `設営サイト: 10m × 10m`}
        </span>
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
        <span className="hud-pill">
          操作: G 移動 / R 回転 / Q・E ±45°回転
        </span>
      </div>
    </div>
  );
}
