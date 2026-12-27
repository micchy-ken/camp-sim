import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  Car,
  Undo2,
  Maximize2,
  Minimize2,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  type GearItem,
  type GizmoMode,
  type HomeItem,
  type HomeShelf,
} from '../../types';
import { HomeShelfMesh } from './HomeShelfMesh';
import { GearMesh } from './GearMesh';

function HomeRoomEnvironment() {
  return (
    <>
      <color attach="background" args={['#171d27']} />
      <fog attach="fog" args={['#171d27', 12, 26]} />

      <ambientLight intensity={0.62} />
      <hemisphereLight args={['#f5efe6', '#28303d', 0.55]} />
      <directionalLight
        position={[3.5, 6.2, 4.5]}
        color="#fff6ea"
        intensity={1.55}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-4, 4, 2]} color="#cfe3ff" intensity={0.4} />

      <group>
        {/* Garage Concrete / Slate Floor (7m x 6m) */}
        <mesh position={[0, -0.01, -0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[7.4, 6.2]} />
          <meshStandardMaterial color="#2a313c" roughness={0.92} />
        </mesh>

        {/* Subtle Measurement Grid */}
        <Grid
          position={[0, 0.002, -0.2]}
          args={[7.4, 6.2]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#384354"
          sectionSize={1}
          sectionThickness={0.9}
          sectionColor="#4c5c75"
          fadeDistance={14}
        />

        {/* Center-Front Showcase / Display Mat (取り出して飾るエリア) */}
        <mesh position={[0, 0.006, 0.55]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.2, 2.2]} />
          <meshStandardMaterial color="#3c4539" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.007, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.55, 1.59, 4]} />
          <meshBasicMaterial color="#6e7c68" transparent opacity={0.35} />
        </mesh>

        {/* Back Garage Wall */}
        <mesh position={[0, 1.45, -2.55]} receiveShadow>
          <boxGeometry args={[7.4, 2.9, 0.08]} />
          <meshStandardMaterial color="#232a36" roughness={0.92} />
        </mesh>
        {/* Warm wood pegboard accent strip behind shelves */}
        <mesh position={[0, 1.25, -2.5]} receiveShadow>
          <boxGeometry args={[4.4, 1.7, 0.025]} />
          <meshStandardMaterial color="#4a3d31" roughness={0.88} />
        </mesh>

        {/* Left Side Wall */}
        <mesh position={[-3.7, 1.45, -0.2]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
          <boxGeometry args={[6.2, 2.9, 0.08]} />
          <meshStandardMaterial color="#202631" roughness={0.92} />
        </mesh>
      </group>
    </>
  );
}

function HomeItemNode3D({
  item,
  gear,
  shelf,
  isSelected,
  isGhosted,
  gizmoMode,
  onSelect,
  onTransformEnd,
}: {
  item: HomeItem;
  gear: GearItem;
  shelf?: HomeShelf;
  isSelected: boolean;
  isGhosted: boolean;
  gizmoMode: GizmoMode;
  onSelect: () => void;
  onTransformEnd: (patch: Partial<HomeItem>) => void;
}) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);

  // If on a shelf, Y snaps cleanly to the shelf tier top surface!
  const tierTopCm = shelf ? getShelfTierTopCm(shelf, item.tier_index) : null;
  const posYCm = tierTopCm !== null ? tierTopCm : Math.max(0, item.pos_y);

  const posM: [number, number, number] = [
    item.pos_x / 100,
    posYCm / 100,
    item.pos_z / 100,
  ];
  const rotYRad = THREE.MathUtils.degToRad(item.rot_y);

  // Storage state ('packed' vs 'deployed') is independent of car/setup!
  const renderMode = item.display_state === 'packed' ? 'loading' : 'setup';
  const isFloorYLocked = tierTopCm !== null;

  return (
    <>
      <group
        ref={setGroupObj}
        position={posM}
        rotation={[0, rotYRad, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <GearMesh
          gear={gear}
          placement={{
            color_override: item.color_override,
            is_lit: item.is_lit,
            config: item.config,
          }}
          mode={renderMode}
          timeOfDay={item.is_lit ? 'evening' : 'day'}
          isSelected={isSelected}
          xrayContainers={false}
          hasChildren={false}
          hasLitLanternInside={false}
          ghosted={isGhosted}
        />
      </group>

      {isSelected && gizmoMode !== 'none' && groupObj && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          showX={gizmoMode === 'translate'}
          showY={gizmoMode === 'rotate' ? true : !isFloorYLocked}
          showZ={gizmoMode === 'translate'}
          onObjectChange={() => {
            if (isFloorYLocked && tierTopCm !== null) {
              groupObj.position.y = tierTopCm / 100;
            } else if (groupObj.position.y < 0) {
              groupObj.position.y = 0;
            }
          }}
          onMouseUp={() => {
            if (isFloorYLocked && tierTopCm !== null) {
              groupObj.position.y = tierTopCm / 100;
            }
            const p = groupObj.position;
            const yxz = new THREE.Euler().setFromQuaternion(
              groupObj.quaternion,
              'YXZ'
            );
            const rotDeg = Math.round(THREE.MathUtils.radToDeg(yxz.y));
            groupObj.rotation.set(0, THREE.MathUtils.degToRad(rotDeg), 0);
            onTransformEnd({
              pos_x: Math.round(p.x * 100),
              pos_y:
                tierTopCm !== null
                  ? tierTopCm
                  : Math.max(0, Math.round(p.y * 100)),
              pos_z: Math.round(p.z * 100),
              rot_y: rotDeg,
            });
          }}
        />
      )}
    </>
  );
}

