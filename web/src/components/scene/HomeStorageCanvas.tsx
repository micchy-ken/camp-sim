import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Grid, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useCampStore } from '../../store/useCampStore';
import {
  computeLoadedHomeItemMap,
  getShelfTierTopCm,
  isStorageContainerGear,
  type GearItem,
  type GizmoMode,
  type HomeItem,
  type HomeItemInput,
  type HomeShelf,
} from '../../types';
import {
  findStackedRiders,
  getEffectiveSizeCm,
  getShelfTierBounds,
  isSolidGear,
  resolveDragPosition,
  type SpaceBounds,
  type SpatialBox,
} from '../../utils/placementPhysics';
import { HomeShelfMesh } from './HomeShelfMesh';
import { GearMesh } from './GearMesh';

const FLOOR_BOUNDS: SpaceBounds = {
  minX: -340,
  maxX: 340,
  minZ: -230,
  maxZ: 260,
  floorY: 0,
  ceilingY: 260,
};

function shelfLocalToWorld(
  shelf: HomeShelf,
  lx: number,
  lz: number
): { wx: number; wz: number } {
  const rad = THREE.MathUtils.degToRad(shelf.rot_y);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    wx: shelf.pos_x + lx * cos + lz * sin,
    wz: shelf.pos_z - lx * sin + lz * cos,
  };
}

function worldToShelfLocal(
  shelf: HomeShelf,
  wx: number,
  wz: number
): { lx: number; lz: number } {
  const dx = wx - shelf.pos_x;
  const dz = wz - shelf.pos_z;
  const rad = THREE.MathUtils.degToRad(-shelf.rot_y);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    lx: dx * cos + dz * sin,
    lz: -dx * sin + dz * cos,
  };
}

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
        {/* Garage Floor (7.4m x 6.2m) */}
        <mesh position={[0, -0.01, -0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[7.4, 6.2]} />
          <meshStandardMaterial color="#2a313c" roughness={0.92} />
        </mesh>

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

        {/* Center-Front Showcase / Display Mat */}
        <mesh position={[0, 0.006, 0.55]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.2, 2.2]} />
          <meshStandardMaterial color="#3c4539" roughness={0.95} />
        </mesh>

        {/* Back Garage Wall */}
        <mesh position={[0, 1.45, -2.55]} receiveShadow>
          <boxGeometry args={[7.4, 2.9, 0.08]} />
          <meshStandardMaterial color="#232a36" roughness={0.92} />
        </mesh>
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

interface HomeSceneContentProps {
  gearById: Map<string, GearItem>;
  loadedMap: Map<string, string>;
  homeShelves: HomeShelf[];
  homeItems: HomeItem[];
  selectedHomeShelfId: string | null;
  selectedHomeItemId: string | null;
  gizmoMode: GizmoMode;
  showGhostStatus: boolean;
  tapPlaceHomeItemId: string | null;
  onSelectShelf: (id: string) => void;
  onSelectAndPopupItem: (id: string) => void;
  onUpdateShelf: (id: string, patch: Partial<HomeShelf>) => void;
  onBatchUpdateItems: (
    updates: { id: string; patch: Partial<HomeItemInput> }[],
    persist?: boolean
  ) => void;
  onDraggingChange: (dragging: boolean) => void;
  onTapPlaceComplete: () => void;
}

