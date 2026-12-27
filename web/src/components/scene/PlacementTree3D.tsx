import { useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  isGroundLockedInSetup,
  type GearItem,
  type GizmoMode,
  type Placement,
  type SimMode,
  type TimeOfDay,
} from '../../types';
import { GearMesh } from './GearMesh';

interface PlacementTree3DProps {
  placements: Placement[];
  gearById: Map<string, GearItem>;
  mode: SimMode;
  timeOfDay: TimeOfDay;
  selectedPlacementId: string | null;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;
  onSelect: (id: string) => void;
  onTransformEnd: (
    id: string,
    pos: { pos_x: number; pos_y: number; pos_z: number; rot_y: number }
  ) => void;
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
  timeOfDay,
  selectedPlacementId,
  gizmoMode,
  xrayContainers,
  onSelect,
  onTransformEnd,
  onShantyStatus,
}: PlacementTree3DProps) {
  const modePlacements = placements.filter((p) => p.mode === mode);
  const validIds = new Set(modePlacements.map((p) => p.id));

  // Root placements: parent is null or missing in current mode
  const roots = modePlacements.filter(
    (p) => !p.parent_placement_id || !validIds.has(p.parent_placement_id)
  );

  return (
    <group>
      {roots.map((root) => (
        <PlacementNode3D
          key={root.id}
          placement={root}
          allPlacements={modePlacements}
          gearById={gearById}
          mode={mode}
          timeOfDay={timeOfDay}
          selectedPlacementId={selectedPlacementId}
          gizmoMode={gizmoMode}
          xrayContainers={xrayContainers}
          onSelect={onSelect}
          onTransformEnd={onTransformEnd}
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
  selectedPlacementId: string | null;
  gizmoMode: GizmoMode;
  xrayContainers: boolean;
  onSelect: (id: string) => void;
  onTransformEnd: (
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
  selectedPlacementId,
  gizmoMode,
  xrayContainers,
  onSelect,
  onTransformEnd,
  onShantyStatus,
}: PlacementNode3DProps) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);
  const gear = gearById.get(placement.gear_id);
  if (!gear) return null;

  const children = allPlacements.filter(
    (p) => p.parent_placement_id === placement.id
  );
  const isSelected = selectedPlacementId === placement.id;
  const hasLitLanternInside = hasDescendantLitLantern(
    placement.id,
    allPlacements,
    gearById
  );

  const isGroundLocked = isGroundLockedInSetup(gear, mode);

  const posM: [number, number, number] = [
    placement.pos_x / 100,
    isGroundLocked ? 0 : Math.max(0, placement.pos_y) / 100,
    placement.pos_z / 100,
  ];
  const rotYRad = THREE.MathUtils.degToRad(placement.rot_y);

  return (
    <>
      <group
        ref={setGroupObj}
        position={posM}
        rotation={[0, rotYRad, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(placement.id);
        }}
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
          onShantyStatus={onShantyStatus}
        />

        {children.map((child) => (
          <PlacementNode3D
            key={child.id}
            placement={child}
            allPlacements={allPlacements}
            gearById={gearById}
            mode={mode}
            timeOfDay={timeOfDay}
            selectedPlacementId={selectedPlacementId}
            gizmoMode={gizmoMode}
            xrayContainers={xrayContainers}
            onSelect={onSelect}
            onTransformEnd={onTransformEnd}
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
            // Extract true full-range Y yaw (-180..180) without XYZ Euler gimbal flip
            const yxz = new THREE.Euler().setFromQuaternion(
              groupObj.quaternion,
              'YXZ'
            );
            const rotDeg = Math.round(THREE.MathUtils.radToDeg(yxz.y));
            groupObj.rotation.set(0, THREE.MathUtils.degToRad(rotDeg), 0);
            onTransformEnd(placement.id, {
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