function HomeShelfNode3D({
  shelf,
  items,
  gearById,
  loadedMap,
  selectedShelfId,
  selectedItemId,
  gizmoMode,
  onSelectShelf,
  onSelectItem,
  onShelfTransformEnd,
  onItemTransformEnd,
}: {
  shelf: HomeShelf;
  items: HomeItem[];
  gearById: Map<string, GearItem>;
  loadedMap: Map<string, string>;
  selectedShelfId: string | null;
  selectedItemId: string | null;
  gizmoMode: GizmoMode;
  onSelectShelf: () => void;
  onSelectItem: (id: string) => void;
  onShelfTransformEnd: (patch: Partial<HomeShelf>) => void;
  onItemTransformEnd: (id: string, patch: Partial<HomeItem>) => void;
}) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);
  const isShelfSelected = selectedShelfId === shelf.id;

  return (
    <>
      <group
        ref={setGroupObj}
        position={[shelf.pos_x / 100, 0, shelf.pos_z / 100]}
        rotation={[0, THREE.MathUtils.degToRad(shelf.rot_y), 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectShelf();
        }}
      >
        <HomeShelfMesh shelf={shelf} isSelected={isShelfSelected} />

        {/* Nested items standing on this shelf */}
        {items.map((item) => {
          const gear = gearById.get(item.gear_id);
          if (!gear) return null;
          return (
            <HomeItemNode3D
              key={item.id}
              item={item}
              gear={gear}
              shelf={shelf}
              isSelected={selectedItemId === item.id}
              isGhosted={loadedMap.has(item.id)}
              gizmoMode={gizmoMode}
              onSelect={() => onSelectItem(item.id)}
              onTransformEnd={(patch) => onItemTransformEnd(item.id, patch)}
            />
          );
        })}
      </group>

      {isShelfSelected && gizmoMode !== 'none' && groupObj && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          showX={gizmoMode === 'translate'}
          showY={gizmoMode === 'rotate'}
          showZ={gizmoMode === 'translate'}
          onObjectChange={() => {
            if (groupObj.position.y !== 0) groupObj.position.y = 0;
          }}
          onMouseUp={() => {
            groupObj.position.y = 0;
            const p = groupObj.position;
            const yxz = new THREE.Euler().setFromQuaternion(
              groupObj.quaternion,
              'YXZ'
            );
            const rotDeg = Math.round(THREE.MathUtils.radToDeg(yxz.y));
            groupObj.rotation.set(0, THREE.MathUtils.degToRad(rotDeg), 0);
            onShelfTransformEnd({
              pos_x: Math.round(p.x * 100),
              pos_z: Math.round(p.z * 100),
              rot_y: rotDeg,
            });
          }}
        />
      )}
    </>
  );
}

