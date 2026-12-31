import { useMemo } from 'react';
import * as THREE from 'three';
import type { TimeOfDay } from '../../types';
import type { VehicleExtendedSpec } from '../../utils/vehicleSpecs';

interface VehicleModel3DProps {
  spec: VehicleExtendedSpec;
  color?: string;
  timeOfDay: TimeOfDay;
  hatchOpen?: boolean;
  snowDepthCm?: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth piecewise-cubic interpolation for organic car spine curves
 */
function sampleCurve(pts: [number, number][], z: number): number {
  if (z <= pts[0][0]) return pts[0][1];
  const last = pts.length - 1;
  if (z >= pts[last][0]) return pts[last][1];
  for (let i = 0; i < last; i++) {
    const [z0, y0] = pts[i];
    const [z1, y1] = pts[i + 1];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / Math.max(1e-5, z1 - z0);
      // Smooth Hermite blend (gentle curve transitions)
      const s = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * s;
    }
  }
  return pts[last][1];
}

// ============================================================================
// Analytic Smooth 3D Lofted Surface for NHP10 Late-Model Toyota Aqua
// Front = -Z (-2.025m), Rear = +Z (+2.025m), Width = 1.695m, Height = 1.455m
// ============================================================================
const AQUA_HALF_L = 2.025;

const BOTTOM_CURVE: [number, number][] = [
  [-2.025, 0.31],
  [-1.96, 0.21],
  [-1.76, 0.175],
  [1.68, 0.18],
  [1.92, 0.22],
  [2.025, 0.36],
];

const SHOULDER_CURVE: [number, number][] = [
  [-2.025, 0.44],
  [-1.96, 0.54],
  [-1.75, 0.65],
  [-1.32, 0.76],
  [-0.9, 0.835],
  [0.2, 0.885],
  [1.35, 0.945],
  [1.76, 0.94],
  [1.95, 0.84],
  [2.025, 0.58],
];

const TOP_CURVE: [number, number][] = [
  [-2.025, 0.46],
  [-1.96, 0.56],
  [-1.72, 0.69],
  [-1.28, 0.81],
  [-0.92, 0.865],
  [-0.12, 1.405],
  [0.34, 1.458],
  [0.92, 1.425],
  [1.36, 1.355],
  [1.88, 0.95],
  [1.98, 0.8],
  [2.025, 0.6],
];

/** Plan-view body half-width at shoulder: rounded horseshoe front & curvy rear */
function evalAquaBodyHalfW(z: number): number {
  const maxW = 0.835;
  let w = maxW;
  if (z < -1.25) {
    const u = Math.min(1, (-1.25 - z) / (AQUA_HALF_L - 1.25));
    // Smooth super-ellipse rounding into front nose
    w = maxW * Math.pow(Math.max(0.002, 1 - Math.pow(u, 2.35)), 0.44);
  } else if (z > 1.35) {
    const u = Math.min(1, (z - 1.35) / (AQUA_HALF_L - 1.35));
    w = maxW * Math.pow(Math.max(0.002, 1 - Math.pow(u, 2.5)), 0.42);
  }
  // Subtle muscular wheel-arch fender flares
  const frontArch = Math.exp(-Math.pow((z + 1.28) / 0.34, 2)) * 0.015;
  const rearArch = Math.exp(-Math.pow((z - 1.27) / 0.34, 2)) * 0.018;
  return w + frontArch + rearArch;
}

/**
 * Evaluate a point on the upper half of the Aqua's smooth 3D cross-section.
 * @param z  Longitudinal position in [-2.025, +2.025] (-Z front, +Z rear)
 * @param s  Normalized lateral-vertical profile parameter in [-1, +1]:
 *           s = 0       -> center roof/hood spine
 *           |s| = 0.42  -> roof edge / hood outer crest
 *           |s| = 0.72  -> window beltline / shoulder crease
 *           |s| = 0.90  -> lower door bulge
 *           |s| = 1.00  -> bottom rocker edge
 */
function evalAquaUpper(z: number, s: number): THREE.Vector3 {
  const side = s >= 0 ? 1 : -1;
  const a = Math.abs(s);

  const yBot = sampleCurve(BOTTOM_CURVE, z);
  const ySh = sampleCurve(SHOULDER_CURVE, z);
  const yTop = sampleCurve(TOP_CURVE, z);
  const wBody = evalAquaBodyHalfW(z);

  // Smooth greenhouse factor (1 over cabin/windshield/rear glass, 0 on hood/bumpers)
  const cabinF =
    smoothstep(-0.98, -0.58, z) * (1 - smoothstep(1.62, 1.92, z));

  // Roof/hood crown width (tapers inward cleanly for real car tumblehome!)
  const wRoof = wBody * (0.76 - 0.14 * cabinF);

  let xAbs: number;
  let y: number;

  if (a <= 0.42) {
    // Smooth domed roof / crowned hood
    const t = a / 0.42;
    xAbs = wRoof * t;
    const crownDrop = (0.042 + 0.018 * cabinF) * t * t;
    y = yTop - crownDrop;
  } else if (a <= 0.72) {
    // Smoothly curved tumblehome greenhouse / rounded fender top
    const t = (a - 0.42) / 0.3;
    const ease = t * t * (3 - 2 * t);
    // Gentle outward bow on side window / fender curve
    const bow = Math.sin(t * Math.PI) * 0.032;
    xAbs = wRoof + (wBody - wRoof) * ease + bow;
    const yRoofEdge = yTop - (0.042 + 0.018 * cabinF);
    y = yRoofEdge + (ySh - yRoofEdge) * Math.pow(t, 1.15);
  } else {
    // Rounded lower door flank curving smoothly down into rocker sill
    // Lift lower edge smoothly around front/rear wheel wells so tires never clip!
    const t = (a - 0.72) / 0.28;
    const doorBulge = Math.sin(t * Math.PI) * 0.026;
    const tuckIn = Math.pow(t, 2.2) * 0.085;
    xAbs = Math.max(0.01, wBody + doorBulge - tuckIn);
    const frontWell = Math.exp(-Math.pow((z + 1.28) / 0.27, 2)) * 0.38;
    const rearWell = Math.exp(-Math.pow((z - 1.27) / 0.27, 2)) * 0.38;
    const archLift = Math.max(frontWell, rearWell) * Math.pow(t, 1.35);
    y = Math.min(ySh - 0.04, ySh + (yBot - ySh) * t + archLift);
  }

  return new THREE.Vector3(side * xAbs, y, z);
}

