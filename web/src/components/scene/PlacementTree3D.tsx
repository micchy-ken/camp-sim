import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  isGroundLockedInSetup,
  isStorageContainerGear,
  type GearItem,
  type GizmoMode,
  type Placement,
  type SimMode,
  type TimeOfDay,
} from '../../types';
import {
  findStackedRiders,
  getEffectiveSizeCm,
  isSolidGear,
  resolveDragPosition,
  type SpaceBounds,
  type SpatialBox,
} from '../../utils/placementPhysics';
import { GearMesh } from './GearMesh';

interface PlacementTree3DProps {
  placements: Placement[];
  gearById: Map<string, GearItem>;
  mode: SimMode;
  cargoW: number;
  cargoD: number;
  cargoH: number;
  timeOfDay: TimeOfDay;
  snowDepthCm: number;
  selectedPlacementId: string | null;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;
  showGhostStatus: boolean;
  deployedLoadingIds: Set<string>;
  tapPlacePlacementId: string | null;
  onSelectAndPopup: (id: string) => void;
  onBatchUpdate: (updates: { id: string; patch: Partial<Placement> }[]) => void;
  onDraggingChange: (dragging: boolean) => void;
  onTapPlaceComplete: () => void;
  onShantyStatus?: (status: 'loaded' | 'fallback') => void;
}

interface WorldPose {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

function computeWorldPoseMap(placements: Placement[]): Map<string, WorldPose> {
  const byId = new Map(placements.map((p) => [p.id, p]));
  const cache = new Map<string, WorldPose>();

  const resolve = (p: Placement, depth = 0): WorldPose => {
    const existing = cache.get(p.id);
    if (existing) return existing;
    if (!p.parent_placement_id || !byId.has(p.parent_placement_id) || depth > 8) {
      const pose = { x: p.pos_x, y: p.pos_y, z: p.pos_z, rotY: p.rot_y };
      cache.set(p.id, pose);
      return pose;
    }
    const parentPose = resolve(byId.get(p.parent_placement_id)!, depth + 1);
    const rad = THREE.MathUtils.degToRad(parentPose.rotY);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Match Three.js Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos
    const wx = parentPose.x + p.pos_x * cos + p.pos_z * sin;
    const wy = parentPose.y + p.pos_y;
    const wz = parentPose.z - p.pos_x * sin + p.pos_z * cos;
    const pose = { x: wx, y: wy, z: wz, rotY: parentPose.rotY + p.rot_y };
    cache.set(p.id, pose);
    return pose;
  };

  for (const p of placements) resolve(p);
  return cache;
}

function worldToLocalPos(
  wx: number,
  wy: number,
  wz: number,
  parentPose: WorldPose | undefined
): { pos_x: number; pos_y: number; pos_z: number } {
  if (!parentPose) {
    return {
      pos_x: Math.round(wx),
      pos_y: Math.max(0, Math.round(wy)),
      pos_z: Math.round(wz),
    };
  }
  const dx = wx - parentPose.x;
  const dy = wy - parentPose.y;
  const dz = wz - parentPose.z;
  const rad = THREE.MathUtils.degToRad(-parentPose.rotY);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    pos_x: Math.round(dx * cos + dz * sin),
    pos_y: Math.max(0, Math.round(dy)),
    pos_z: Math.round(-dx * sin + dz * cos),
  };
}