function HomeSceneContent({
  gearById,
  loadedMap,
  homeShelves,
  homeItems,
  selectedHomeShelfId,
  selectedHomeItemId,
  gizmoMode,
  showGhostStatus,
  tapPlaceHomeItemId,
  onSelectShelf,
  onSelectAndPopupItem,
  onUpdateShelf,
  onBatchUpdateItems,
  onDraggingChange,
  onTapPlaceComplete,
}: HomeSceneContentProps) {
  const { camera, gl } = useThree();

  const shelfById = useMemo(
    () => new Map(homeShelves.map((s) => [s.id, s])),
    [homeShelves]
  );

  // Only top-level home items (not nested inside an 大収納 / 中収納) render directly on shelves/floor!
  const visibleHomeItems = useMemo(
    () =>
      homeItems.filter(
        (it) =>
          !it.parent_home_item_id ||
          !homeItems.some((p) => p.id === it.parent_home_item_id)
      ),
    [homeItems]
  );

  const floorItems = useMemo(
    () =>
      visibleHomeItems.filter(
        (it) => !it.shelf_id || !shelfById.has(it.shelf_id)
      ),
    [visibleHomeItems, shelfById]
  );

  const buildSpaceBoxes = useCallback(
    (
      list: HomeItem[],
      shelfId: string | null,
      tierIndex: number
    ): SpatialBox[] => {
      const shelf = shelfId ? shelfById.get(shelfId) : undefined;
      const relevant = list.filter((it) => {
        const itShelf = it.shelf_id && shelfById.has(it.shelf_id) ? it.shelf_id : null;
        if (itShelf !== shelfId) return false;
        if (shelfId !== null && it.tier_index !== tierIndex) return false;
        return true;
      });

      const boxes: SpatialBox[] = [];
      for (const it of relevant) {
        const g = gearById.get(it.gear_id);
        if (!g) continue;
        const usePacked = it.display_state === 'packed';
        const sz = getEffectiveSizeCm(g, usePacked, it.rot_y);
        const yCm = shelf
          ? Math.max(getShelfTierTopCm(shelf, it.tier_index), it.pos_y)
          : Math.max(0, it.pos_y);
        boxes.push({
          id: it.id,
          gear: g,
          x: it.pos_x,
          y: yCm,
          z: it.pos_z,
          rotY: it.rot_y,
          w: sz.w,
          d: sz.d,
          h: sz.h,
          isSolid: isSolidGear(g, usePacked),
        });
      }
      return boxes;
    },
    [gearById, shelfById]
  );

  /** Find which shelf (if any) a world (wx, wz) point falls onto */
  const findShelfAtWorld = useCallback(
    (wx: number, wz: number, marginCm = 12): { shelf: HomeShelf; lx: number; lz: number } | null => {
      for (const sh of homeShelves) {
        const { lx, lz } = worldToShelfLocal(sh, wx, wz);
        if (
          Math.abs(lx) <= sh.width_cm / 2 + marginCm &&
          Math.abs(lz) <= sh.depth_cm / 2 + marginCm
        ) {
          return { shelf: sh, lx, lz };
        }
      }
      return null;
    },
    [homeShelves]
  );

  /** Move a home item + any stacked riders to a target (worldX, worldZ) or specific shelf/tier */
  const computeAndApplyMove = useCallback(
    (
      itemId: string,
      worldX: number,
      worldZ: number,
      opts: {
        forcedShelfId?: string | null;
        forcedTierIndex?: number;
        preferredTierIndex?: number;
        persist: boolean;
        baseSnapshot?: {
          items: HomeItem[];
          moverBox: SpatialBox;
          riders: SpatialBox[];
          fallback: { x: number; y: number; z: number; shelfId: string | null; tierIndex: number };
        };
      }
    ): {
      updates: { id: string; patch: Partial<HomeItemInput> }[];
      resolved: { x: number; y: number; z: number; shelfId: string | null; tierIndex: number };
    } | null => {
      const items = opts.baseSnapshot?.items ?? homeItems;
      const item = items.find((i) => i.id === itemId);
      if (!item) return null;
      const gear = gearById.get(item.gear_id);
      if (!gear) return null;

      const origShelfId =
        item.shelf_id && shelfById.has(item.shelf_id) ? item.shelf_id : null;
      const origBoxes = buildSpaceBoxes(items, origShelfId, item.tier_index);
      const moverBox =
        opts.baseSnapshot?.moverBox ?? origBoxes.find((b) => b.id === itemId);
      if (!moverBox) return null;

      const riders =
        opts.baseSnapshot?.riders ?? findStackedRiders(itemId, origBoxes);

      // Determine destination space (shelf + tier OR floor)
      let destShelfId: string | null = null;
      let destTierIndex = 0;
      let localTargetX = worldX;
      let localTargetZ = worldZ;

      if (opts.forcedShelfId !== undefined) {
        destShelfId = opts.forcedShelfId;
        const sh = destShelfId ? shelfById.get(destShelfId) : undefined;
        if (sh) {
          destTierIndex = Math.max(
            0,
            Math.min(sh.tiers - 1, opts.forcedTierIndex ?? 0)
          );
          const loc = worldToShelfLocal(sh, worldX, worldZ);
          localTargetX = loc.lx;
          localTargetZ = loc.lz;
        }
      } else {
        const hitShelf = findShelfAtWorld(worldX, worldZ, 10);
        // Only snap deployed tents to floor (never onto a 55cm shelf!)
        const isDeployedTent =
          item.display_state === 'deployed' &&
          (gear.shape_preset === 'shanty_r' || gear.category === 'tent');

        if (hitShelf && !isDeployedTent) {
          destShelfId = hitShelf.shelf.id;
          destTierIndex = Math.max(
            0,
            Math.min(
              hitShelf.shelf.tiers - 1,
              opts.preferredTierIndex ?? item.tier_index ?? 0
            )
          );
          localTargetX = hitShelf.lx;
          localTargetZ = hitShelf.lz;
        } else {
          destShelfId = null;
          destTierIndex = 0;
        }
      }

      const destShelf = destShelfId ? shelfById.get(destShelfId) : undefined;
      const destBounds = destShelf
        ? getShelfTierBounds(destShelf, destTierIndex)
        : FLOOR_BOUNDS;
      const destBoxes = buildSpaceBoxes(items, destShelfId, destTierIndex);

      // Build obstacle list in destination space (also include shelves as obstacles when on floor!)
      const movingIds = new Set<string>([itemId, ...riders.map((r) => r.id)]);
      const allDestBoxes: SpatialBox[] = [
        ...destBoxes.filter((b) => !movingIds.has(b.id)),
        moverBox,
        ...riders,
      ];

      // When moving on floor, prevent clipping into shelves
      if (!destShelf) {
        for (const sh of homeShelves) {
          const rad = (sh.rot_y * Math.PI) / 180;
          const ew =
            Math.abs(sh.width_cm * Math.cos(rad)) +
            Math.abs(sh.depth_cm * Math.sin(rad));
          const ed =
            Math.abs(sh.width_cm * Math.sin(rad)) +
            Math.abs(sh.depth_cm * Math.cos(rad));
          allDestBoxes.push({
            id: `shelf-obs-${sh.id}`,
            gear: {
              ...gear,
              shape_preset: 'lantern', // prevents stacking floor gear onto shelf top via floor mode
              category: 'other',
            },
            x: sh.pos_x,
            y: 0,
            z: sh.pos_z,
            rotY: sh.rot_y,
            w: ew,
            d: ed,
            h: sh.height_cm,
            isSolid: true,
          });
        }
      }

      const fallbackPos = opts.baseSnapshot?.fallback ?? {
        x: moverBox.x,
        y: moverBox.y,
        z: moverBox.z,
        shelfId: origShelfId,
        tierIndex: item.tier_index,
      };

      const resolved = resolveDragPosition({
        targetX: localTargetX,
        targetZ: localTargetZ,
        mover: moverBox,
        riders,
        allBoxes: allDestBoxes,
        bounds: destBounds,
        usePackedMover: item.display_state === 'packed',
        modeContext: 'storage',
        fallbackPos:
          fallbackPos.shelfId === destShelfId &&
          fallbackPos.tierIndex === destTierIndex
            ? { x: fallbackPos.x, y: fallbackPos.y, z: fallbackPos.z }
            : { x: localTargetX, y: destBounds.floorY, z: localTargetZ },
      });

      const dx = resolved.x - moverBox.x;
      const dy = resolved.y - moverBox.y;
      const dz = resolved.z - moverBox.z;

      const updates: { id: string; patch: Partial<HomeItemInput> }[] = [
        {
          id: itemId,
          patch: {
            shelf_id: destShelfId,
            tier_index: destTierIndex,
            pos_x: resolved.x,
            pos_y: resolved.y,
            pos_z: resolved.z,
          },
        },
      ];

      for (const r of riders) {
        updates.push({
          id: r.id,
          patch: {
            shelf_id: destShelfId,
            tier_index: destTierIndex,
            pos_x: Math.round(r.x + dx),
            pos_y: Math.max(destBounds.floorY, Math.round(r.y + dy)),
            pos_z: Math.round(r.z + dz),
          },
        });
      }

      onBatchUpdateItems(updates, opts.persist);
      return {
        updates,
        resolved: {
          ...resolved,
          shelfId: destShelfId,
          tierIndex: destTierIndex,
        },
      };
    },
    [
      homeItems,
      gearById,
      shelfById,
      buildSpaceBoxes,
      findShelfAtWorld,
      homeShelves,
      onBatchUpdateItems,
    ]
  );

  // Active drag session ref
  const dragRef = useRef<{
    itemId: string;
    startClientX: number;
    startClientY: number;
    hasDragged: boolean;
    plane: THREE.Plane;
    grabOffsetX: number;
    grabOffsetZ: number;
    preferredTierIndex: number;
    lastUpdates: { id: string; patch: Partial<HomeItemInput> }[] | null;
    snapshot: {
      items: HomeItem[];
      moverBox: SpatialBox;
      riders: SpatialBox[];
      fallback: {
        x: number;
        y: number;
        z: number;
        shelfId: string | null;
        tierIndex: number;
      };
    };
  } | null>(null);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hitVec = useMemo(() => new THREE.Vector3(), []);

  const endDrag = useCallback(() => {
    const active = dragRef.current;
    if (!active) return;
    dragRef.current = null;
    onDraggingChange(false);

    if (!active.hasDragged) {
      onSelectAndPopupItem(active.itemId);
    } else if (active.lastUpdates) {
      // Persist final positions to NAS PostgreSQL once on drop
      onBatchUpdateItems(active.lastUpdates, true);
    }
  }, [onDraggingChange, onSelectAndPopupItem, onBatchUpdateItems]);

  useEffect(() => {
    const onPointerMove = (ev: PointerEvent) => {
      const active = dragRef.current;
      if (!active) return;

      const dist = Math.hypot(
        ev.clientX - active.startClientX,
        ev.clientY - active.startClientY
      );
      if (!active.hasDragged) {
        if (dist < 7) return;
        active.hasDragged = true;
        onDraggingChange(true);
      }

      const rect = gl.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      if (raycaster.ray.intersectPlane(active.plane, hitVec)) {
        const worldX = hitVec.x * 100 + active.grabOffsetX;
        const worldZ = hitVec.z * 100 + active.grabOffsetZ;
        const res = computeAndApplyMove(active.itemId, worldX, worldZ, {
          preferredTierIndex: active.preferredTierIndex,
          persist: false,
          baseSnapshot: active.snapshot,
        });
        if (res) {
          active.lastUpdates = res.updates;
          active.snapshot.fallback = res.resolved;
        }
      }
    };

    const onPointerUp = () => endDrag();
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [camera, gl, ndc, raycaster, hitVec, computeAndApplyMove, onDraggingChange, endDrag]);

  const handleItemPointerDown = useCallback(
    (item: HomeItem, shelf: HomeShelf | undefined, e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();

      // Tap-to-Place: tapping on top of another item stacks right on top of it!
      if (tapPlaceHomeItemId) {
        if (tapPlaceHomeItemId !== item.id) {
          computeAndApplyMove(
            tapPlaceHomeItemId,
            Math.round(e.point.x * 100),
            Math.round(e.point.z * 100),
            {
              forcedShelfId: shelf ? shelf.id : null,
              forcedTierIndex: shelf ? item.tier_index : 0,
              persist: true,
            }
          );
        }
        onTapPlaceComplete();
        return;
      }

      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const origShelfId = shelf ? shelf.id : null;
      const boxes = buildSpaceBoxes(homeItems, origShelfId, item.tier_index);
      const moverBox = boxes.find((b) => b.id === item.id);
      if (!moverBox) {
        onSelectAndPopupItem(item.id);
        return;
      }

      const riders = findStackedRiders(item.id, boxes);
      const worldXZ = shelf
        ? shelfLocalToWorld(shelf, moverBox.x, moverBox.z)
        : { wx: moverBox.x, wz: moverBox.z };

      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -moverBox.y / 100);
      const planeHit = new THREE.Vector3();
      const gotHit = e.ray.intersectPlane(plane, planeHit);
      const grabOffsetX = gotHit ? worldXZ.wx - planeHit.x * 100 : 0;
      const grabOffsetZ = gotHit ? worldXZ.wz - planeHit.z * 100 : 0;

      dragRef.current = {
        itemId: item.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        hasDragged: false,
        plane,
        grabOffsetX,
        grabOffsetZ,
        preferredTierIndex: item.tier_index,
        lastUpdates: null,
        snapshot: {
          items: homeItems,
          moverBox,
          riders,
          fallback: {
            x: moverBox.x,
            y: moverBox.y,
            z: moverBox.z,
            shelfId: origShelfId,
            tierIndex: item.tier_index,
          },
        },
      };
    },
    [
      tapPlaceHomeItemId,
      computeAndApplyMove,
      onTapPlaceComplete,
      buildSpaceBoxes,
      homeItems,
      onSelectAndPopupItem,
    ]
  );

  return (
    <group>
      {/* Floor tap plane when Tap-to-Place is active */}
      {tapPlaceHomeItemId && (
        <mesh
          position={[0, 0.009, -0.2]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            computeAndApplyMove(
              tapPlaceHomeItemId,
              Math.round(e.point.x * 100),
              Math.round(e.point.z * 100),
              { forcedShelfId: null, forcedTierIndex: 0, persist: true }
            );
            onTapPlaceComplete();
          }}
        >
          <planeGeometry args={[7.4, 6.2]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.08} />
        </mesh>
      )}

      {/* Shelves and their top-level items */}
      {homeShelves.map((shelf) => (
        <HomeShelfNode3D
          key={shelf.id}
          shelf={shelf}
          items={visibleHomeItems.filter((i) => i.shelf_id === shelf.id)}
          gearById={gearById}
          loadedMap={loadedMap}
          showGhostStatus={showGhostStatus}
          selectedShelfId={selectedHomeShelfId}
          selectedItemId={selectedHomeItemId}
          gizmoMode={gizmoMode}
          onSelectShelf={() => onSelectShelf(shelf.id)}
          onTierTap={
            tapPlaceHomeItemId
              ? (tierIdx, e) => {
                  computeAndApplyMove(
                    tapPlaceHomeItemId,
                    Math.round(e.point.x * 100),
                    Math.round(e.point.z * 100),
                    {
                      forcedShelfId: shelf.id,
                      forcedTierIndex: tierIdx,
                      persist: true,
                    }
                  );
                  onTapPlaceComplete();
                }
              : undefined
          }
          onPointerDownItem={(item, e) => handleItemPointerDown(item, shelf, e)}
          onShelfTransformEnd={(patch) => onUpdateShelf(shelf.id, patch)}
          onItemGizmoEnd={(id, patch) => onBatchUpdateItems([{ id, patch }], true)}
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
            isGhosted={showGhostStatus && loadedMap.has(item.id)}
            gizmoMode={gizmoMode}
            onPointerDown={(e) => handleItemPointerDown(item, undefined, e)}
            onGizmoEnd={(patch) => onBatchUpdateItems([{ id: item.id, patch }], true)}
          />
        );
      })}
    </group>
  );
}

