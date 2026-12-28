import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ShantyConfig, ShantyPatternId, SimMode, TimeOfDay } from '../../types';

interface ShantyRModelProps {
  modelPath: string | null;
  mode: SimMode;
  widthM: number;
  depthM: number;
  heightM: number;
  color: string;
  timeOfDay: TimeOfDay;
  hasLitLanternInside: boolean;
  xray: boolean;
  ghosted?: boolean;
  snowDepthCm?: number;
  shantyConfig?: ShantyConfig;
  onModelStatus?: (status: 'loaded' | 'fallback') => void;
}

type Vec3 = [number, number, number];

/** Build a smooth quad-strip or quad mesh from 4 corners [bl, br, tr, tl] */
function createQuadGeometry(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    ...p0, ...p1, ...p2,
    ...p0, ...p2, ...p3,
  ]);
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Build a triangle mesh from 3 points */
function createTriGeometry(p0: Vec3, p1: Vec3, p2: Vec3): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertices = new Float32Array([...p0, ...p1, ...p2]);
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Compute arch profile points from left ground (-halfW, 0) over peak (0, height) to right ground (+halfW, 0).
 * Uses ogawa Shanty R's characteristic tapered-base curved arch silhouette.
 */
function sampleArchProfile(
  z: number,
  halfW: number,
  height: number,
  segments = 16
): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 = left ground, 0.5 = peak, 1 = right ground
    const u = (t - 0.5) * 2; // -1 .. +1
    // Tapered arch: slightly wider base, rounded shoulders, clean dome peak
    const x = u * halfW * (0.9 + 0.1 * Math.cos((u * Math.PI) / 2));
    const y = height * Math.pow(Math.max(0, 1 - u * u), 0.72);
    pts.push([x, y, z]);
  }
  return pts;
}

/** Loft a smooth surface across an ordered list of arch cross-sections */
function createLoftedShellGeometry(profiles: Vec3[][]): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let r = 0; r < profiles.length - 1; r++) {
    const a = profiles[r];
    const b = profiles[r + 1];
    for (let i = 0; i < a.length - 1; i++) {
      const a0 = a[i];
      const a1 = a[i + 1];
      const b0 = b[i];
      const b1 = b[i + 1];
      positions.push(...a0, ...b0, ...b1);
      positions.push(...a0, ...b1, ...a1);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Create a curved tube along 3D control points (used for pole sleeves & arches) */
function createTubeFromPoints(points: Vec3[], radius = 0.022, tubularSegments = 24): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
}

/** Create a straight cylinder segment between two 3D points (for poles & guy lines) */
function SegmentRod({
  from,
  to,
  radius,
  color,
  opacity = 1,
  metalness = 0.4,
  roughness = 0.4,
}: {
  from: Vec3;
  to: Vec3;
  radius: number;
  color: string;
  opacity?: number;
  metalness?: number;
  roughness?: number;
}) {
  const { mid, length, quat } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    return { mid: m, length: len, quat: q };
  }, [from, to]);

  if (length < 0.001) return null;

  return (
    <mesh position={mid} quaternion={quat} castShadow={radius >= 0.01}>
      <cylinderGeometry args={[radius, radius, length, 8]} />
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}

/**
 * Dedicated ogawa Shanty R renderer:
 * - Supports custom GLB (/models/shanty_r.glb) when present (unless preferProcedural is true).
 * - Built-in high-detail ogawa Shanty R procedural model reproduces all 9 front-flap & side-mesh
 *   arrangements, signature X-crossed brown pole sleeves, guy lines, and night translucent glow.
 */