function getAllDescendantIds(parentId: string, placements: Placement[]): Set<string> {
  const result = new Set<string>();
  const stack = [parentId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const p of placements) {
      if (p.parent_placement_id === curr && !result.has(p.id)) {
        result.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return result;
}

function hasDescendantLitLantern(
  parentId: string,
  placements: Placement[],
  gearById: Map<string, GearItem>
): boolean {
  const children = placements.filter((p) => p.parent_placement_id === parentId);
  for (const child of children) {
    const g = gearById.get(child.gear_id);
    if (g?.is_light_source && child.is_lit) return true;
    if (hasDescendantLitLantern(child.id, placements, gearById)) return true;
  }
  return false;
}

export function PlacementTree3D({
  placements,
  gearById,
  mode,
  cargoW,
  cargoD,
  cargoH,
  timeOfDay,
  snowDepthCm,
  selectedPlacementId,
  gizmoMode,
  xrayContainers,
  showGhostStatus,
  deployedLoadingIds,
  tapPlacePlacementId,
  onSelectAndPopup,
  onBatchUpdate,
  onDraggingChange,
  onTapPlaceComplete,
  onShantyStatus,
}: PlacementTree3DProps) {
  const { camera, gl } = useThree();

  const modePlacements = useMemo(
    () => placements.filter((p) => p.mode === mode),
    [placements, mode]
  );

  const validIds = useMemo(
    () => new Set(modePlacements.map((p) => p.id)),
    [modePlacements]
  );

  const roots = useMemo(
    () =>
      modePlacements.filter(
        (p) => !p.parent_placement_id || !validIds.has(p.parent_placement_id)
      ),
    [modePlacements, validIds]
  );

  const spaceBounds: SpaceBounds = useMemo(() => {
    if (mode === 'loading') {
      return {
        minX: -cargoW / 2,
        maxX: cargoW / 2,
        minZ: -cargoD / 2,
        maxZ: cargoD / 2,
        floorY: 0,
        ceilingY: cargoH,
      };
    }
    return {
      minX: -480,
      maxX: 480,
      minZ: -480,
      maxZ: 480,
      floorY: 0,
      ceilingY: 400,
    };
  }, [mode, cargoW, cargoD, cargoH]);

  const buildWorldBoxes = useCallback(
    (list: Placement[], poses: Map<string, WorldPose>): SpatialBox[] => {
      const usePacked = mode === 'loading';
      const boxes: SpatialBox[] = [];
      for (const p of list) {
        const g = gearById.get(p.gear_id);
        const pose = poses.get(p.id);
        if (!g || !pose) continue;
        // Skip items nested inside closed containers/pouches for external collision
        if (p.parent_placement_id) {
          const parentPl = list.find((x) => x.id === p.parent_placement_id);
          const parentGear = parentPl ? gearById.get(parentPl.gear_id) : undefined;
          if (parentGear && parentGear.shape_preset !== 'shanty_r') {
            continue;
          }
        }
        const sz = getEffectiveSizeCm(g, usePacked, pose.rotY);
        boxes.push({
          id: p.id,
          gear: g,
          x: pose.x,
          y: pose.y,
          z: pose.z,
          rotY: pose.rotY,
          w: sz.w,
          d: sz.d,
          h: sz.h,
          isSolid: isSolidGear(g, usePacked),
        });
      }
      return boxes;
    },
    [gearById, mode]
  );

  // Move a placement (and any items stacked on top of it) to world (targetX, targetZ) with physics
  const moveWithPhysics = useCallback(
    (
      placementId: string,
      targetX: number,
      targetZ: number,
      snapshot?: {
        list: Placement[];
        poses: Map<string, WorldPose>;
        boxes: SpatialBox[];
        mover: SpatialBox;
        riders: SpatialBox[];
        fallback: { x: number; y: number; z: number };
      }
    ) => {
      const list = snapshot?.list ?? modePlacements;
      const poses = snapshot?.poses ?? computeWorldPoseMap(list);
      const boxes = snapshot?.boxes ?? buildWorldBoxes(list, poses);
      const mover = snapshot?.mover ?? boxes.find((b) => b.id === placementId);
      if (!mover) return null;

      const descendants = getAllDescendantIds(placementId, list);
      const riders =
        snapshot?.riders ??
        findStackedRiders(placementId, boxes).filter((r) => !descendants.has(r.id));

      // Exclude mover's own parent-child descendants from obstacles
      const filteredBoxes = boxes.filter((b) => !descendants.has(b.id));
      const fallback = snapshot?.fallback ?? { x: mover.x, y: mover.y, z: mover.z };

      const resolved = resolveDragPosition({
        targetX,
        targetZ,
        mover,
        riders,
        allBoxes: filteredBoxes,
        bounds: spaceBounds,
        usePackedMover: mode === 'loading',
        modeContext: mode,
        fallbackPos: fallback,
      });

      const dx = resolved.x - mover.x;
      const dy = resolved.y - mover.y;
      const dz = resolved.z - mover.z;

      const byId = new Map(list.map((p) => [p.id, p]));
      const moverPl = byId.get(placementId);
      if (!moverPl) return null;

      const moverParentPose = moverPl.parent_placement_id
        ? poses.get(moverPl.parent_placement_id)
        : undefined;

      const updates: { id: string; patch: Partial<Placement> }[] = [
        {
          id: placementId,
          patch: worldToLocalPos(
            resolved.x,
            resolved.y,
            resolved.z,
            moverParentPose
          ),
        },
      ];

      for (const r of riders) {
        const riderPl = byId.get(r.id);
        if (!riderPl) continue;
        const riderParentPose = riderPl.parent_placement_id
          ? poses.get(riderPl.parent_placement_id)
          : undefined;
        updates.push({
          id: r.id,
          patch: worldToLocalPos(
            r.x + dx,
            r.y + dy,
            r.z + dz,
            riderParentPose
          ),
        });
      }

      onBatchUpdate(updates);
      return resolved;
    },
    [modePlacements, buildWorldBoxes, spaceBounds, mode, onBatchUpdate]
  );

  // Active drag state ref
  const dragRef = useRef<{
    placementId: string;
    startClientX: number;
    startClientY: number;
    hasDragged: boolean;
    plane: THREE.Plane;
    grabOffsetX: number;
    grabOffsetZ: number;
    snapshot: {
      list: Placement[];
      poses: Map<string, WorldPose>;
      boxes: SpatialBox[];
      mover: SpatialBox;
      riders: SpatialBox[];
      fallback: { x: number; y: number; z: number };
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
      onSelectAndPopup(active.placementId);
    }
  }, [onDraggingChange, onSelectAndPopup]);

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
        const targetX = hitVec.x * 100 + active.grabOffsetX;
        const targetZ = hitVec.z * 100 + active.grabOffsetZ;
        const resolved = moveWithPhysics(
          active.placementId,
          targetX,
          targetZ,
          active.snapshot
        );
        if (resolved) {
          active.snapshot.fallback = resolved;
        }
      }
    };

    const onPointerUp = () => {
      endDrag();
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [camera, gl, ndc, raycaster, hitVec, moveWithPhysics, onDraggingChange, endDrag]);

  const handleItemPointerDown = useCallback(
    (placement: Placement, e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();

      // Tap-to-place mode: tapping on top of another gear stacks/places target there!
      if (tapPlacePlacementId) {
        if (tapPlacePlacementId !== placement.id) {
          moveWithPhysics(
            tapPlacePlacementId,
            Math.round(e.point.x * 100),
            Math.round(e.point.z * 100)
          );
        }
        onTapPlaceComplete();
        return;
      }

      // Only initiate drag with primary button / touch
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const poses = computeWorldPoseMap(modePlacements);
      const boxes = buildWorldBoxes(modePlacements, poses);
      const mover = boxes.find((b) => b.id === placement.id);
      if (!mover) {
        onSelectAndPopup(placement.id);
        return;
      }

      const descendants = getAllDescendantIds(placement.id, modePlacements);
      const riders = findStackedRiders(placement.id, boxes).filter(
        (r) => !descendants.has(r.id)
      );

      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -mover.y / 100);
      const planeHit = new THREE.Vector3();
      const gotHit = e.ray.intersectPlane(plane, planeHit);
      const grabOffsetX = gotHit ? mover.x - planeHit.x * 100 : 0;
      const grabOffsetZ = gotHit ? mover.z - planeHit.z * 100 : 0;

      dragRef.current = {
        placementId: placement.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        hasDragged: false,
        plane,
        grabOffsetX,
        grabOffsetZ,
        snapshot: {
          list: modePlacements,
          poses,
          boxes,
          mover,
          riders,
          fallback: { x: mover.x, y: mover.y, z: mover.z },
        },
      };
    },
    [
      tapPlacePlacementId,
      moveWithPhysics,
      onTapPlaceComplete,
      modePlacements,
      buildWorldBoxes,
      onSelectAndPopup,
    ]
  );

  return (
    <group>
      {/* Invisible ground tap-target when Tap-to-Place mode is active */}
      {tapPlacePlacementId && (
        <mesh
          position={[0, 0.006, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            moveWithPhysics(
              tapPlacePlacementId,
              Math.round(e.point.x * 100),
              Math.round(e.point.z * 100)
            );
            onTapPlaceComplete();
          }}
        >
          <planeGeometry args={[12, 12]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.08} />
        </mesh>
      )}

      {roots.map((root) => (
        <PlacementNode3D
          key={root.id}
          placement={root}
          allPlacements={modePlacements}
          gearById={gearById}
          mode={mode}
          timeOfDay={timeOfDay}
          snowDepthCm={snowDepthCm}
          selectedPlacementId={selectedPlacementId}
          gizmoMode={gizmoMode}
          xrayContainers={xrayContainers}
          showGhostStatus={showGhostStatus}
          deployedLoadingIds={deployedLoadingIds}
          onPointerDownItem={handleItemPointerDown}
          onGizmoTransformEnd={(id, patch) => onBatchUpdate([{ id, patch }])}
          onShantyStatus={onShantyStatus}
        />
      ))}
    </group>
  );
}

