import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { SiteCarConfig, TimeOfDay } from '../../types';
import { normalizeAngleDeg } from '../../utils/placementPhysics';
import type { VehicleExtendedSpec } from '../../utils/vehicleSpecs';
import { VehicleModel3D } from './VehicleModel3D';
import { SelectionRing3D } from './SelectionRing3D';

interface SiteCarNode3DProps {
  siteCar: SiteCarConfig;
  spec: VehicleExtendedSpec;
  timeOfDay: TimeOfDay;
  snowDepthCm: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<SiteCarConfig>) => void;
  onDraggingChange: (dragging: boolean) => void;
}

function snapAngleSoft(deg: number): number {
  const norm = normalizeAngleDeg(deg);
  const nearest45 = Math.round(norm / 45) * 45;
  if (Math.abs(norm - nearest45) <= 2.5) {
    return normalizeAngleDeg(nearest45);
  }
  return Math.round(norm);
}

/**
 * Interactive 3D car placed on the 10m×10m campsite:
 * - One-tap selects the car and shows SelectionRing3D
 * - Dragging the outer ring rotates the car smoothly (360°)
 * - Dragging the center / car body moves the car within the 10m×10m site
 */
export function SiteCarNode3D({
  siteCar,
  spec,
  timeOfDay,
  snowDepthCm,
  isSelected,
  onSelect,
  onUpdate,
  onDraggingChange,
}: SiteCarNode3DProps) {
  const { camera, gl } = useThree();
  const [activeInteract, setActiveInteract] = useState<'move' | 'rotate' | null>(
    null
  );

  const dragRef = useRef<
    | {
        kind: 'move';
        startClientX: number;
        startClientY: number;
        hasDragged: boolean;
        grabOffsetX: number;
        grabOffsetZ: number;
        rotY: number;
      }
    | {
        kind: 'rotate';
        centerX: number;
        centerZ: number;
        startAngleRad: number;
        startRotY: number;
      }
    | null
  >(null);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hitVec = useMemo(() => new THREE.Vector3(), []);
  const groundPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    []
  );

  const clampInsideSite = useCallback(
    (xCm: number, zCm: number, rotYDeg: number) => {
      const rad = (rotYDeg * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const effW = spec.widthCm * cos + spec.lengthCm * sin;
      const effD = spec.widthCm * sin + spec.lengthCm * cos;
      const maxX = Math.max(0, 500 - effW / 2);
      const maxZ = Math.max(0, 500 - effD / 2);
      return {
        pos_x: Math.round(Math.max(-maxX, Math.min(maxX, xCm))),
        pos_z: Math.round(Math.max(-maxZ, Math.min(maxZ, zCm))),
      };
    },
    [spec.widthCm, spec.lengthCm]
  );

  useEffect(() => {
    const onPointerMove = (ev: PointerEvent) => {
      const active = dragRef.current;
      if (!active) return;

      const rect = gl.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(groundPlane, hitVec)) return;

      if (active.kind === 'rotate') {
        const currAngle = Math.atan2(
          hitVec.x * 100 - active.centerX,
          hitVec.z * 100 - active.centerZ
        );
        const deltaDeg = THREE.MathUtils.radToDeg(
          currAngle - active.startAngleRad
        );
        const nextRot = snapAngleSoft(active.startRotY + deltaDeg);
        const clamped = clampInsideSite(active.centerX, active.centerZ, nextRot);
        onUpdate({ rot_y: Math.round(nextRot), ...clamped });
        return;
      }

      const dist = Math.hypot(
        ev.clientX - active.startClientX,
        ev.clientY - active.startClientY
      );
      if (!active.hasDragged) {
        if (dist < 7) return;
        active.hasDragged = true;
        onSelect();
        setActiveInteract('move');
        onDraggingChange(true);
      }

      const targetX = hitVec.x * 100 + active.grabOffsetX;
      const targetZ = hitVec.z * 100 + active.grabOffsetZ;
      onUpdate(clampInsideSite(targetX, targetZ, active.rotY));
    };

    const onPointerUp = () => {
      const active = dragRef.current;
      if (!active) return;
      dragRef.current = null;
      setActiveInteract(null);
      onDraggingChange(false);
      if (active.kind === 'move' && !active.hasDragged) {
        onSelect();
      }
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
    groundPlane,
    clampInsideSite,
    onSelect,
    onUpdate,
    onDraggingChange,
  ]);

  const handleCenterDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const hit = new THREE.Vector3();
      const got = e.ray.intersectPlane(groundPlane, hit);
      dragRef.current = {
        kind: 'move',
        startClientX: e.clientX,
        startClientY: e.clientY,
        hasDragged: false,
        grabOffsetX: got ? siteCar.pos_x - hit.x * 100 : 0,
        grabOffsetZ: got ? siteCar.pos_z - hit.z * 100 : 0,
        rotY: siteCar.rot_y,
      };
    },
    [groundPlane, siteCar.pos_x, siteCar.pos_z, siteCar.rot_y]
  );

  const handleRingDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const hit = new THREE.Vector3();
      if (!e.ray.intersectPlane(groundPlane, hit)) return;
      const startAngleRad = Math.atan2(
        hit.x * 100 - siteCar.pos_x,
        hit.z * 100 - siteCar.pos_z
      );
      setActiveInteract('rotate');
      onDraggingChange(true);
      dragRef.current = {
        kind: 'rotate',
        centerX: siteCar.pos_x,
        centerZ: siteCar.pos_z,
        startAngleRad,
        startRotY: siteCar.rot_y,
      };
    },
    [groundPlane, siteCar.pos_x, siteCar.pos_z, siteCar.rot_y, onDraggingChange]
  );

  return (
    <group
      position={[siteCar.pos_x / 100, 0, siteCar.pos_z / 100]}
      rotation={[0, THREE.MathUtils.degToRad(siteCar.rot_y), 0]}
      onPointerDown={handleCenterDown}
    >
      <VehicleModel3D
        spec={spec}
        color={siteCar.color}
        timeOfDay={timeOfDay}
        hatchOpen={siteCar.hatch_open}
        snowDepthCm={snowDepthCm}
      />

      {isSelected && (
        <SelectionRing3D
          widthM={spec.widthCm / 100}
          depthM={spec.lengthCm / 100}
          isRotating={activeInteract === 'rotate'}
          isMoving={activeInteract === 'move'}
          onRingPointerDown={handleRingDown}
          onCenterPointerDown={handleCenterDown}
        />
      )}
    </group>
  );
}