export function HomeStorageCanvas() {
  const {
    gearCatalog,
    placements,
    homeShelves,
    homeItems,
    selectedHomeItemId,
    selectedHomeShelfId,
    gizmoMode,
    activePreset,
    selectHomeItem,
    selectHomeShelf,
    updateHomeShelf,
    updateHomeItem,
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

  const floorItems = useMemo(
    () =>
      homeItems.filter(
        (it) => !it.shelf_id || !homeShelves.some((s) => s.id === it.shelf_id)
      ),
    [homeItems, homeShelves]
  );

  const selectedItem = homeItems.find((i) => i.id === selectedHomeItemId);
  const selectedItemIsCarriedOut = selectedItem
    ? loadedMap.has(selectedItem.id)
    : false;

  const carriedCount = loadedMap.size;
  const atHomeCount = homeItems.length - carriedCount;

  return (
    <div className="canvas-wrapper">
      <Canvas
        shadows
        camera={{ position: [2.8, 2.5, 3.6], fov: 46, near: 0.05, far: 100 }}
        onPointerMissed={() => {
          selectHomeItem(null);
          selectHomeShelf(null);
        }}
      >
        <OrbitControls
          makeDefault
          target={[0, 0.85, -0.7]}
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.03}
          minDistance={1.0}
          maxDistance={12}
        />

        <HomeRoomEnvironment />

        {/* Shelves and their items */}
        {homeShelves.map((shelf) => (
          <HomeShelfNode3D
            key={shelf.id}
            shelf={shelf}
            items={homeItems.filter((i) => i.shelf_id === shelf.id)}
            gearById={gearById}
            loadedMap={loadedMap}
            selectedShelfId={selectedHomeShelfId}
            selectedItemId={selectedHomeItemId}
            gizmoMode={gizmoMode}
            onSelectShelf={() => selectHomeShelf(shelf.id)}
            onSelectItem={(id) => selectHomeItem(id)}
            onShelfTransformEnd={(patch) => updateHomeShelf(shelf.id, patch)}
            onItemTransformEnd={(id, patch) => updateHomeItem(id, patch)}
          />
        ))}

        {/* Floor / Showcase Display Items */}
        {floorItems.map((item) => {
          const gear = gearById.get(item.gear_id);
          if (!gear) return null;
          return (
            <HomeItemNode3D
              key={item.id}
              item={item}
              gear={gear}
              isSelected={selectedHomeItemId === item.id}
              isGhosted={loadedMap.has(item.id)}
              gizmoMode={gizmoMode}
              onSelect={() => selectHomeItem(item.id)}
              onTransformEnd={(patch) => updateHomeItem(item.id, patch)}
            />
          );
        })}
      </Canvas>

      {/* Floating 1-Click Action Dock for Selected Home Item */}
      {selectedItem && (
        <div className="home-floating-dock">
          <div className="home-dock-title">
            <strong>{selectedItem.label}</strong>
            <span
              className={`pill ${
                selectedItemIsCarriedOut ? 'pill-car' : 'pill-home'
              }`}
            >
              {selectedItemIsCarriedOut ? '車載中（半透明）' : '家に保管中'}
            </span>
          </div>

          <div className="home-dock-actions">
            <button
              className={`btn btn-xs ${
                selectedItemIsCarriedOut ? 'btn-amber' : 'btn-primary'
              }`}
              disabled={!activePreset}
              onClick={() => toggleHomeItemCarryOut(selectedItem.id)}
            >
              {selectedItemIsCarriedOut ? (
                <>
                  <Undo2 size={13} />
                  車載から戻す（実体化）
                </>
              ) : (
                <>
                  <Car size={13} />
                  ワンクリック車載（半透明化）
                </>
              )}
            </button>

            <button
              className="btn btn-xs"
              onClick={() =>
                updateHomeItem(selectedItem.id, {
                  display_state:
                    selectedItem.display_state === 'packed'
                      ? 'deployed'
                      : 'packed',
                })
              }
            >
              {selectedItem.display_state === 'packed' ? (
                <>
                  <Maximize2 size={12} />
                  展開状態にする
                </>
              ) : (
                <>
                  <Minimize2 size={12} />
                  収納状態にする
                </>
              )}
            </button>

            {selectedItem.shelf_id ? (
              <button
                className="btn btn-xs"
                onClick={() => moveHomeItemToFloorDisplay(selectedItem.id)}
              >
                <Sparkles size={12} />
                床に出して飾る
              </button>
            ) : (
              homeShelves.length > 0 && (
                <button
                  className="btn btn-xs"
                  onClick={() =>
                    moveHomeItemToShelf(selectedItem.id, homeShelves[0].id, 0)
                  }
                >
                  <Layers size={12} />
                  棚に戻す
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Bottom-left Viewport HUD */}
      <div className="canvas-hud">
        <span className="hud-pill">
          家の収納: 保管中 {atHomeCount} / 車載中（半透明）{carriedCount}
        </span>
        <span className="hud-pill">
          半透明＝「{activePreset?.name ?? '現在プリセット'}」で車載中
        </span>
        <span className="hud-pill">
          G:移動 / R:回転 / Q・E:±45°
        </span>
      </div>
    </div>
  );
}
