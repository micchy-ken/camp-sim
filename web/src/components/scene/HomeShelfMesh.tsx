import { useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { getShelfTierTopCm, type HomeShelf } from '../../types';

interface HomeShelfMeshProps {
  shelf: HomeShelf;
  isSelected: boolean;
  onSelectShelf?: () => void;
  onTierTap?: (tierIndex: number, e: ThreeEvent<MouseEvent>) => void;
}

const STYLE_COLORS = {
  wood_steel: {
    post: '#252a32',
    plank: '#9c7048',
    metalness: 0.55,
    plankRoughness: 0.78,
  },
  metal: {
    post: '#47505c',
    plank: '#616d7c',
    metalness: 0.65,
    plankRoughness: 0.45,
  },
  wood: {
    post: '#865e39',
    plank: '#b48a5e',
    metalness: 0.05,
    plankRoughness: 0.85,
  },
};

export function HomeShelfMesh({
  shelf,
  isSelected,
  onSelectShelf,
  onTierTap,
}: HomeShelfMeshProps) {
  const w = shelf.width_cm / 100;
  const d = shelf.depth_cm / 100;
  const h = shelf.height_cm / 100;
  const postSize = 0.034;
  const plankThickness = 0.03;

  const palette = STYLE_COLORS[shelf.style] ?? STYLE_COLORS.wood_steel;

  const tierTopsM = useMemo(
    () =>
      Array.from({ length: shelf.tiers }, (_, i) =>
        getShelfTierTopCm(shelf, i) / 100
      ),
    [shelf]
  );

  const postOffsets: [number, number][] = [
    [-w / 2 + postSize / 2, -d / 2 + postSize / 2],
    [w / 2 - postSize / 2, -d / 2 + postSize / 2],
    [-w / 2 + postSize / 2, d / 2 - postSize / 2],
    [w / 2 - postSize / 2, d / 2 - postSize / 2],
  ];

  const handleShelfClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectShelf?.();
  };

  return (
    <group>
      {/* 4 Upright Corner Posts */}
      {postOffsets.map(([px, pz], idx) => (
        <mesh
          key={idx}
          position={[px, h / 2, pz]}
          castShadow
          receiveShadow
          onClick={handleShelfClick}
        >
          <boxGeometry args={[postSize, h, postSize]} />
          <meshStandardMaterial
            color={palette.post}
            metalness={palette.metalness}
            roughness={0.48}
          />
        </mesh>
      ))}

      {/* Rear Horizontal Stabilizer Bars */}
      <mesh
        position={[0, h * 0.92, -d / 2 + 0.015]}
        castShadow
        onClick={handleShelfClick}
      >
        <boxGeometry args={[w - postSize, 0.025, 0.02]} />
        <meshStandardMaterial
          color={palette.post}
          metalness={palette.metalness}
          roughness={0.5}
        />
      </mesh>
      <mesh
        position={[0, h * 0.45, -d / 2 + 0.015]}
        castShadow
        onClick={handleShelfClick}
      >
        <boxGeometry args={[w - postSize, 0.018, 0.016]} />
        <meshStandardMaterial
          color={palette.post}
          metalness={palette.metalness}
          roughness={0.5}
        />
      </mesh>

      {/* Shelf Tier Planks (top face sits exactly at tierTopM) */}
      {tierTopsM.map((topM, idx) => (
        <group key={idx} position={[0, topM - plankThickness / 2, 0]}>
          {/* Wood / Metal Deck */}
          <mesh
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              if (onTierTap) {
                onTierTap(idx, e);
              } else {
                onSelectShelf?.();
              }
            }}
          >
            <boxGeometry args={[w - postSize * 0.6, plankThickness, d - 0.02]} />
            <meshStandardMaterial
              color={palette.plank}
              roughness={palette.plankRoughness}
              metalness={shelf.style === 'metal' ? 0.45 : 0.04}
            />
          </mesh>
          {/* Steel Front Trim Rail */}
          <mesh position={[0, -0.008, d / 2 - 0.012]}>
            <boxGeometry args={[w - postSize * 0.4, 0.022, 0.016]} />
            <meshStandardMaterial
              color={palette.post}
              metalness={palette.metalness}
              roughness={0.5}
            />
          </mesh>
        </group>
      ))}

      {/* Selection Ground Frame */}
      {isSelected && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w + 0.14, d + 0.14]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.22} />
        </mesh>
      )}
    </group>
  );
}