/** Outward surface normal on the upper Aqua skin via finite differences */
function evalAquaNormal(z: number, s: number): THREE.Vector3 {
  const dz = 0.025;
  const ds = 0.015;
  const z0 = Math.max(-AQUA_HALF_L + 0.01, z - dz);
  const z1 = Math.min(AQUA_HALF_L - 0.01, z + dz);
  const s0 = Math.max(-0.99, s - ds);
  const s1 = Math.min(0.99, s + ds);

  const tz = evalAquaUpper(z1, s).sub(evalAquaUpper(z0, s));
  const ts = evalAquaUpper(z, s1).sub(evalAquaUpper(z, s0));
  // As s increases from -1 (left) -> 0 (top) -> +1 (right), ts × tz points DOWN;
  // so tz × ts points OUTWARD/UP!
  const n = new THREE.Vector3().crossVectors(tz, ts).normalize();
  return n;
}

/** Build the complete closed, smooth-normal lofted Aqua body BufferGeometry */
function buildAquaBodyGeometry(): THREE.BufferGeometry {
  // Dense longitudinal stations around nose, windshield, and tail for silky curvature
  const zStations = [
    -2.022, -2.005, -1.975, -1.93, -1.86, -1.76, -1.62, -1.45, -1.28, -1.1,
    -0.92, -0.76, -0.56, -0.34, -0.14, 0.08, 0.34, 0.65, 0.96, 1.24, 1.44,
    1.62, 1.76, 1.87, 1.94, 1.99, 2.022,
  ];

  // Closed cross-section loop: right-bottom -> right-side -> top -> left-side -> left-bottom -> underbody
  const sSamples = [
    1.0, 0.93, 0.84, 0.72, 0.62, 0.52, 0.42, 0.28, 0.14, 0.0, -0.14, -0.28,
    -0.42, -0.52, -0.62, -0.72, -0.84, -0.93, -1.0,
  ];
  // Add 3 bottom flat-underbody vertices connecting left-bottom back to right-bottom
  const ringCount = sSamples.length + 3;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < zStations.length; i++) {
    const z = zStations[i];
    for (let j = 0; j < sSamples.length; j++) {
      const p = evalAquaUpper(z, sSamples[j]);
      positions.push(p.x, p.y, p.z);
    }
    // Underbody return points (left-inner, center, right-inner)
    const pL = evalAquaUpper(z, -1.0);
    const pR = evalAquaUpper(z, 1.0);
    const yUnder = Math.min(pL.y, pR.y);
    positions.push(pL.x * 0.55, yUnder, z);
    positions.push(0, yUnder, z);
    positions.push(pR.x * 0.55, yUnder, z);
  }

  for (let i = 0; i < zStations.length - 1; i++) {
    for (let j = 0; j < ringCount; j++) {
      const jNext = (j + 1) % ringCount;
      const a = i * ringCount + j;
      const b = (i + 1) * ringCount + j;
      const c = i * ringCount + jNext;
      const d = (i + 1) * ringCount + jNext;
      // Verified outward winding: Tj (a->c) × Tz (a->b) points outward!
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Seal front nose cap (i = 0) and rear tail cap (i = last)
  const frontCenterIdx = positions.length / 3;
  const pF = evalAquaUpper(zStations[0], 0);
  positions.push(0, (pF.y + sampleCurve(BOTTOM_CURVE, zStations[0])) * 0.5, -AQUA_HALF_L);
  for (let j = 0; j < ringCount; j++) {
    const jNext = (j + 1) % ringCount;
    indices.push(frontCenterIdx, jNext, j);
  }

  const lastRow = (zStations.length - 1) * ringCount;
  const rearCenterIdx = positions.length / 3;
  const pB = evalAquaUpper(zStations[zStations.length - 1], 0);
  positions.push(0, (pB.y + sampleCurve(BOTTOM_CURVE, zStations[zStations.length - 1])) * 0.5, AQUA_HALF_L);
  for (let j = 0; j < ringCount; j++) {
    const jNext = (j + 1) % ringCount;
    indices.push(rearCenterIdx, lastRow + j, lastRow + jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a smooth curved surface patch conforming EXACTLY to the Aqua body skin!
 * Zero floating, zero jagged clipping, follows real automotive curvature.
 */
function buildConformingPatch(
  uSegs: number,
  vSegs: number,
  mapper: (u: number, v: number) => { z: number; s: number; offset?: number }
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const cols = vSegs + 1;

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const { z, s, offset = 0.009 } = mapper(u, v);
      const p = evalAquaUpper(z, s);
      const n = evalAquaNormal(z, s);
      p.addScaledVector(n, offset);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * cols + iv;
      const b = (iu + 1) * cols + iv;
      const c = iu * cols + (iv + 1);
      const d = (iu + 1) * cols + (iv + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Twisted 5-spoke turbine two-tone wheel (NHP10 late-model Aqua style)
 */
function AquaTurbineWheel({
  position,
  radius,
  width,
}: {
  position: [number, number, number];
  radius: number;
  width: number;
}) {
  const isRight = position[0] > 0;
  const faceX = isRight ? width / 2 + 0.004 : -(width / 2 + 0.004);
  const spokeAngles = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);

  return (
    <group position={position}>
      {/* Rubber Tire */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, width, 26]} />
        <meshStandardMaterial color="#171b21" roughness={0.86} />
      </mesh>
      {/* Gloss Black Wheel Backing */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.68, radius * 0.68, width + 0.006, 22]} />
        <meshStandardMaterial color="#1e242d" metalness={0.2} roughness={0.35} />
      </mesh>
      {/* Bright Silver Outer Rim Ring */}
      <mesh
        position={[faceX, 0, 0]}
        rotation={[0, isRight ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <ringGeometry args={[radius * 0.56, radius * 0.66, 26]} />
        <meshStandardMaterial color="#e4edf7" metalness={0.32} roughness={0.2} />
      </mesh>
      {/* 5 Swept Silver Turbine Blades */}
      {spokeAngles.map((ang, i) => (
        <group
          key={i}
          position={[faceX + (isRight ? 0.004 : -0.004), 0, 0]}
          rotation={[ang, 0, 0]}
        >
          <mesh
            position={[0, radius * 0.34, 0.022]}
            rotation={[0.42, 0, 0]}
          >
            <boxGeometry args={[0.012, radius * 0.44, 0.052]} />
            <meshStandardMaterial
              color="#eaf2fb"
              metalness={0.32}
              roughness={0.18}
            />
          </mesh>
        </group>
      ))}
      {/* Center Cap */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.17, radius * 0.17, width + 0.018, 14]} />
        <meshStandardMaterial color="#333c4a" metalness={0.3} roughness={0.28} />
      </mesh>
    </group>
  );
}

/**
 * Curvy, Sculpted NHP10 Late-Model Toyota Aqua
 * Built from a smooth 3D lofted hull + surface-conforming curved headlights,
 * grille, chrome lower lip, panoramic windows, and flush vertical C-pillar taillights.
 */
function AquaNHP10Model({
  spec,
  color,
  timeOfDay,
  hatchOpen = false,
  snowDepthCm = 0,
}: VehicleModel3DProps) {
  const bodyColor = color || spec.defaultColor;
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const lightsOn = isNight || isEvening;
  const snowFactor = Math.min(1, Math.max(0, snowDepthCm / 22));

  const wheelR = 0.292;
  const wheelW = 0.195;
  const wheelBaseZ = 1.28;
  const wheelTrackX = 0.768;

  const geometries = useMemo(() => {
    const body = buildAquaBodyGeometry();

    // 1. Wide, Natural Panoramic Front Windshield (stops cleanly below roof header!)
    const windshield = buildConformingPatch(14, 16, (u, v) => {
      // z: -0.86 (cowl) -> -0.22 (stops cleanly below curved roof crest!)
      const z = -0.86 + u * 0.64;
      // Wide span reaching near the slim A-pillars (wider at bottom, slightly tapered at roof)
      const halfSpan = 0.51 - u * 0.095;
      const s = (v * 2 - 1) * halfSpan;
      return { z, s, offset: 0.015 };
    });

    // 2. Curved Rear Fastback Glass (cleanly framed inside rear hatch)
    const rearGlass = buildConformingPatch(12, 12, (u, v) => {
      const z = 1.42 + u * 0.4; // 1.42 -> 1.82
      const halfSpan = 0.4 - u * 0.03;
      const s = (v * 2 - 1) * halfSpan;
      return { z, s, offset: 0.016 };
    });

    // 3. Curved Side Windows (Left & Right) + Black B-Pillar Strips + Curved Rain Visors
    const makeSideWindow = (side: 1 | -1) =>
      buildConformingPatch(20, 8, (u, v) => {
        const z = -0.62 + u * 2.02; // -0.62 -> +1.40
        const arch = Math.sin(Math.pow(u, 0.85) * Math.PI);
        const sTop = 0.465 + (1 - arch) * 0.135;
        const sBot = 0.695 - u * 0.02;
        const s = side * (sTop + v * (sBot - sTop));
        return { z, s, offset: 0.014 };
      });

    const sideWinL = makeSideWindow(-1);
    const sideWinR = makeSideWindow(1);

    const makeBPillar = (side: 1 | -1) =>
      buildConformingPatch(3, 8, (u, v) => {
        const z = 0.16 + u * 0.085;
        const s = side * (0.46 + v * 0.235);
        return { z, s, offset: 0.018 };
      });
    const bPillarL = makeBPillar(-1);
    const bPillarR = makeBPillar(1);

    // Surface-conforming curved rain visor
    const makeRainVisor = (side: 1 | -1) =>
      buildConformingPatch(14, 3, (u, v) => {
        const z = -0.32 + u * 1.42;
        const arch = Math.sin(Math.pow((z + 0.62) / 2.02, 0.85) * Math.PI);
        const sTop = 0.46 + (1 - arch) * 0.13;
        const s = side * (sTop + v * 0.038);
        return { z, s, offset: 0.022 + v * 0.006 };
      });
    const visorL = makeRainVisor(-1);
    const visorR = makeRainVisor(1);

    // 4. NHP10 Late-Model Wraparound Crystal Headlights
    // Positioned at the REAL vertical height (y ≈ 0.49m..0.67m -> s ∈ [0.54, 0.82]),
    // wrapping generously across BOTH the front nose corner AND the vertical side fender!
    const makeHeadlightBezel = (side: 1 | -1) =>
      buildConformingPatch(20, 14, (u, v) => {
        // u=0: front inner corner (-1.93), u=1: swept side-fender tail above front wheel (-1.36)
        const z = -1.93 + u * 0.57;
        const wrap = Math.sin(Math.pow(u, 0.65) * Math.PI);
        // Top edge sweeps smoothly up along hood-fender line; bottom edge drops down onto side face (s~0.83)
        const sTop = 0.52 + u * 0.14 - wrap * 0.04;
        const sBot = 0.72 + u * 0.04 + wrap * 0.125;
        const s = side * (sTop + v * (sBot - sTop));
        return { z, s, offset: 0.018 };
      });

    // Bright gleaming crystal-silver wraparound reflector (fills front + side face cleanly!)
    const makeHeadlightCrystal = (side: 1 | -1) =>
      buildConformingPatch(20, 14, (u, v) => {
        const z = -1.915 + u * 0.53;
        const wrap = Math.sin(Math.pow(u, 0.65) * Math.PI);
        const sTop = 0.535 + u * 0.14 - wrap * 0.032;
        const sBot = 0.71 + u * 0.04 + wrap * 0.112;
        const s = side * (sTop + v * (sBot - sTop));
        return { z, s, offset: 0.022 };
      });

    // Flush bright-white Bi-Beam LED inner projector disc nestled cleanly on front-corner face
    const makeHeadlightProjectorPatch = (side: 1 | -1) =>
      buildConformingPatch(12, 8, (u, v) => {
        const ang = u * Math.PI * 2;
        const r = v;
        const z = -1.78 + Math.cos(ang) * r * 0.085;
        const s = side * (0.71 + Math.sin(ang) * r * 0.068);
        return { z, s, offset: 0.026 };
      });

    // Subtle warm amber side-turn-signal lens cleanly embedded on the outer side-fender wing
    const makeHeadlightSideMarker = (side: 1 | -1) =>
      buildConformingPatch(10, 6, (u, v) => {
        const z = -1.6 + u * 0.17;
        const taper = Math.sin(u * Math.PI);
        const sCenter = 0.75 - u * 0.02;
        const halfS = 0.008 + taper * 0.028;
        const s = side * (sCenter + (v * 2 - 1) * halfS);
        return { z, s, offset: 0.025 };
      });

    // Crisp bright white LED daylight signature tracing the lower wraparound contour
    const makeHeadlightDRL = (side: 1 | -1) =>
      buildConformingPatch(20, 3, (u, v) => {
        const z = -1.925 + u * 0.54;
        const wrap = Math.sin(Math.pow(u, 0.65) * Math.PI);
        const sLower = 0.715 + u * 0.04 + wrap * 0.118;
        const s = side * (sLower + (v - 0.5) * 0.016);
        return { z, s, offset: 0.027 };
      });

    const headBezelL = makeHeadlightBezel(-1);
    const headBezelR = makeHeadlightBezel(1);
    const headCrystalL = makeHeadlightCrystal(-1);
    const headCrystalR = makeHeadlightCrystal(1);
    const headProjL = makeHeadlightProjectorPatch(-1);
    const headProjR = makeHeadlightProjectorPatch(1);
    const headSideL = makeHeadlightSideMarker(-1);
    const headSideR = makeHeadlightSideMarker(1);
    const headDRLL = makeHeadlightDRL(-1);
    const headDRLR = makeHeadlightDRL(1);

    // 5. Exact Nose-Conforming Trapezoidal Matte-Black Front Grille & Curved Chrome Lower Lip
    const buildFrontNosePatch = (
      yBot: number,
      yTop: number,
      halfWBot: number,
      halfWTop: number,
      zOutOffset: number
    ) => {
      const uSegs = 6;
      const vSegs = 16;
      const positions: number[] = [];
      const indices: number[] = [];
      const cols = vSegs + 1;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const y = yBot + u * (yTop - yBot);
        const hw = halfWBot + u * (halfWTop - halfWBot);
        for (let iv = 0; iv <= vSegs; iv++) {
          const v = iv / vSegs;
          const x = (v * 2 - 1) * hw;
          const ratio = Math.min(0.95, Math.abs(x) / 0.835);
          const uz = Math.pow(Math.max(0, 1 - Math.pow(ratio, 2.27)), 1 / 2.35);
          const noseBow = Math.sin(u * Math.PI) * 0.01;
          const z = -1.25 - uz * (AQUA_HALF_L - 1.25) - zOutOffset - noseBow;
          positions.push(x, y, z);
        }
      }
      for (let iu = 0; iu < uSegs; iu++) {
        for (let iv = 0; iv < vSegs; iv++) {
          const a = iu * cols + iv;
          const b = (iu + 1) * cols + iv;
          const c = iu * cols + (iv + 1);
          const d = (iu + 1) * cols + (iv + 1);
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    };

    const frontGrille = buildFrontNosePatch(0.23, 0.45, 0.46, 0.34, 0.014);
    const chromeLip = buildFrontNosePatch(0.195, 0.236, 0.44, 0.46, 0.019);

    // 6. Sleek Corner Fog-Lamp Garnishes tucked cleanly BELOW the headlight (s ∈ [0.88, 0.96])
    const makeFogGarnish = (side: 1 | -1) =>
      buildConformingPatch(10, 6, (u, v) => {
        const z = -1.89 + u * 0.17;
        const flare = Math.sin(Math.pow(u, 0.72) * Math.PI);
        const sCenter = 0.92 - u * 0.025;
        const halfS = 0.008 + flare * 0.032;
        const s = side * (sCenter + (v * 2 - 1) * halfS);
        return { z, s, offset: 0.016 };
      });
    const fogL = makeFogGarnish(-1);
    const fogR = makeFogGarnish(1);

    // 7. FLUSH Curved Vertical NHP10 C-Pillar Taillights
    const makeTaillightRed = (side: 1 | -1) =>
      buildConformingPatch(10, 6, (u, v) => {
        const z = 1.56 + u * 0.36;
        const taper = Math.sin(Math.pow(u, 0.75) * Math.PI);
        const sCenter = 0.44 + u * 0.22;
        const halfS = 0.022 + taper * 0.058;
        const s = side * (sCenter + (v * 2 - 1) * halfS);
        return { z, s, offset: 0.016 };
      });

    const makeTaillightClear = (side: 1 | -1) =>
      buildConformingPatch(6, 4, (u, v) => {
        const z = 1.7 + u * 0.14;
        const sCenter = 0.54 + u * 0.08;
        const s = side * (sCenter + (v * 2 - 1) * 0.034);
        return { z, s, offset: 0.019 };
      });

    const tailRedL = makeTaillightRed(-1);
    const tailRedR = makeTaillightRed(1);
    const tailClearL = makeTaillightClear(-1);
    const tailClearR = makeTaillightClear(1);

    // 8. Curved Roof Snow Cap
    const roofSnow = buildConformingPatch(10, 10, (u, v) => {
      const z = -0.06 + u * 1.36;
      const s = (v * 2 - 1) * 0.38;
      return { z, s, offset: 0.018 };
    });

    const emblemPos = evalAquaUpper(-1.975, 0).addScaledVector(
      evalAquaNormal(-1.975, 0),
      0.015
    );

    return {
      body,
      windshield,
      rearGlass,
      sideWinL,
      sideWinR,
      bPillarL,
      bPillarR,
      visorL,
      visorR,
      headBezelL,
      headBezelR,
      headCrystalL,
      headCrystalR,
      headProjL,
      headProjR,
      headSideL,
      headSideR,
      headDRLL,
      headDRLR,
      frontGrille,
      chromeLip,
      fogL,
      fogR,
      tailRedL,
      tailRedR,
      tailClearL,
      tailClearR,
      roofSnow,
      emblemPos,
    };
  }, []);

  return (
    <group>
      {/* ============================================================
          1. Smooth 3D Lofted Curvy NHP10 Aqua Body (Rich Calm Blue Clearcoat)
         ============================================================ */}
      <mesh geometry={geometries.body} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={0.18}
          roughness={0.22}
          clearcoat={0.92}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* ============================================================
          2. Curved Flush Glass Greenhouse (Windshield, Side, Rear)
         ============================================================ */}
      <mesh geometry={geometries.windshield}>
        <meshPhysicalMaterial
          color="#243a52"
          metalness={0.18}
          roughness={0.08}
          clearcoat={1.0}
          clearcoatRoughness={0.06}
          side={THREE.DoubleSide}
        />
      </mesh>

      {[geometries.sideWinL, geometries.sideWinR].map((geo, idx) => (
        <mesh key={`sw-${idx}`} geometry={geo}>
          <meshPhysicalMaterial
            color="#1c2f44"
            metalness={0.16}
            roughness={0.09}
            clearcoat={0.95}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {[geometries.bPillarL, geometries.bPillarR].map((geo, idx) => (
        <mesh key={`bp-${idx}`} geometry={geo}>
          <meshStandardMaterial color="#12161d" roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Curved Surface-Conforming Smoked Rain Visors (ZERO sticking-out bars!) */}
      {[geometries.visorL, geometries.visorR].map((geo, idx) => (
        <mesh key={`vis-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#0d131c"
            roughness={0.2}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {!hatchOpen && (
        <mesh geometry={geometries.rearGlass}>
          <meshPhysicalMaterial
            color="#152538"
            metalness={0.15}
            roughness={0.08}
            clearcoat={1.0}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Openable Rear Hatch when Hatch Toggle is ON */}
      {hatchOpen && (
        <>
          <group position={[0, 1.355, 1.36]} rotation={[-1.32, 0, 0]}>
            <mesh position={[0, -0.22, 0.28]} rotation={[-0.9, 0, 0]} castShadow>
              <boxGeometry args={[1.12, 0.62, 0.04]} />
              <meshPhysicalMaterial
                color="#152538"
                metalness={0.15}
                roughness={0.08}
                clearcoat={1.0}
              />
            </mesh>
            <mesh position={[0, -0.52, 0.56]} rotation={[-0.2, 0, 0]} castShadow>
              <boxGeometry args={[1.22, 0.3, 0.045]} />
              <meshPhysicalMaterial
                color={bodyColor}
                metalness={0.18}
                roughness={0.22}
                clearcoat={0.92}
              />
            </mesh>
          </group>
          <mesh position={[0, 0.68, 1.58]}>
            <boxGeometry args={[1.18, 0.54, 0.42]} />
            <meshStandardMaterial color="#141920" roughness={0.95} />
          </mesh>
        </>
      )}

      {/* ============================================================
          3. Wraparound Crystal-Silver NHP10 Headlights (Front -> Side Fender!)
         ============================================================ */}
      {/* Thin subtle dark perimeter bezel */}
      {[geometries.headBezelL, geometries.headBezelR].map((geo, idx) => (
        <mesh key={`hb-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#222d3d"
            roughness={0.28}
            metalness={0.22}
            polygonOffset
            polygonOffsetFactor={-1}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* Full bright crystal-silver reflector wrapping onto side fender */}
      {[geometries.headCrystalL, geometries.headCrystalR].map((geo, idx) => (
        <mesh key={`hc-${idx}`} geometry={geo}>
          <meshPhysicalMaterial
            color="#e3effc"
            emissive={lightsOn ? '#cfe4ff' : '#a4c0e2'}
            emissiveIntensity={isNight ? 0.65 : isEvening ? 0.35 : 0.18}
            metalness={0.25}
            roughness={0.1}
            clearcoat={1.0}
            polygonOffset
            polygonOffsetFactor={-2}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* Flush bright white Bi-Beam LED projector lens */}
      {[geometries.headProjL, geometries.headProjR].map((geo, idx) => (
        <mesh key={`hp-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#ffffff"
            emissive={lightsOn ? '#fff7dc' : '#edf6ff'}
            emissiveIntensity={isNight ? 2.6 : isEvening ? 1.35 : 0.65}
            roughness={0.08}
            polygonOffset
            polygonOffsetFactor={-3}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* Subtle warm amber side-turn-signal accent on the side fender wing */}
      {[geometries.headSideL, geometries.headSideR].map((geo, idx) => (
        <mesh key={`hs-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#f6c46b"
            emissive={lightsOn ? '#f59e0b' : '#b47820'}
            emissiveIntensity={isNight ? 0.85 : 0.18}
            roughness={0.18}
            polygonOffset
            polygonOffsetFactor={-3}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* Crisp white LED lower boomerang DRL line */}
      {[geometries.headDRLL, geometries.headDRLR].map((geo, idx) => (
        <mesh key={`drl-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#ffffff"
            emissive="#f0f8ff"
            emissiveIntensity={isNight ? 2.4 : isEvening ? 1.3 : 0.72}
            polygonOffset
            polygonOffsetFactor={-4}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* ============================================================
          4. Front Trapezoidal Black Grille, Curved Chrome Lip & Fog Garnishes
         ============================================================ */}
      {/* Curved Matte-Black Trapezoidal Front Grille (100% nose-conforming!) */}
      <mesh geometry={geometries.frontGrille}>
        <meshStandardMaterial
          color="#14181f"
          roughness={0.78}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Gleaming Curved Chrome Lower Front Lip Spoiler (100% nose-conforming!) */}
      <mesh geometry={geometries.chromeLip}>
        <meshStandardMaterial
          color="#ebf3fc"
          metalness={0.38}
          roughness={0.14}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Curved Corner Black Fog-Lamp Garnishes */}
      {[geometries.fogL, geometries.fogR].map((geo, idx) => (
        <mesh key={`fog-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#171c24"
            roughness={0.7}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Hybrid-Blue Toyota Emblem flush on rounded front nose */}
      <group
        position={[
          geometries.emblemPos.x,
          geometries.emblemPos.y + 0.01,
          geometries.emblemPos.z - 0.012,
        ]}
        rotation={[-1.08, 0, 0]}
      >
        <mesh>
          <cylinderGeometry args={[0.068, 0.068, 0.015, 22]} />
          <meshStandardMaterial
            color="#2682eb"
            emissive="#1960bd"
            emissiveIntensity={0.3}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.052, 0.068, 24]} />
          <meshStandardMaterial color="#eff6fe" metalness={0.35} roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.011, 0]}>
          <boxGeometry args={[0.072, 0.007, 0.016]} />
          <meshStandardMaterial color="#eff6fe" metalness={0.35} roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.011, 0.014]}>
          <boxGeometry args={[0.017, 0.007, 0.058]} />
          <meshStandardMaterial color="#eff6fe" metalness={0.35} roughness={0.15} />
        </mesh>
      </group>

      {/* Front License Plate (positioned cleanly proud of curved grille) */}
      <mesh position={[0, 0.34, -2.058]}>
        <boxGeometry args={[0.33, 0.165, 0.014]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          5. Flush Curved Vertical NHP10 Taillights & Sporty Rear Spoiler
         ============================================================ */}
      {[geometries.tailRedL, geometries.tailRedR].map((geo, idx) => (
        <mesh key={`tr-${idx}`} geometry={geo}>
          <meshPhysicalMaterial
            color="#c81e1e"
            emissive={lightsOn ? '#ef4444' : '#7f1d1d'}
            emissiveIntensity={isNight ? 1.6 : isEvening ? 0.7 : 0.18}
            roughness={0.16}
            clearcoat={0.9}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {[geometries.tailClearL, geometries.tailClearR].map((geo, idx) => (
        <mesh key={`tc-${idx}`} geometry={geo}>
          <meshStandardMaterial
            color="#e8f1fa"
            roughness={0.16}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Sculpted Rear Roof Spoiler (blends seamlessly with fastback roof) */}
      <mesh position={[0, 1.36, 1.39]} rotation={[0.14, 0, 0]} castShadow>
        <boxGeometry args={[0.92, 0.035, 0.16]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={0.18}
          roughness={0.22}
          clearcoat={0.92}
        />
      </mesh>

      {/* Rear License Plate (cleanly proud of curved rear bumper) */}
      <mesh position={[0, 0.54, 2.028]}>
        <boxGeometry args={[0.33, 0.165, 0.014]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          6. Side Trim: Chrome Door Handles, Mirrors, Badges
         ============================================================ */}
      {[-1, 1].map((side) => {
        const pHandleF = evalAquaUpper(0.14, side * 0.76);
        const pHandleR = evalAquaUpper(0.84, side * 0.75);
        const pBadge = evalAquaUpper(-0.82, side * 0.78);
        const pMirror = evalAquaUpper(-0.66, side * 0.7);

        return (
          <group key={`trim-${side}`}>
            {/* Chrome Door Handles */}
            <mesh position={[pHandleF.x + side * 0.008, pHandleF.y, pHandleF.z]}>
              <boxGeometry args={[0.022, 0.026, 0.145]} />
              <meshStandardMaterial
                color="#eaf2fb"
                metalness={0.38}
                roughness={0.16}
              />
            </mesh>
            <mesh position={[pHandleR.x + side * 0.008, pHandleR.y, pHandleR.z]}>
              <boxGeometry args={[0.022, 0.026, 0.14]} />
              <meshStandardMaterial
                color="#eaf2fb"
                metalness={0.38}
                roughness={0.16}
              />
            </mesh>

            {/* Front Fender HYBRID Badge */}
            <mesh position={[pBadge.x + side * 0.006, pBadge.y, pBadge.z]}>
              <boxGeometry args={[0.01, 0.022, 0.11]} />
              <meshStandardMaterial
                color="#dce8f6"
                metalness={0.35}
                roughness={0.2}
              />
            </mesh>

            {/* Sculpted Wing Mirror */}
            <group
              position={[pMirror.x + side * 0.09, pMirror.y + 0.05, pMirror.z]}
              rotation={[0, side * -0.18, 0]}
            >
              <mesh castShadow>
                <boxGeometry args={[0.15, 0.085, 0.11]} />
                <meshPhysicalMaterial
                  color={bodyColor}
                  metalness={0.18}
                  roughness={0.22}
                  clearcoat={0.9}
                />
              </mesh>
              <mesh position={[0, -0.006, -0.057]}>
                <boxGeometry args={[0.1, 0.014, 0.01]} />
                <meshStandardMaterial
                  color="#f8fafc"
                  emissive={lightsOn ? '#fde68a' : '#000000'}
                  emissiveIntensity={lightsOn ? 0.6 : 0}
                />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Optional Curved Roof Snow Dusting */}
      {snowFactor > 0.08 && (
        <mesh geometry={geometries.roofSnow} receiveShadow>
          <meshStandardMaterial
            color="#eef4fb"
            roughness={0.82}
            transparent
            opacity={Math.min(0.94, 0.4 + snowFactor * 0.58)}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* ============================================================
          7. 4 Twisted 5-Spoke Turbine Alloy Wheels
         ============================================================ */}
      {(
        [
          [-wheelTrackX, wheelR, -wheelBaseZ],
          [wheelTrackX, wheelR, -wheelBaseZ],
          [-wheelTrackX, wheelR, wheelBaseZ],
          [wheelTrackX, wheelR, wheelBaseZ],
        ] as [number, number, number][]
      ).map((pos, idx) => (
        <AquaTurbineWheel
          key={idx}
          position={pos}
          radius={wheelR}
          width={wheelW}
        />
      ))}
    </group>
  );
}

/**
 * Procedural 3D vehicle models for auto-camping simulation on a 10m×10m site.
 * Oriented with front facing -Z and rear tailgate facing +Z, centered at (0, 0, 0).
 */
export function VehicleModel3D(props: VehicleModel3DProps) {
  if (props.spec.variant === 'aqua') {
    return <AquaNHP10Model {...props} />;
  }

  const {
    spec,
    color,
    timeOfDay,
    hatchOpen = false,
    snowDepthCm = 0,
  } = props;

  const L = spec.lengthCm / 100;
  const W = spec.widthCm / 100;
  const H = spec.heightCm / 100;
  const bodyColor = color || spec.defaultColor;
  const isSienta = spec.variant === 'sienta';
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const lightsOn = isNight || isEvening;

  const wheelR = isSienta ? 0.31 : 0.295;
  const wheelW = 0.205;
  const groundClear = 0.17;
  const lowerH = isSienta ? 0.66 : 0.6;
  const cabinH = Math.max(0.46, H - groundClear - lowerH);
  const wheelBaseZ = L * 0.315;
  const wheelTrackX = W / 2 - 0.11;

  const cabinLength = isSienta ? L * 0.67 : L * 0.54;
  const cabinCenterZ = isSienta ? L * 0.08 : L * 0.05;
  const cabinWidth = isSienta ? W * 0.87 : W * 0.83;

  const snowFactor = Math.min(1, Math.max(0, snowDepthCm / 22));

  return (
    <group>
      {/* Lower Chassis & Bumpers */}
      <mesh
        position={[0, groundClear + lowerH / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W * 0.96, lowerH, L * 0.95]} />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={0.32}
          metalness={0.18}
          clearcoat={0.65}
          clearcoatRoughness={0.2}
        />
      </mesh>

      {/* Rounded Front Bumper / Nose */}
      <mesh
        position={[0, groundClear + lowerH * 0.44, -L * 0.48]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W * 0.92, lowerH * 0.78, 0.14]} />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={0.34}
          metalness={0.18}
          clearcoat={0.6}
        />
      </mesh>

      {/* Front Lower Grille */}
      <mesh position={[0, groundClear + lowerH * 0.28, -L * 0.502]}>
        <boxGeometry args={[W * 0.56, lowerH * 0.34, 0.04]} />
        <meshStandardMaterial color="#181c22" roughness={0.65} metalness={0.15} />
      </mesh>

      {/* Rear Bumper */}
      <mesh
        position={[0, groundClear + lowerH * 0.34, L * 0.485]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W * 0.93, lowerH * 0.52, 0.1]} />
        <meshStandardMaterial
          color={isSienta ? '#272c34' : bodyColor}
          roughness={isSienta ? 0.75 : 0.36}
          metalness={isSienta ? 0.1 : 0.18}
        />
      </mesh>

      {/* Sienta signature black side protector molding */}
      {isSienta && (
        <>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh
                position={[side * (W * 0.488), groundClear + lowerH * 0.28, 0.02]}
                castShadow
              >
                <boxGeometry args={[0.035, 0.22, L * 0.52]} />
                <meshStandardMaterial color="#232830" roughness={0.82} />
              </mesh>
              <mesh
                position={[
                  side * (W * 0.485),
                  groundClear + lowerH * 0.86,
                  L * 0.27,
                ]}
              >
                <boxGeometry args={[0.02, 0.022, L * 0.32]} />
                <meshStandardMaterial color="#1c2026" roughness={0.5} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* Upper Cabin */}
      <mesh
        position={[0, groundClear + lowerH + cabinH / 2 - 0.02, cabinCenterZ]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[cabinWidth, cabinH, cabinLength]} />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={0.32}
          metalness={0.18}
          clearcoat={0.65}
        />
      </mesh>

      {/* Sloped Front Windshield */}
      <mesh
        position={[
          0,
          groundClear + lowerH + cabinH * 0.45,
          cabinCenterZ - cabinLength / 2 - 0.06,
        ]}
        rotation={[0.36, 0, 0]}
      >
        <boxGeometry args={[cabinWidth * 0.92, cabinH * 0.88, 0.04]} />
        <meshStandardMaterial
          color="#1a2c42"
          roughness={0.14}
          metalness={0.2}
        />
      </mesh>

      {/* Side Windows */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[
            side * (cabinWidth / 2 + 0.005),
            groundClear + lowerH + cabinH * 0.46,
            cabinCenterZ + (isSienta ? 0.02 : -0.02),
          ]}
        >
          <boxGeometry
            args={[0.018, cabinH * 0.68, cabinLength * 0.84]}
          />
          <meshStandardMaterial
            color="#1a2634"
            roughness={0.16}
            metalness={0.2}
          />
        </mesh>
      ))}

      {/* Upright Rear Tailgate */}
      <group
        position={[
          0,
          groundClear + lowerH + cabinH - 0.03,
          cabinCenterZ + cabinLength / 2,
        ]}
        rotation={[hatchOpen ? -1.45 : 0, 0, 0]}
      >
        <mesh
          position={[0, -(cabinH * 0.55), 0.03]}
          rotation={[-0.1, 0, 0]}
          castShadow
        >
          <boxGeometry args={[cabinWidth * 0.94, cabinH * 1.1, 0.06]} />
          <meshPhysicalMaterial
            color={bodyColor}
            roughness={0.32}
            metalness={0.18}
            clearcoat={0.65}
          />
        </mesh>
        <mesh
          position={[0, -(cabinH * 0.36), 0.065]}
          rotation={[-0.1, 0, 0]}
        >
          <boxGeometry args={[cabinWidth * 0.82, cabinH * 0.58, 0.025]} />
          <meshStandardMaterial
            color="#1a2634"
            roughness={0.15}
            metalness={0.2}
          />
        </mesh>
      </group>

      {hatchOpen && (
        <mesh position={[0, groundClear + lowerH * 0.78, L * 0.36]}>
          <boxGeometry args={[cabinWidth * 0.82, cabinH * 0.85, 0.42]} />
          <meshStandardMaterial color="#171b22" roughness={0.95} />
        </mesh>
      )}

      {/* Side Mirrors */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[
            side * (W * 0.52),
            groundClear + lowerH + 0.05,
            cabinCenterZ - cabinLength * 0.46,
          ]}
          castShadow
        >
          <boxGeometry args={[0.14, 0.09, 0.11]} />
          <meshStandardMaterial color={bodyColor} roughness={0.35} metalness={0.18} />
        </mesh>
      ))}

      {/* Headlights & Taillights */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[
              side * (W * 0.34),
              groundClear + lowerH * 0.66,
              -L * 0.502,
            ]}
          >
            <boxGeometry args={[0.28, 0.14, 0.04]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={lightsOn ? '#fff2cc' : '#000000'}
              emissiveIntensity={isNight ? 1.8 : isEvening ? 0.8 : 0}
              roughness={0.15}
            />
          </mesh>
          <mesh
            position={[
              side * (W * 0.37),
              groundClear + lowerH * 0.92,
              L * 0.49,
            ]}
          >
            <boxGeometry args={[0.12, 0.34, 0.04]} />
            <meshStandardMaterial
              color="#b91c1c"
              emissive={lightsOn ? '#ef4444' : '#000000'}
              emissiveIntensity={isNight ? 1.2 : isEvening ? 0.5 : 0}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* License Plates */}
      <mesh position={[0, groundClear + lowerH * 0.26, -L * 0.515]}>
        <boxGeometry args={[0.33, 0.165, 0.015]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>
      <mesh position={[0, groundClear + lowerH * 0.44, L * 0.5]}>
        <boxGeometry args={[0.33, 0.165, 0.015]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>

      {/* 4 Wheels */}
      {[
        [-wheelTrackX, -wheelBaseZ],
        [wheelTrackX, -wheelBaseZ],
        [-wheelTrackX, wheelBaseZ],
        [wheelTrackX, wheelBaseZ],
      ].map(([wx, wz], idx) => (
        <group key={idx} position={[wx, wheelR, wz]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[wheelR, wheelR, wheelW, 20]} />
            <meshStandardMaterial color="#181b20" roughness={0.88} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[wheelR * 0.62, wheelR * 0.62, wheelW + 0.012, 14]}
            />
            <meshStandardMaterial
              color="#dce5f0"
              metalness={0.32}
              roughness={0.25}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[wheelR * 0.2, wheelR * 0.2, wheelW + 0.022, 10]}
            />
            <meshStandardMaterial color="#334155" metalness={0.3} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Optional Snow Dusting */}
      {snowFactor > 0.08 && (
        <group>
          <mesh
            position={[
              0,
              groundClear + lowerH + cabinH - 0.005 + snowFactor * 0.015,
              cabinCenterZ,
            ]}
            receiveShadow
          >
            <boxGeometry
              args={[
                cabinWidth * 0.96,
                0.02 + snowFactor * 0.035,
                cabinLength * 0.95,
              ]}
            />
            <meshStandardMaterial
              color="#eef4fb"
              roughness={0.82}
              transparent
              opacity={Math.min(0.95, 0.4 + snowFactor * 0.6)}
            />
          </mesh>
          <mesh
            position={[
              0,
              groundClear + lowerH + snowFactor * 0.012,
              -L * 0.34,
            ]}
            receiveShadow
          >
            <boxGeometry
              args={[W * 0.84, 0.018 + snowFactor * 0.025, L * 0.24]}
            />
            <meshStandardMaterial
              color="#eef4fb"
              roughness={0.84}
              transparent
              opacity={Math.min(0.92, 0.35 + snowFactor * 0.6)}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}