export function ShantyRModel({
  modelPath,
  mode,
  widthM,
  depthM,
  heightM,
  color,
  timeOfDay,
  hasLitLanternInside,
  xray,
  ghosted = false,
  snowDepthCm = 0,
  shantyConfig,
  onModelStatus,
}: ShantyRModelProps) {
  const [loadedScene, setLoadedScene] = useState<THREE.Group | null>(null);
  const rawPath = (modelPath || '/models/shanty_r.glb').replace(/^\/+/, '');
  const effectivePath = `${import.meta.env.BASE_URL}${rawPath}`;
  const preferProcedural = shantyConfig?.preferProcedural ?? false;

  useEffect(() => {
    if (mode !== 'setup') return;
    let cancelled = false;
    const loader = new GLTFLoader();

    async function loadGlb() {
      try {
        const res = await fetch(effectivePath);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength < 12) throw new Error('Too small');
        const magic = new Uint8Array(buffer, 0, 4);
        const isGlb =
          magic[0] === 0x67 &&
          magic[1] === 0x6c &&
          magic[2] === 0x54 &&
          magic[3] === 0x46;
        if (!isGlb) throw new Error('Not binary GLB');

        loader.parse(
          buffer,
          '',
          (gltf) => {
            if (cancelled) return;
            const root = gltf.scene.clone(true);
            const box = new THREE.Box3().setFromObject(root);
            const size = new THREE.Vector3();
            box.getSize(size);
            if (size.x > 0 && size.y > 0 && size.z > 0) {
              const uniformScale = Math.min(
                widthM / size.x,
                heightM / size.y,
                depthM / size.z
              );
              root.scale.setScalar(uniformScale);
              const scaledBox = new THREE.Box3().setFromObject(root);
              const scaledCenter = new THREE.Vector3();
              scaledBox.getCenter(scaledCenter);
              root.position.set(
                -scaledCenter.x,
                -scaledBox.min.y,
                -scaledCenter.z
              );
            }
            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            setLoadedScene(root);
            onModelStatus?.('loaded');
          },
          () => {
            if (!cancelled) {
              setLoadedScene(null);
              onModelStatus?.('fallback');
            }
          }
        );
      } catch {
        if (!cancelled) {
          setLoadedScene(null);
          onModelStatus?.('fallback');
        }
      }
    }

    loadGlb();
    return () => {
      cancelled = true;
    };
  }, [effectivePath, mode, widthM, depthM, heightM, onModelStatus]);

  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const glowIntensity = isNight
    ? hasLitLanternInside
      ? 0.92
      : 0.35
    : isEvening && hasLitLanternInside
      ? 0.25
      : 0;

  useEffect(() => {
    if (!loadedScene) return;
    loadedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            if (ghosted) {
              mat.emissive.set('#38bdf8');
              mat.emissiveIntensity = 0.25;
              mat.transparent = true;
              mat.opacity = 0.28;
              mat.depthWrite = false;
            } else {
              mat.emissive.set(glowIntensity > 0 ? '#ff9d42' : '#000000');
              mat.emissiveIntensity = glowIntensity * 0.65;
              mat.transparent = xray;
              mat.opacity = xray ? 0.45 : 1;
              mat.depthWrite = true;
            }
            mat.needsUpdate = true;
          }
        }
      }
    });
  }, [loadedScene, glowIntensity, xray, ghosted]);

  // Packed storage bag in Loading / Packed mode
  if (mode === 'loading') {
    return (
      <group>
        <mesh
          position={[0, heightM / 2, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={!ghosted}
          receiveShadow={!ghosted}
        >
          <cylinderGeometry args={[heightM / 2, heightM / 2, widthM, 20]} />
          <meshStandardMaterial
            color={color}
            emissive={ghosted ? '#38bdf8' : '#000000'}
            emissiveIntensity={ghosted ? 0.25 : 0}
            roughness={0.82}
            transparent={ghosted}
            opacity={ghosted ? 0.28 : 1}
            depthWrite={!ghosted}
          />
        </mesh>
        {[-widthM * 0.22, widthM * 0.22].map((x, idx) => (
          <mesh
            key={idx}
            position={[x, heightM / 2, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={!ghosted}
          >
            <cylinderGeometry
              args={[heightM / 2 + 0.008, heightM / 2 + 0.008, 0.04, 20]}
            />
            <meshStandardMaterial
              color="#3c2f24"
              emissive={ghosted ? '#38bdf8' : '#000000'}
              emissiveIntensity={ghosted ? 0.2 : 0}
              roughness={0.9}
              transparent={ghosted}
              opacity={ghosted ? 0.28 : 1}
              depthWrite={!ghosted}
            />
          </mesh>
        ))}
      </group>
    );
  }

  // Loaded custom GLB (if present and user didn't force procedural mode)
  if (loadedScene && !preferProcedural) {
    return (
      <group>
        <primitive object={loadedScene} />
        {isNight && (
          <pointLight
            position={[0, heightM * 0.58, depthM * 0.12]}
            color="#ffad55"
            intensity={hasLitLanternInside ? 3.8 : 1.4}
            distance={8.5}
            decay={2}
          />
        )}
      </group>
    );
  }

  const pattern: ShantyPatternId = shantyConfig?.shantyPattern ?? 6;
  const sideMesh =
    shantyConfig?.sideMesh !== undefined
      ? shantyConfig.sideMesh
      : pattern !== 1;

  return (
    <ShantyRProcedural
      widthM={widthM}
      depthM={depthM}
      heightM={heightM}
      color={color}
      pattern={pattern}
      sideMesh={sideMesh}
      glowIntensity={glowIntensity}
      isNight={isNight}
      hasLitLanternInside={hasLitLanternInside}
      xray={xray || ghosted}
      ghosted={ghosted}
      snowDepthCm={snowDepthCm}
    />
  );
}

interface ProceduralProps {
  widthM: number;
  depthM: number;
  heightM: number;
  color: string;
  pattern: ShantyPatternId;
  sideMesh: boolean;
  glowIntensity: number;
  isNight: boolean;
  hasLitLanternInside: boolean;
  xray: boolean;
  ghosted?: boolean;
  snowDepthCm?: number;
}

function ShantyRProcedural({
  widthM,
  depthM,
  heightM,
  color,
  pattern,
  sideMesh,
  glowIntensity,
  isNight,
  hasLitLanternInside,
  xray,
  ghosted = false,
  snowDepthCm = 0,
}: ProceduralProps) {
  // Proportions faithful to real ogawa Shanty R (260 x 450 x 215 cm)
  const hw = widthM / 2; // ~1.30m
  const hFront = heightM; // ~2.15m
  const hMid = heightM * 0.91;
  const hBack = heightM * 0.74;
  const hTail = heightM * 0.34;

  // Longitudinal Z stations (center at 0, front entrance toward +Z)
  const zRearGround = -depthM * 0.49; // -2.20m
  const zRearCurve = -depthM * 0.43; // -1.94m
  const zBackArch = -depthM * 0.28; // -1.26m
  const zMid = -depthM * 0.08; // -0.36m
  const zFrontArch = depthM * 0.13; // +0.58m
  const zNoseGround = depthM * 0.41; // +1.85m (when closed)

  const darkBrown = '#523e2e';
  const sleeveColor = '#5e4937';
  const poleSilver = '#b6bec6';
  const guyLineColor = '#e2dfd5';

  // Lofted tent body shell (roof + upper walls) & rear enclosure
  const bodyGeoms = useMemo(() => {
    const segs = 16;
    const pFront = sampleArchProfile(zFrontArch, hw, hFront, segs);
    const pMid = sampleArchProfile(zMid, hw * 0.96, hMid, segs);
    const pBack = sampleArchProfile(zBackArch, hw * 0.89, hBack, segs);
    const pCurve = sampleArchProfile(zRearCurve, hw * 0.84, hTail, segs);
    const pTailGround: Vec3[] = pCurve.map(([x, ,]) => [x * 0.95, 0, zRearGround]);

    // When sideMesh is true, leave lower-side window cutouts on the front-to-mid bay
    // by splitting the arch into left lower side (0..3), roof crown (3..13), right lower side (13..16)
    const sliceRange = (profiles: Vec3[][], start: number, end: number) =>
      profiles.map((p) => p.slice(start, end + 1));

    const roofProfiles = sliceRange([pFront, pMid, pBack, pCurve, pTailGround], 3, 13);
    const rearLeftProfiles = sliceRange([pMid, pBack, pCurve, pTailGround], 0, 3);
    const rearRightProfiles = sliceRange([pMid, pBack, pCurve, pTailGround], 13, segs);
    const frontLeftWindowProfiles = sliceRange([pFront, pMid], 0, 3);
    const frontRightWindowProfiles = sliceRange([pFront, pMid], 13, segs);

    // Tapered perimeter mud skirt following the exact ground footprint
    const skirtH = 0.13;
    const makeSkirtStrip = (groundPts: Vec3[]) => {
      const bottomRow: Vec3[] = groundPts.map(([x, , z]) => [x, 0, z]);
      const topRow: Vec3[] = groundPts.map(([x, , z]) => [x * 0.985, skirtH, z]);
      return createLoftedShellGeometry([bottomRow, topRow]);
    };
    const leftSkirtGeom = makeSkirtStrip([
      pFront[0],
      pMid[0],
      pBack[0],
      pTailGround[0],
    ]);
    const rightSkirtGeom = makeSkirtStrip([
      pFront[segs],
      pMid[segs],
      pBack[segs],
      pTailGround[segs],
    ]);

    // Arched hanging inner tent strictly nested inside the outer curved flysheet
    const innerSegs = 12;
    const zInnerFront = zMid + 0.04;
    const zInnerMid = (zMid + zBackArch) * 0.5;
    const zInnerBack = zBackArch - 0.36;
    const pInFront = sampleArchProfile(zInnerFront, hw * 0.8, hMid * 0.78, innerSegs);
    const pInMid = sampleArchProfile(zInnerMid, hw * 0.78, hBack * 0.84, innerSegs);
    const pInBack = sampleArchProfile(zInnerBack, hw * 0.7, hBack * 0.62, innerSegs);

    const innerShellGeom = createLoftedShellGeometry([pInFront, pInMid, pInBack]);

    // Front & back flat arch faces closing the inner tent
    const makeArchCap = (archPts: Vec3[], reverse = false) => {
      const positions: number[] = [];
      const zVal = archPts[0][2];
      const centerBottom: Vec3 = [0, 0.02, zVal];
      for (let i = 0; i < archPts.length - 1; i++) {
        const a = archPts[i];
        const b = archPts[i + 1];
        if (reverse) {
          positions.push(...centerBottom, ...b, ...a);
        } else {
          positions.push(...centerBottom, ...a, ...b);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.computeVertexNormals();
      return g;
    };
    const innerFrontWallGeom = makeArchCap(pInFront, false);
    const innerBackWallGeom = makeArchCap(pInBack, true);

    // D-shaped dark mesh/zipper door accent on front face of inner tent
    const pDoor = sampleArchProfile(zInnerFront + 0.012, hw * 0.42, hMid * 0.52, 10);
    const innerDoorGeom = makeArchCap(pDoor, false);

    // Inner bathtub floor
    const innerFloorGeom = createQuadGeometry(
      [pInBack[0][0], 0.025, zInnerBack],
      [pInBack[innerSegs][0], 0.025, zInnerBack],
      [pInFront[innerSegs][0], 0.025, zInnerFront],
      [pInFront[0][0], 0.025, zInnerFront]
    );

    // Pole sleeve tubes hugging the outer arch surface cleanly
    const frontArchTube = createTubeFromPoints(pFront, 0.022, 24);
    const backArchTube = createTubeFromPoints(pBack, 0.02, 20);
    // Signature X-crossed diagonal side poles (left & right) strictly on the loft surface
    const leftDiag1 = createTubeFromPoints(
      [pFront[0], pMid[2], pBack[3]],
      0.018,
      14
    );
    const leftDiag2 = createTubeFromPoints(
      [pFront[3], pMid[2], pBack[0]],
      0.018,
      14
    );
    const rightDiag1 = createTubeFromPoints(
      [pFront[segs], pMid[segs - 2], pBack[segs - 3]],
      0.018,
      14
    );
    const rightDiag2 = createTubeFromPoints(
      [pFront[segs - 3], pMid[segs - 2], pBack[segs]],
      0.018,
      14
    );
    // Ridge spine sleeve
    const ridgeTube = createTubeFromPoints(
      [pFront[8], pMid[8], pBack[8], pCurve[8]],
      0.018,
      16
    );

    // Triangular front vestibule side wings (connecting front arch sides to front nose corners)
    const leftShoulder = pFront[3];
    const rightShoulder = pFront[segs - 3];
    const leftBase = pFront[0];
    const rightBase = pFront[segs];
    const leftNoseGround: Vec3 = [-hw * 1.04, 0, zNoseGround];
    const rightNoseGround: Vec3 = [hw * 1.04, 0, zNoseGround];

    const leftWingTri = createTriGeometry(leftBase, leftNoseGround, leftShoulder);
    const rightWingTri = createTriGeometry(rightBase, rightShoulder, rightNoseGround);

    // Closed sloped front panel (Patterns 1 & 2)
    const frontPeak = pFront[8];
    const closedNoseCenter: Vec3 = [0, 0, zNoseGround + 0.12];
    const closedFrontLeft = createQuadGeometry(
      leftNoseGround,
      closedNoseCenter,
      frontPeak,
      leftShoulder
    );
    const closedFrontRight = createQuadGeometry(
      closedNoseCenter,
      rightNoseGround,
      rightShoulder,
      frontPeak
    );

    return {
      roofGeom: createLoftedShellGeometry(roofProfiles),
      rearLeftGeom: createLoftedShellGeometry(rearLeftProfiles),
      rearRightGeom: createLoftedShellGeometry(rearRightProfiles),
      frontLeftWindowGeom: createLoftedShellGeometry(frontLeftWindowProfiles),
      frontRightWindowGeom: createLoftedShellGeometry(frontRightWindowProfiles),
      leftSkirtGeom,
      rightSkirtGeom,
      innerShellGeom,
      innerFrontWallGeom,
      innerBackWallGeom,
      innerDoorGeom,
      innerFloorGeom,
      frontArchTube,
      backArchTube,
      leftDiag1,
      leftDiag2,
      rightDiag1,
      rightDiag2,
      ridgeTube,
      leftWingTri,
      rightWingTri,
      closedFrontLeft,
      closedFrontRight,
      leftShoulder,
      rightShoulder,
      frontPeak,
      leftBase,
      rightBase,
      leftNoseGround,
      rightNoseGround,
    };
  }, [hw, hFront, hMid, hBack, hTail, zFrontArch, zMid, zBackArch, zRearCurve, zRearGround, zNoseGround]);

  // Compute Front 2-Stage Flap geometry, canopy poles & guy lines for Patterns 4..9
  const canopyData = useMemo(() => {
    if (pattern <= 3) return null;

    const { leftShoulder, rightShoulder, frontPeak } = bodyGeoms;
    const wFlap = hw * 0.94; // ~1.22m half width
    const len1 = depthM * 0.34; // Stage 1 depth (~1.53m)
    const len2 = depthM * 0.29; // Stage 2 depth (~1.30m)
    const z1 = zFrontArch + len1;

    // Height & tilt configuration matching the 6 raised patterns (Middle & Bottom rows of photo)
    let y1Side = hFront * 0.87; // ~1.87m
    let y1Peak = hFront * 0.94; // ~2.02m
    let hasStage2 = false;
    let stage2LeftEnd: Vec3 = [-wFlap, y1Side, z1];
    let stage2MidEnd: Vec3 = [0, y1Peak, z1];
    let stage2RightEnd: Vec3 = [wFlap, y1Side, z1];
    let frontPoles: { top: Vec3; bottom: Vec3 }[] = [];
    const guyLines: { from: Vec3; to: Vec3 }[] = [];

    if (pattern === 4) {
      // Middle-Left: 1-stage flat canopy (2 poles)
      y1Side = hFront * 0.86;
      y1Peak = hFront * 0.93;
      hasStage2 = false;
    } else if (pattern === 5) {
      // Middle-Middle: 2-stage with dramatic asymmetric folded wing / angled left drop
      y1Side = hFront * 0.9;
      y1Peak = hFront * 0.98;
      hasStage2 = true;
      stage2LeftEnd = [-wFlap * 1.18, hFront * 0.44, z1 + len2 * 0.82];
      stage2MidEnd = [-wFlap * 0.15, hFront * 0.62, z1 + len2 * 0.9];
      stage2RightEnd = [wFlap * 0.85, hFront * 0.78, z1 + len2 * 0.65];
    } else if (pattern === 6) {
      // Middle-Right: 2-stage full flat tarp (4 poles!)
      y1Side = hFront * 0.9;
      y1Peak = hFront * 0.98;
      hasStage2 = true;
      const y2Side = hFront * 0.84;
      const y2Peak = hFront * 0.91;
      const z2 = z1 + len2;
      stage2LeftEnd = [-wFlap, y2Side, z2];
      stage2MidEnd = [0, y2Peak, z2];
      stage2RightEnd = [wFlap, y2Side, z2];
      frontPoles = [
        { top: stage2LeftEnd, bottom: [stage2LeftEnd[0], 0, stage2LeftEnd[2]] },
        { top: stage2RightEnd, bottom: [stage2RightEnd[0], 0, stage2RightEnd[2]] },
      ];
    } else if (pattern === 7) {
      // Bottom-Left: 2-stage gentle slope down to medium poles (4 poles!)
      y1Side = hFront * 0.93;
      y1Peak = hFront * 1.01;
      hasStage2 = true;
      const y2Side = hFront * 0.68;
      const y2Peak = hFront * 0.74;
      const z2 = z1 + len2 * 0.94;
      stage2LeftEnd = [-wFlap, y2Side, z2];
      stage2MidEnd = [0, y2Peak, z2];
      stage2RightEnd = [wFlap, y2Side, z2];
      frontPoles = [
        { top: stage2LeftEnd, bottom: [stage2LeftEnd[0], 0, stage2LeftEnd[2]] },
        { top: stage2RightEnd, bottom: [stage2RightEnd[0], 0, stage2RightEnd[2]] },
      ];
    } else if (pattern === 8) {
      // Bottom-Middle: 2-stage shade drop (2 poles + front guy lines)
      y1Side = hFront * 0.91;
      y1Peak = hFront * 0.99;
      hasStage2 = true;
      const y2Side = hFront * 0.5;
      const y2Peak = hFront * 0.56;
      const z2 = z1 + len2 * 0.84;
      stage2LeftEnd = [-wFlap * 1.02, y2Side, z2];
      stage2MidEnd = [0, y2Peak, z2];
      stage2RightEnd = [wFlap * 1.02, y2Side, z2];
    } else if (pattern === 9) {
      // Bottom-Right: 2-stage deep privacy/wind drop (2 poles + steep guy lines)
      y1Side = hFront * 0.89;
      y1Peak = hFront * 0.97;
      hasStage2 = true;
      const y2Side = hFront * 0.34;
      const y2Peak = hFront * 0.4;
      const z2 = z1 + len2 * 0.72;
      stage2LeftEnd = [-wFlap * 1.04, y2Side, z2];
      stage2MidEnd = [0, y2Peak, z2];
      stage2RightEnd = [wFlap * 1.04, y2Side, z2];
    }

    const p1Left: Vec3 = [-wFlap, y1Side, z1];
    const p1Mid: Vec3 = [0, y1Peak, z1];
    const p1Right: Vec3 = [wFlap, y1Side, z1];

    // Main pair of upright poles (at Stage 1 front corners)
    const mainPoles = [
      { top: p1Left, bottom: [p1Left[0], 0, p1Left[2]] as Vec3 },
      { top: p1Right, bottom: [p1Right[0], 0, p1Right[2]] as Vec3 },
    ];

    // Guy lines from main poles
    guyLines.push(
      { from: p1Left, to: [p1Left[0] - 0.75, 0, p1Left[2] + 0.55] },
      { from: p1Right, to: [p1Right[0] + 0.75, 0, p1Right[2] + 0.55] }
    );

    // Stage 1 canopy left & right pitched roof panels
    const stage1Left = createQuadGeometry(leftShoulder, p1Left, p1Mid, frontPeak);
    const stage1Right = createQuadGeometry(frontPeak, p1Mid, p1Right, rightShoulder);

    // Optional Stage 2 extension canopy
    let stage2Left: THREE.BufferGeometry | null = null;
    let stage2Right: THREE.BufferGeometry | null = null;
    if (hasStage2) {
      stage2Left = createQuadGeometry(p1Left, stage2LeftEnd, stage2MidEnd, p1Mid);
      stage2Right = createQuadGeometry(p1Mid, stage2MidEnd, stage2RightEnd, p1Right);

      // Front guy lines from Stage 2 corners
      guyLines.push(
        {
          from: stage2LeftEnd,
          to: [stage2LeftEnd[0] - 0.55, 0, stage2LeftEnd[2] + 0.65],
        },
        {
          from: stage2RightEnd,
          to: [stage2RightEnd[0] + 0.55, 0, stage2RightEnd[2] + 0.65],
        }
      );
    }

    return {
      stage1Left,
      stage1Right,
      stage2Left,
      stage2Right,
      poles: [...mainPoles, ...frontPoles],
      guyLines,
    };
  }, [pattern, bodyGeoms, hw, hFront, depthM, zFrontArch]);

  const fabricOpacity = ghosted ? 0.24 : xray ? 0.34 : isNight ? 0.9 : 0.98;
  const fabricEmissive = ghosted
    ? '#38bdf8'
    : glowIntensity > 0
      ? '#ff9b3d'
      : '#000000';
  const effectiveGlow = ghosted ? 0.25 : glowIntensity;

  const meshPanelColor = '#282420';
  const meshPanelOpacity = ghosted ? 0.16 : xray ? 0.2 : 0.58;

  // Body stabilizing guy lines
  const bodyGuyLines: { from: Vec3; to: Vec3 }[] = [
    { from: [-hw * 0.9, hFront * 0.45, zFrontArch], to: [-hw - 0.65, 0, zFrontArch + 0.3] },
    { from: [hw * 0.9, hFront * 0.45, zFrontArch], to: [hw + 0.65, 0, zFrontArch + 0.3] },
    { from: [-hw * 0.85, hBack * 0.5, zBackArch], to: [-hw - 0.55, 0, zBackArch - 0.35] },
    { from: [hw * 0.85, hBack * 0.5, zBackArch], to: [hw + 0.55, 0, zBackArch - 0.35] },
  ];

  return (
    <group>
      {/* Subtle ground footprint shadow mat */}
      <mesh
        position={[0, 0.008, -depthM * 0.08]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[widthM * 0.98, depthM * 0.78]} />
        <meshStandardMaterial
          color="#2e2922"
          roughness={0.96}
          transparent
          opacity={0.55}
        />
      </mesh>

      {/* Main Roof Crown & Rear Curved Tail */}
      <mesh geometry={bodyGeoms.roofGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          emissive={fabricEmissive}
          emissiveIntensity={effectiveGlow}
          roughness={0.78}
          transparent
          opacity={fabricOpacity}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Soft Snow Dusting Layer on Tent Roof when snowDepthCm > 0 */}
      {snowDepthCm > 0 && !ghosted && (
        <mesh
          geometry={bodyGeoms.roofGeom}
          position={[0, 0.014, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            color={isNight ? '#a8bdd4' : '#f2f7fc'}
            emissive={isNight && hasLitLanternInside ? '#ffae58' : '#000000'}
            emissiveIntensity={isNight && hasLitLanternInside ? 0.25 : 0}
            roughness={0.86}
            transparent
            opacity={Math.min(0.84, (snowDepthCm / 22) * 0.84)}
            depthWrite={false}
            side={THREE.FrontSide}
          />
        </mesh>
      )}

      {/* Rear Side Walls (Always solid sand-beige flysheet covering the sleeping room) */}
      <mesh geometry={bodyGeoms.rearLeftGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          emissive={fabricEmissive}
          emissiveIntensity={glowIntensity * 0.9}
          roughness={0.8}
          transparent
          opacity={fabricOpacity}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={bodyGeoms.rearRightGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          emissive={fabricEmissive}
          emissiveIntensity={glowIntensity * 0.9}
          roughness={0.8}
          transparent
          opacity={fabricOpacity}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Front-Side Large Windows (Solid in Pattern 1, Dark Mesh in Patterns 2..9) */}
      <mesh geometry={bodyGeoms.frontLeftWindowGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={sideMesh ? meshPanelColor : color}
          emissive={sideMesh ? '#000000' : fabricEmissive}
          emissiveIntensity={sideMesh ? 0 : glowIntensity * 0.9}
          roughness={0.88}
          transparent
          opacity={sideMesh ? meshPanelOpacity : fabricOpacity}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={bodyGeoms.frontRightWindowGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={sideMesh ? meshPanelColor : color}
          emissive={sideMesh ? '#000000' : fabricEmissive}
          emissiveIntensity={sideMesh ? 0 : glowIntensity * 0.9}
          roughness={0.88}
          transparent
          opacity={sideMesh ? meshPanelOpacity : fabricOpacity}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Triangular Front Vestibule Side Wings (Mesh in open/canopy modes, Solid in Pattern 1) */}
      <mesh geometry={bodyGeoms.leftWingTri} castShadow receiveShadow>
        <meshStandardMaterial
          color={pattern === 1 && !sideMesh ? color : meshPanelColor}
          emissive={pattern === 1 && !sideMesh ? fabricEmissive : '#000000'}
          emissiveIntensity={pattern === 1 && !sideMesh ? glowIntensity * 0.85 : 0}
          roughness={0.88}
          transparent
          opacity={pattern === 1 && !sideMesh ? fabricOpacity : meshPanelOpacity * 0.88}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={bodyGeoms.rightWingTri} castShadow receiveShadow>
        <meshStandardMaterial
          color={pattern === 1 && !sideMesh ? color : meshPanelColor}
          emissive={pattern === 1 && !sideMesh ? fabricEmissive : '#000000'}
          emissiveIntensity={pattern === 1 && !sideMesh ? glowIntensity * 0.85 : 0}
          roughness={0.88}
          transparent
          opacity={pattern === 1 && !sideMesh ? fabricOpacity : meshPanelOpacity * 0.88}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Signature Dark-Brown Pole Sleeves (Front Arch, Back Arch, Ridge, X-Crossed Sides) */}
      <mesh geometry={bodyGeoms.frontArchTube} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.backArchTube} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.ridgeTube} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.leftDiag1} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.leftDiag2} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.rightDiag1} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>
      <mesh geometry={bodyGeoms.rightDiag2} castShadow>
        <meshStandardMaterial color={sleeveColor} roughness={0.82} />
      </mesh>

      {/* Lower Dark-Brown Perimeter Mud Skirt (follows tapered footprint) */}
      <mesh geometry={bodyGeoms.leftSkirtGeom} castShadow>
        <meshStandardMaterial
          color={darkBrown}
          roughness={0.92}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={bodyGeoms.rightSkirtGeom} castShadow>
        <meshStandardMaterial
          color={darkBrown}
          roughness={0.92}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Arched Hanging Inner Sleeping Tent (fits cleanly inside curved flysheet) */}
      <group>
        <mesh geometry={bodyGeoms.innerShellGeom} receiveShadow>
          <meshStandardMaterial
            color="#d8ccb0"
            emissive={glowIntensity > 0 ? '#ffab52' : '#000000'}
            emissiveIntensity={glowIntensity * 0.55}
            roughness={0.92}
            transparent
            opacity={xray ? 0.25 : 0.96}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={bodyGeoms.innerFrontWallGeom} receiveShadow>
          <meshStandardMaterial
            color="#d2c4a6"
            emissive={glowIntensity > 0 ? '#ffab52' : '#000000'}
            emissiveIntensity={glowIntensity * 0.55}
            roughness={0.92}
            transparent
            opacity={xray ? 0.25 : 0.96}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={bodyGeoms.innerBackWallGeom}>
          <meshStandardMaterial
            color="#cbbca0"
            roughness={0.94}
            transparent
            opacity={xray ? 0.25 : 0.96}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Inner D-door mesh window */}
        <mesh geometry={bodyGeoms.innerDoorGeom}>
          <meshStandardMaterial
            color="#4a4339"
            roughness={0.9}
            transparent
            opacity={xray ? 0.25 : 0.72}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Inner tent dark floor sheet */}
        <mesh geometry={bodyGeoms.innerFloorGeom} receiveShadow>
          <meshStandardMaterial
            color="#35312c"
            roughness={0.95}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Pattern 1 & 2: Sloped Closed Front Door Panel */}
      {(pattern === 1 || pattern === 2) && (
        <group>
          <mesh geometry={bodyGeoms.closedFrontLeft} castShadow receiveShadow>
            <meshStandardMaterial
              color={color}
              emissive={fabricEmissive}
              emissiveIntensity={glowIntensity * 0.9}
              roughness={0.8}
              transparent
              opacity={fabricOpacity}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bodyGeoms.closedFrontRight} castShadow receiveShadow>
            <meshStandardMaterial
              color={color}
              emissive={fabricEmissive}
              emissiveIntensity={glowIntensity * 0.9}
              roughness={0.8}
              transparent
              opacity={fabricOpacity}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Pattern 3: Rolled-up Front Flap Bundle tucked above the front arch */}
      {pattern === 3 && (
        <mesh
          position={[0, hFront * 0.86, zFrontArch + 0.08]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.075, 0.075, widthM * 0.62, 14]} />
          <meshStandardMaterial color={color} roughness={0.85} />
        </mesh>
      )}

      {/* Patterns 4..9: 1-Stage & 2-Stage Raised Canopy Flaps + Poles + Guy Lines */}
      {canopyData && (
        <group>
          <mesh geometry={canopyData.stage1Left} castShadow receiveShadow>
            <meshStandardMaterial
              color={color}
              emissive={fabricEmissive}
              emissiveIntensity={glowIntensity * 0.5}
              roughness={0.78}
              transparent
              opacity={fabricOpacity}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={canopyData.stage1Right} castShadow receiveShadow>
            <meshStandardMaterial
              color={color}
              emissive={fabricEmissive}
              emissiveIntensity={glowIntensity * 0.5}
              roughness={0.78}
              transparent
              opacity={fabricOpacity}
              side={THREE.DoubleSide}
            />
          </mesh>

          {canopyData.stage2Left && (
            <mesh geometry={canopyData.stage2Left} castShadow receiveShadow>
              <meshStandardMaterial
                color={color}
                emissive={fabricEmissive}
                emissiveIntensity={glowIntensity * 0.32}
                roughness={0.78}
                transparent
                opacity={fabricOpacity}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
          {canopyData.stage2Right && (
            <mesh geometry={canopyData.stage2Right} castShadow receiveShadow>
              <meshStandardMaterial
                color={color}
                emissive={fabricEmissive}
                emissiveIntensity={glowIntensity * 0.32}
                roughness={0.78}
                transparent
                opacity={fabricOpacity}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}

          {/* Canopy upright aluminum poles */}
          {canopyData.poles.map((pole, idx) => (
            <SegmentRod
              key={`pole-${idx}`}
              from={pole.bottom}
              to={pole.top}
              radius={0.015}
              color={poleSilver}
              metalness={0.7}
              roughness={0.32}
            />
          ))}

          {/* Canopy guy lines */}
          {canopyData.guyLines.map((gl, idx) => (
            <SegmentRod
              key={`cgl-${idx}`}
              from={gl.from}
              to={gl.to}
              radius={0.004}
              color={guyLineColor}
              opacity={0.78}
              metalness={0}
              roughness={0.9}
            />
          ))}
        </group>
      )}

      {/* Tent body guy lines */}
      {bodyGuyLines.map((gl, idx) => (
        <SegmentRod
          key={`bgl-${idx}`}
          from={gl.from}
          to={gl.to}
          radius={0.0035}
          color={guyLineColor}
          opacity={0.7}
          metalness={0}
          roughness={0.9}
        />
      ))}

      {/* Night mode interior translucent light spill (幕内透過光) */}
      {isNight && (
        <>
          <pointLight
            position={[0, hFront * 0.6, zFrontArch + 0.25]}
            color="#ffab52"
            intensity={hasLitLanternInside ? 4.4 : 1.5}
            distance={10}
            decay={2}
          />
          <pointLight
            position={[0, hBack * 0.55, zMid - 0.4]}
            color="#ff9436"
            intensity={hasLitLanternInside ? 2.6 : 0.95}
            distance={6.5}
            decay={2}
          />
        </>
      )}
    </group>
  );
}
