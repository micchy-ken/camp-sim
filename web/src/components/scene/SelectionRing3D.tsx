import { useEffect, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

interface SelectionRing3DProps {
  widthM: number;
  depthM: number;
  isRotating?: boolean;
  isMoving?: boolean;
  onRingPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onCenterPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}

/**
 * Interactive 3D selection circle rendered at the base of a selected gear:
 * - Dragging the outer ring rotates the gear (and stacked riders) around Y-axis.
 * - Dragging the inner center disc (or gear body) moves the gear (and stacked riders).
 */
export function SelectionRing3D({
  widthM,
  depthM,
  isRotating = false,
  isMoving = false,
  onRingPointerDown,
  onCenterPointerDown,
}: SelectionRing3DProps) {
  const [hoveredPart, setHoveredPart] = useState<'none' | 'ring' | 'center'>(
    'none'
  );

  useEffect(() => {
    if (isRotating) {
      document.body.style.cursor = 'grabbing';
    } else if (isMoving) {
      document.body.style.cursor = 'move';
    } else if (hoveredPart === 'ring') {
      document.body.style.cursor = 'grab';
    } else if (hoveredPart === 'center') {
      document.body.style.cursor = 'move';
    } else {
      document.body.style.cursor = '';
    }
    return () => {
      document.body.style.cursor = '';
    };
  }, [hoveredPart, isRotating, isMoving]);

  // Circumradius of footprint + comfortable margin (min 28cm radius for easy touch)
  const footprintR = Math.hypot(widthM / 2, depthM / 2);
  const outerR = Math.max(0.28, footprintR + 0.14);
  const ringBandHalf = Math.min(0.15, Math.max(0.085, outerR * 0.18));
  const innerMoveR = Math.max(0.14, outerR - ringBandHalf);
  const ringThick = Math.min(0.032, Math.max(0.018, outerR * 0.035));
  const handleR = Math.min(0.048, Math.max(0.026, outerR * 0.055));

  const ringColor =
    isRotating || hoveredPart === 'ring' ? '#38bdf8' : '#fbbf24';
  const centerColor =
    isMoving || hoveredPart === 'center' ? '#38bdf8' : '#fbbf24';

  const handleAngles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];

  return (
    <group position={[0, 0.018, 0]}>
      {/* ============================================================
          1. Center Move Disc (drag to translate)
         ============================================================ */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          onCenterPointerDown(e);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredPart('center');
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHoveredPart((prev) => (prev === 'center' ? 'none' : prev));
        }}
      >
        <circleGeometry args={[innerMoveR, 40]} />
        <meshBasicMaterial
          color={centerColor}
          transparent
          opacity={isMoving ? 0.22 : hoveredPart === 'center' ? 0.16 : 0.09}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Subtle center move reticle */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[
            Math.max(0.035, innerMoveR * 0.24),
            Math.max(0.048, innerMoveR * 0.24 + 0.012),
            32,
          ]}
        />
        <meshBasicMaterial
          color={centerColor}
          transparent
          opacity={isMoving ? 0.85 : 0.45}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* ============================================================
          2. Outer Rotation Ring (drag circumference to rotate Y)
         ============================================================ */}
      {/* Soft outer glow halo */}
      <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[outerR - ringThick * 1.9, outerR + ringThick * 1.9, 64]}
        />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={isRotating || hoveredPart === 'ring' ? 0.28 : 0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Crisp main ring */}
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[outerR - ringThick, outerR + ringThick, 64]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={0.95}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 4 cardinal grip handles along circumference (+Z has forward arrow) */}
      {handleAngles.map((ang, idx) => {
        const hx = Math.sin(ang) * outerR;
        const hz = Math.cos(ang) * outerR;
        return (
          <group key={idx} position={[hx, 0.012, hz]} rotation={[0, ang, 0]}>
            {idx === 0 ? (
              <mesh
                rotation={[Math.PI / 2, 0, 0]}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onRingPointerDown(e);
                }}
              >
                <coneGeometry args={[handleR * 1.15, handleR * 2.2, 4]} />
                <meshBasicMaterial color={ringColor} />
              </mesh>
            ) : (
              <mesh
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onRingPointerDown(e);
                }}
              >
                <sphereGeometry args={[handleR * 0.78, 12, 12]} />
                <meshBasicMaterial color={ringColor} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Generous invisible hit ring for effortless touch/mouse rotation */}
      <mesh
        position={[0, 0.006, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          onRingPointerDown(e);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredPart('ring');
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHoveredPart((prev) => (prev === 'ring' ? 'none' : prev));
        }}
      >
        <ringGeometry
          args={[innerMoveR, outerR + ringBandHalf + 0.06, 48]}
        />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