function HomeItemNode3D({
  item,
  gear,
  shelf,
  isSelected,
  isGhosted,
  gizmoMode,
  onPointerDown,
  onGizmoEnd,
}: {
  item: HomeItem;
  gear: GearItem;
  shelf?: HomeShelf;
  isSelected: boolean;
  isGhosted: boolean;
  gizmoMode: GizmoMode;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onGizmoEnd: (patch: Partial<HomeItem>) => void;
}) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);

  const tierTopCm = shelf ? getShelfTierTopCm(shelf, item.tier_index) : null;
  const posYCm =
    tierTopCm !== null
      ? Math.max(tierTopCm, item.pos_y)
      : Math.max(0, item.pos_y);

  const posM: [number, number, number] = [
    item.pos_x / 100,
    posYCm / 100,
    item.pos_z / 100,
  ];
  const rotYRad = THREE.MathUtils.degToRad(item.rot_y);
  const renderMode = item.display_state === 'packed' ? 'loading' : 'setup';

  return (
    <>
      <group
        ref={setGroupObj}
        position={posM}
        rotation={[0, rotYRad, 0]}
        onPointerDown={onPointerDown}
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
          showY={gizmoMode === 'rotate' ? true : tierTopCm === null}
          showZ={gizmoMode === 'translate'}
          onMouseUp={() => {
            const p = groupObj.position;
            const yxz = new THREE.Euler().setFromQuaternion(
              groupObj.quaternion,
              'YXZ'
            );
            const rotDeg = Math.round(THREE.MathUtils.radToDeg(yxz.y));
            groupObj.rotation.set(0, THREE.MathUtils.degToRad(rotDeg), 0);
            onGizmoEnd({
              pos_x: Math.round(p.x * 100),
              pos_y:
                tierTopCm !== null
                  ? Math.max(tierTopCm, Math.round(p.y * 100))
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
  showGhostStatus,
  selectedShelfId,
  selectedItemId,
  gizmoMode,
  onSelectShelf,
  onTierTap,
  onPointerDownItem,
  onShelfTransformEnd,
  onItemGizmoEnd,
}: {
  shelf: HomeShelf;
  items: HomeItem[];
  gearById: Map<string, GearItem>;
  loadedMap: Map<string, string>;
  showGhostStatus: boolean;
  selectedShelfId: string | null;
  selectedItemId: string | null;
  gizmoMode: GizmoMode;
  onSelectShelf: () => void;
  onTierTap?: (tierIndex: number, e: ThreeEvent<MouseEvent>) => void;
  onPointerDownItem: (item: HomeItem, e: ThreeEvent<PointerEvent>) => void;
  onShelfTransformEnd: (patch: Partial<HomeShelf>) => void;
  onItemGizmoEnd: (id: string, patch: Partial<HomeItem>) => void;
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
        <HomeShelfMesh
          shelf={shelf}
          isSelected={isShelfSelected}
          onTierTap={onTierTap}
        />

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
              isGhosted={showGhostStatus && loadedMap.has(item.id)}
              gizmoMode={gizmoMode}
              onPointerDown={(e) => onPointerDownItem(item, e)}
              onGizmoEnd={(patch) => onItemGizmoEnd(item.id, patch)}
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
    showGhostStatus,
    activePreset,
    isDragging3D,
    tapPlaceTarget,
    selectHomeItem,
    selectHomeShelf,
    openPopup,
    openStorageModal,
    updateHomeShelf,
    batchUpdateHomeItems,
    setIsDragging3D,
    setTapPlaceTarget,
  } = useCampStore();

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  const loadedMap = useMemo(
    () => computeLoadedHomeItemMap(homeItems, placements),
    [homeItems, placements]
  );

  const tapPlaceHomeItemId =
    tapPlaceTarget?.kind === 'homeItem' ? tapPlaceTarget.id : null;
  const tapPlaceLabel = tapPlaceHomeItemId
    ? homeItems.find((i) => i.id === tapPlaceHomeItemId)?.label || 'ギア'
    : null;

  const carriedCount = loadedMap.size;
  const atHomeCount = homeItems.length - carriedCount;

  return (
    <div className="canvas-wrapper">
      {tapPlaceLabel && (
        <div className="tap-place-banner">
          <span>
            「<strong>{tapPlaceLabel}</strong>」の移動先（棚の段・床・他ギアの上）をタップしてください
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
        camera={{ position: [2.8, 2.5, 3.6], fov: 46, near: 0.05, far: 100 }}
        onPointerMissed={() => {
          if (!tapPlaceHomeItemId) {
            selectHomeItem(null);
            selectHomeShelf(null);
            openPopup(null);
          }
        }}
      >
        <OrbitControls
          makeDefault
          enabled={!isDragging3D}
          target={[0, 0.85, -0.7]}
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.03}
          minDistance={1.0}
          maxDistance={12}
        />

        <HomeRoomEnvironment />

        <HomeSceneContent
          gearById={gearById}
          loadedMap={loadedMap}
          homeShelves={homeShelves}
          homeItems={homeItems}
          selectedHomeShelfId={selectedHomeShelfId}
          selectedHomeItemId={selectedHomeItemId}
          gizmoMode={gizmoMode}
          showGhostStatus={showGhostStatus}
          tapPlaceHomeItemId={tapPlaceHomeItemId}
          onSelectShelf={selectHomeShelf}
          onSelectAndPopupItem={(id) => {
            selectHomeItem(id);
            const it = homeItems.find((h) => h.id === id);
            const g = it ? gearById.get(it.gear_id) : undefined;
            if (it && isStorageContainerGear(g)) {
              openStorageModal({ context: 'home', containerId: it.id });
            } else {
              openPopup({ kind: 'homeItem', id });
            }
          }}
          onUpdateShelf={updateHomeShelf}
          onBatchUpdateItems={batchUpdateHomeItems}
          onDraggingChange={setIsDragging3D}
          onTapPlaceComplete={() => setTapPlaceTarget(null)}
        />
      </Canvas>

      {/* Viewport HUD */}
      <div className="canvas-hud">
        <span className="hud-pill">
          家の収納: 保管中 {atHomeCount} / 車載中 {carriedCount}（
          {showGhostStatus ? '半透明' : '通常表示'}）
        </span>
        <span className="hud-pill desktop-only">
          大/中収納クリックで中身モーダル / ドラッグで移動・積み重ね
        </span>
      </div>
    </div>
  );
}
