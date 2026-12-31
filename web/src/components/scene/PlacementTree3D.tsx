import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  isStorageContainerGear,
  type GearItem,
  type GizmoMode,
  type Placement,
  type SimMode,
  type TimeOfDay,
} from '../../types';
import {
  buildPlacementWorldBoxes,
  computePlacementWorldPoses,
  findStackedRiders,
  getPlacementDescendantIds,
  getTiltedDimsCm,
  normalizeAngleDeg,
  resolveDragPosition,
  transformRiderWithBase,
  worldPoseToLocalPlacement,
  type SpaceBounds,
  type SpatialBox,
  type WorldPose,
} from '../../utils/placementPhysics';
import { getLoadingCeilingCm } from '../../utils/vehicleSpecs';
import { GearMesh } from './GearMesh';
import { SelectionRing3D } from './SelectionRing3D';

function snapAngleSoft(deg: number): number {
  const norm = normalizeAngleDeg(deg);
  const nearest45 = Math.round(norm / 45) * 45;
  if (Math.abs(norm - nearest45) <= 2.5) {
    return normalizeAngleDeg(nearest45);
  }
  return Math.round(norm);
}

interface PlacementTree3DProps {
  placements: Placement[];
  gearById: Map<string, GearItem>;
  mode: SimMode;
  cargoW: number;
  cargoD: number;
  cargoH: number;
  rearSeatW: number;
  rearSeatD: number;
  rearSeatH: number;
  siteCarObstacle?: {
    x: number;
    z: number;
    rotY: number;
    widthCm: number;
    lengthCm: number;
    heightCm: number;
  } | null;
  timeOfDay: TimeOfDay;
  snowDepthCm: number;
  selectedPlacementId: string | null;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;
  showGhostStatus: boolean;
  deployedLoadingIds: Set<string>;
  tapPlacePlacementId: string | null;
  onSelectItem: (id: string) => void;
  onUpdatePlacement: (id: string, patch: Partial<Placement>) => void;
  onBatchUpdate: (updates: { id: string; patch: Partial<Placement> }[]) => void;
  onDraggingChange: (dragging: boolean) => void;
  onTapPlaceComplete: () => void;
  onShantyStatus?: (status: 'loaded' | 'fallback') => void;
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
  rearSeatW,
  rearSeatD,
  rearSeatH,
  siteCarObstacle,
  timeOfDay,
  snowDepthCm,
  selectedPlacementId,
  gizmoMode,
  xrayContainers,
  showGhostStatus,
  deployedLoadingIds,
  tapPlacePlacementId,
  onSelectItem,
  onUpdatePlacement,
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
        minX: -220,
        maxX: 220,
        minZ: -220,
        maxZ: 220,
        floorY: 0,
        ceilingY: 220,
        getCeilingY: (x, z) =>
          getLoadingCeilingCm(
            x,
            z,
            cargoW,
            cargoD,
            cargoH,
            rearSeatW,
            rearSeatD,
            rearSeatH
          ),
        snapPlanes: {
          xEdges: [-cargoW / 2, cargoW / 2, -rearSeatW / 2, rearSeatW / 2],
          zEdges: [cargoD / 2, -cargoD / 2, -cargoD / 2 - rearSeatD],
        },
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
  }, [mode, cargoW, cargoD, cargoH, rearSeatW, rearSeatD, rearSeatH]);

  const buildWorldBoxes = useCallback(
    (list: Placement[], poses: Map<string, WorldPose>): SpatialBox[] => {
      const boxes = buildPlacementWorldBoxes(list, poses, gearById, mode);
      if (mode === 'setup' && siteCarObstacle) {
        const rad = (siteCarObstacle.rotY * Math.PI) / 180;
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        const effW =
          siteCarObstacle.widthCm * cos + siteCarObstacle.lengthCm * sin;
        const effD =
          siteCarObstacle.widthCm * sin + siteCarObstacle.lengthCm * cos;
        boxes.push({
          id: '__site_car_obstacle__',
          gear: {
            id: '__site_car__',
            name: 'サイト車両',
            category: 'other',
            shape_preset: 'lantern', // prevents gear from stacking on top of car roof
            model_path: null,
            color: '#64748b',
            packed_w_cm: siteCarObstacle.widthCm,
            packed_d_cm: siteCarObstacle.lengthCm,
            packed_h_cm: siteCarObstacle.heightCm,
            deployed_w_cm: siteCarObstacle.widthCm,
            deployed_d_cm: siteCarObstacle.lengthCm,
            deployed_h_cm: siteCarObstacle.heightCm,
            storage_tier: 'item',
            can_contain_loading: false,
            can_contain_setup: false,
            is_light_source: false,
            light_color: '#ffffff',
            light_intensity: 0,
            owned_qty: 1,
            home_location: '未設定',
            notes: '',
          },
          x: siteCarObstacle.x,
          y: 0,
          z: siteCarObstacle.z,
          rotY: siteCarObstacle.rotY,
          w: effW,
          d: effD,
          h: siteCarObstacle.heightCm,
          rawW: siteCarObstacle.widthCm,
          rawD: siteCarObstacle.lengthCm,
          isSolid: true,
        });
      }
      return boxes;
    },
    [gearById, mode, siteCarObstacle]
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
      const poses = snapshot?.poses ?? computePlacementWorldPoses(list);
      const boxes = snapshot?.boxes ?? buildWorldBoxes(list, poses);
      const mover = snapshot?.mover ?? boxes.find((b) => b.id === placementId);
      if (!mover) return null;

      const descendants = getPlacementDescendantIds(placementId, list);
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

      const moverLocal = worldPoseToLocalPlacement(
        { x: resolved.x, y: resolved.y, z: resolved.z, rotY: mover.rotY },
        moverParentPose
      );

      const updates: { id: string; patch: Partial<Placement> }[] = [
        {
          id: placementId,
          patch: {
            pos_x: moverLocal.pos_x,
            pos_y: moverLocal.pos_y,
            pos_z: moverLocal.pos_z,
          },
        },
      ];

      for (const r of riders) {
        const riderPl = byId.get(r.id);
        if (!riderPl) continue;
        const riderParentPose = riderPl.parent_placement_id
          ? poses.get(riderPl.parent_placement_id)
          : undefined;
        const riderLocal = worldPoseToLocalPlacement(
          { x: r.x + dx, y: r.y + dy, z: r.z + dz, rotY: r.rotY },
          riderParentPose
        );
        updates.push({
          id: r.id,
          patch: {
            pos_x: riderLocal.pos_x,
            pos_y: riderLocal.pos_y,
            pos_z: riderLocal.pos_z,
          },
        });
      }

      onBatchUpdate(updates);
      return resolved;
    },
    [modePlacements, buildWorldBoxes, spaceBounds, mode, onBatchUpdate]
  );

  // Active drag state ref (supports center move AND outer-ring rotation)
  const [activeInteract, setActiveInteract] = useState<{
    id: string;
    kind: 'move' | 'rotate';
  } | null>(null);

  const dragRef = useRef<
    | {
        kind: 'move';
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
      }
    | {
        kind: 'rotate';
        placementId: string;
        plane: THREE.Plane;
        startAngleRad: number;
        snapshot: {
          list: Placement[];
          poses: Map<string, WorldPose>;
          oldBase: WorldPose;
          riders: SpatialBox[];
        };
      }
    | null
  >(null);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hitVec = useMemo(() => new THREE.Vector3(), []);

  const endDrag = useCallback(() => {
    const active = dragRef.current;
    if (!active) return;
    dragRef.current = null;
    setActiveInteract(null);
    onDraggingChange(false);
    if (active.kind === 'move' && !active.hasDragged) {
      onSelectItem(active.placementId);
    }
  }, [onDraggingChange, onSelectItem]);

  useEffect(() => {
    const onPointerMove = (ev: PointerEvent) => {
      const active = dragRef.current;
      if (!active) return;

      const rect = gl.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      if (active.kind === 'rotate') {
        if (!raycaster.ray.intersectPlane(active.plane, hitVec)) return;
        const { list, poses, oldBase, riders } = active.snapshot;
        const currAngle = Math.atan2(
          hitVec.x * 100 - oldBase.x,
          hitVec.z * 100 - oldBase.z
        );
        const deltaDeg = THREE.MathUtils.radToDeg(
          currAngle - active.startAngleRad
        );
        const nextWorldRot = snapAngleSoft(oldBase.rotY + deltaDeg);
        const newBase: WorldPose = { ...oldBase, rotY: nextWorldRot };

        const byId = new Map(list.map((p) => [p.id, p]));
        const moverPl = byId.get(active.placementId);
        if (!moverPl) return;
        const moverParentPose = moverPl.parent_placement_id
          ? poses.get(moverPl.parent_placement_id)
          : undefined;
        const moverLocal = worldPoseToLocalPlacement(newBase, moverParentPose);

        const updates: { id: string; patch: Partial<Placement> }[] = [
          { id: active.placementId, patch: { rot_y: moverLocal.rot_y } },
        ];

        for (const r of riders) {
          const rPl = byId.get(r.id);
          const oldRiderPose = poses.get(r.id);
          if (!rPl || !oldRiderPose) continue;
          const newRiderWorld = transformRiderWithBase(
            oldRiderPose,
            oldBase,
            newBase
          );
          const riderParentPose = rPl.parent_placement_id
            ? poses.get(rPl.parent_placement_id)
            : undefined;
          updates.push({
            id: r.id,
            patch: worldPoseToLocalPlacement(newRiderWorld, riderParentPose),
          });
        }

        onBatchUpdate(updates);
        return;
      }

      const dist = Math.hypot(
        ev.clientX - active.startClientX,
        ev.clientY - active.startClientY
      );
      if (!active.hasDragged) {
        if (dist < 7) return;
        active.hasDragged = true;
        onSelectItem(active.placementId);
        setActiveInteract({ id: active.placementId, kind: 'move' });
        onDraggingChange(true);
      }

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
  }, [
    camera,
    gl,
    ndc,
    raycaster,
    hitVec,
    moveWithPhysics,
    onBatchUpdate,
    onDraggingChange,
    onSelectItem,
    endDrag,
  ]);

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

      const poses = computePlacementWorldPoses(modePlacements);
      const boxes = buildWorldBoxes(modePlacements, poses);
      const mover = boxes.find((b) => b.id === placement.id);
      if (!mover) {
        onSelectItem(placement.id);
        return;
      }

      const descendants = getPlacementDescendantIds(placement.id, modePlacements);
      const riders = findStackedRiders(placement.id, boxes).filter(
        (r) => !descendants.has(r.id)
      );

      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -mover.y / 100);
      const planeHit = new THREE.Vector3();
      const gotHit = e.ray.intersectPlane(plane, planeHit);
      const grabOffsetX = gotHit ? mover.x - planeHit.x * 100 : 0;
      const grabOffsetZ = gotHit ? mover.z - planeHit.z * 100 : 0;

      dragRef.current = {
        kind: 'move',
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
      onSelectItem,
    ]
  );

  const handleRingRotateDown = useCallback(
    (placement: Placement, e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const poses = computePlacementWorldPoses(modePlacements);
      const boxes = buildWorldBoxes(modePlacements, poses);
      const oldBase = poses.get(placement.id);
      if (!oldBase) return;

      const descendants = getPlacementDescendantIds(placement.id, modePlacements);
      const riders = findStackedRiders(placement.id, boxes).filter(
        (r) => !descendants.has(r.id)
      );

      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -oldBase.y / 100);
      const planeHit = new THREE.Vector3();
      if (!e.ray.intersectPlane(plane, planeHit)) return;

      const startAngleRad = Math.atan2(
        planeHit.x * 100 - oldBase.x,
        planeHit.z * 100 - oldBase.z
      );

      setActiveInteract({ id: placement.id, kind: 'rotate' });
      onDraggingChange(true);
      dragRef.current = {
        kind: 'rotate',
        placementId: placement.id,
        plane,
        startAngleRad,
        snapshot: {
          list: modePlacements,
          poses,
          oldBase,
          riders,
        },
      };
    },
    [modePlacements, buildWorldBoxes, onDraggingChange]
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
          activeInteract={activeInteract}
          onPointerDownItem={handleItemPointerDown}
          onPointerDownRing={handleRingRotateDown}
          onGizmoTransformEnd={(id, patch) => onUpdatePlacement(id, patch)}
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
  activeInteract: { id: string; kind: 'move' | 'rotate' } | null;
  onPointerDownItem: (p: Placement, e: ThreeEvent<PointerEvent>) => void;
  onPointerDownRing: (p: Placement, e: ThreeEvent<PointerEvent>) => void;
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
  activeInteract,
  onPointerDownItem,
  onPointerDownRing,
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

  const isTentOnlyLocked =
    mode === 'setup' &&
    (gear.shape_preset === 'shanty_r' || gear.category === 'tent');

  const posM: [number, number, number] = [
    placement.pos_x / 100,
    isTentOnlyLocked ? 0 : Math.max(0, placement.pos_y) / 100,
    placement.pos_z / 100,
  ];
  const rotYRad = THREE.MathUtils.degToRad(placement.rot_y);
  const tilted =
    mode === 'loading'
      ? getTiltedDimsCm(
          gear.packed_w_cm,
          gear.packed_d_cm,
          gear.packed_h_cm,
          placement.config
        )
      : { w: gear.deployed_w_cm, d: gear.deployed_d_cm, h: gear.deployed_h_cm };
  const footprintW = tilted.w / 100;
  const footprintD = tilted.d / 100;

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

        {isSelected && (
          <SelectionRing3D
            widthM={footprintW}
            depthM={footprintD}
            isRotating={
              activeInteract?.id === placement.id &&
              activeInteract.kind === 'rotate'
            }
            isMoving={
              activeInteract?.id === placement.id &&
              activeInteract.kind === 'move'
            }
            onRingPointerDown={(e) => onPointerDownRing(placement, e)}
            onCenterPointerDown={(e) => onPointerDownItem(placement, e)}
          />
        )}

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
              activeInteract={activeInteract}
              onPointerDownItem={onPointerDownItem}
              onPointerDownRing={onPointerDownRing}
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
          showY={gizmoMode === 'rotate' ? true : !isTentOnlyLocked}
          showZ={gizmoMode === 'translate'}
          onObjectChange={() => {
            if (isTentOnlyLocked && groupObj.position.y !== 0) {
              groupObj.position.y = 0;
            } else if (groupObj.position.y < 0) {
              groupObj.position.y = 0;
            }
          }}
          onMouseUp={() => {
            if (isTentOnlyLocked) {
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
              pos_y: isTentOnlyLocked ? 0 : Math.max(0, Math.round(p.y * 100)),
              pos_z: Math.round(p.z * 100),
              rot_y: rotDeg,
            });
          }}
        />
      )}
    </>
  );
}