interface PlacementNode3DProps {
  placement: Placement;
  allPlacements: Placement[];
  gearById: Map<string, GearItem>;
  mode: SimMode;
  timeOfDay: TimeOfDay;
  snowDepthCm: number;
  selectedPlacementId: string | null;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;
  showGhostStatus: boolean;
  deployedLoadingIds: Set<string>;
  onPointerDownItem: (p: Placement, e: ThreeEvent<PointerEvent>) => void;
  onGizmoTransformEnd: (
    id: string,
    pos: { pos_x: number; pos_y: number; pos_z: number; rot_y: number }
  ) => void;
  onShantyStatus?: (status: 'loaded' | 'fallback') => void;
}

function PlacementNode3D({
  placement,
  allPlacements,
  gearById,
  mode,
  timeOfDay,
  snowDepthCm,
  selectedPlacementId,
  gizmoMode,
  xrayContainers,
  showGhostStatus,
  deployedLoadingIds,
  onPointerDownItem,
  onGizmoTransformEnd,
  onShantyStatus,
}: PlacementNode3DProps) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);
  const gear = gearById.get(placement.gear_id);
  if (!gear) return null;

  const children = allPlacements.filter(
    (p) => p.parent_placement_id === placement.id
  );
  const isSelected = selectedPlacementId === placement.id;
  const isGhosted =
    showGhostStatus && mode === 'loading' && deployedLoadingIds.has(placement.id);
  const hideNestedChildren =
    isStorageContainerGear(gear) && !xrayContainers;
  const hasLitLanternInside = hasDescendantLitLantern(
    placement.id,
    allPlacements,
    gearById
  );

  const isGroundLocked = isGroundLockedInSetup(gear, mode);
  const isTentOnlyLocked =
    mode === 'setup' &&
    (gear.shape_preset === 'shanty_r' || gear.category === 'tent');

  const posM: [number, number, number] = [
    placement.pos_x / 100,
    isTentOnlyLocked ? 0 : Math.max(0, placement.pos_y) / 100,
    placement.pos_z / 100,
  ];
  const rotYRad = THREE.MathUtils.degToRad(placement.rot_y);

  return (
    <>
      <group
        ref={setGroupObj}
        position={posM}
        rotation={[0, rotYRad, 0]}
        onPointerDown={(e) => onPointerDownItem(placement, e)}
      >
        <GearMesh
          gear={gear}
          placement={placement}
          mode={mode}
          timeOfDay={timeOfDay}
          isSelected={isSelected}
          xrayContainers={xrayContainers}
          hasChildren={children.length > 0}
          hasLitLanternInside={hasLitLanternInside}
          ghosted={isGhosted}
          snowDepthCm={snowDepthCm}
          onShantyStatus={onShantyStatus}
        />

        {!hideNestedChildren &&
          children.map((child) => (
            <PlacementNode3D
              key={child.id}
              placement={child}
              allPlacements={allPlacements}
              gearById={gearById}
              mode={mode}
              timeOfDay={timeOfDay}
              snowDepthCm={snowDepthCm}
              selectedPlacementId={selectedPlacementId}
              gizmoMode={gizmoMode}
              xrayContainers={xrayContainers}
              showGhostStatus={showGhostStatus}
              deployedLoadingIds={deployedLoadingIds}
              onPointerDownItem={onPointerDownItem}
              onGizmoTransformEnd={onGizmoTransformEnd}
              onShantyStatus={onShantyStatus}
            />
          ))}
      </group>

      {isSelected && gizmoMode !== 'none' && groupObj && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          showX={gizmoMode === 'translate'}
          showY={gizmoMode === 'rotate' ? true : !isGroundLocked}
          showZ={gizmoMode === 'translate'}
          onObjectChange={() => {
            if (isGroundLocked && groupObj.position.y !== 0) {
              groupObj.position.y = 0;
            } else if (groupObj.position.y < 0) {
              groupObj.position.y = 0;
            }
          }}
          onMouseUp={() => {
            if (isGroundLocked) {
              groupObj.position.y = 0;
            }
            const p = groupObj.position;
            const yxz = new THREE.Euler().setFromQuaternion(
              groupObj.quaternion,
              'YXZ'
            );
            const rotDeg = Math.round(THREE.MathUtils.radToDeg(yxz.y));
            groupObj.rotation.set(0, THREE.MathUtils.degToRad(rotDeg), 0);
            onGizmoTransformEnd(placement.id, {
              pos_x: Math.round(p.x * 100),
              pos_y: isGroundLocked ? 0 : Math.max(0, Math.round(p.y * 100)),
              pos_z: Math.round(p.z * 100),
              rot_y: rotDeg,
            });
          }}
        />
      )}
    </>
  );
}
