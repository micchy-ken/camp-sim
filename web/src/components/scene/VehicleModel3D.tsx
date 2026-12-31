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

/**
 * Twisted 5-spoke turbine two-tone wheel (NHP10 late-model Aqua signature style)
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
        <cylinderGeometry args={[radius, radius, width, 24]} />
        <meshStandardMaterial color="#171a20" roughness={0.86} />
      </mesh>
      {/* Tire Sidewall Inner Bevel */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.67, radius * 0.67, width + 0.006, 20]} />
        <meshStandardMaterial color="#1c2129" metalness={0.35} roughness={0.42} />
      </mesh>
      {/* Metallic Outer Rim Ring */}
      <mesh
        position={[faceX, 0, 0]}
        rotation={[0, isRight ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <ringGeometry args={[radius * 0.56, radius * 0.65, 24]} />
        <meshStandardMaterial color="#cfd8e3" metalness={0.85} roughness={0.22} />
      </mesh>
      {/* 5 Swept Turbine Metallic Blades */}
      {spokeAngles.map((ang, i) => (
        <group
          key={i}
          position={[faceX + (isRight ? 0.004 : -0.004), 0, 0]}
          rotation={[ang, 0, 0]}
        >
          <mesh
            position={[0, radius * 0.34, 0.022]}
            rotation={[0.38, 0, 0]}
          >
            <boxGeometry args={[0.012, radius * 0.44, 0.048]} />
            <meshStandardMaterial
              color="#dce5f0"
              metalness={0.86}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
      {/* Center Cap */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.16, radius * 0.16, width + 0.02, 14]} />
        <meshStandardMaterial color="#2a313c" metalness={0.7} roughness={0.28} />
      </mesh>
    </group>
  );
}

/**
 * Sculpted NHP10 Late-Model Toyota Aqua (Dark Blue Mica glossy hatchback)
 * Front faces -Z, Rear faces +Z, centered at (0, 0, 0).
 */
function AquaNHP10Model({
  spec,
  color,
  timeOfDay,
  hatchOpen = false,
  snowDepthCm = 0,
}: VehicleModel3DProps) {
  const L = spec.lengthCm / 100; // 4.05m
  const W = spec.widthCm / 100; // 1.695m
  const H = spec.heightCm / 100; // 1.455m
  const bodyColor = color || spec.defaultColor;
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const lightsOn = isNight || isEvening;
  const snowFactor = Math.min(1, Math.max(0, snowDepthCm / 22));

  const wheelR = 0.292;
  const wheelW = 0.195;
  const wheelBaseZ = L * 0.318;
  const wheelTrackX = W / 2 - 0.105;

  // Sculpted 2D side profiles extruded cleanly across width with rounded bevels
  const { lowerGeo, cabinGeo, windowGeo, roofSnowGeo } = useMemo(() => {
    // 1. Lower sculpted wedge body (front bumper -> sloping hood -> rising beltline -> rear tail)
    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(-L * 0.44, 0.16);
    lowerShape.quadraticCurveTo(-L * 0.495, 0.24, -L * 0.495, 0.42);
    lowerShape.quadraticCurveTo(-L * 0.47, 0.57, -L * 0.37, 0.68);
    lowerShape.lineTo(-L * 0.19, 0.84);
    lowerShape.lineTo(L * 0.26, 0.94);
    lowerShape.quadraticCurveTo(L * 0.44, 0.91, L * 0.475, 0.78);
    lowerShape.lineTo(L * 0.485, 0.34);
    lowerShape.quadraticCurveTo(L * 0.46, 0.18, L * 0.38, 0.17);
    lowerShape.lineTo(-L * 0.44, 0.16);

    const lowerW = W * 0.78;
    const lg = new THREE.ExtrudeGeometry(lowerShape, {
      depth: lowerW,
      bevelEnabled: true,
      bevelThickness: 0.085,
      bevelSize: 0.065,
      bevelSegments: 4,
      curveSegments: 16,
    });
    lg.translate(0, 0, -lowerW / 2);

    // 2. Tapered aerodynamic fastback greenhouse cabin
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-L * 0.22, 0.8);
    cabinShape.quadraticCurveTo(-L * 0.1, 1.17, -L * 0.01, H - 0.06);
    cabinShape.quadraticCurveTo(L * 0.09, H + 0.01, L * 0.22, H - 0.04);
    cabinShape.quadraticCurveTo(L * 0.33, H - 0.09, L * 0.39, 1.24);
    cabinShape.lineTo(L * 0.455, 0.88);
    cabinShape.lineTo(-L * 0.22, 0.8);

    const cabinW = W * 0.58;
    const cg = new THREE.ExtrudeGeometry(cabinShape, {
      depth: cabinW,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.055,
      bevelSegments: 4,
      curveSegments: 16,
    });
    cg.translate(0, 0, -cabinW / 2);

    // 3. Flush-fitting swept side-window glass profile
    const winShape = new THREE.Shape();
    winShape.moveTo(-L * 0.155, 0.865);
    winShape.quadraticCurveTo(-L * 0.06, 1.15, 0.02, H - 0.105);
    winShape.quadraticCurveTo(L * 0.12, H - 0.07, L * 0.25, H - 0.115);
    winShape.lineTo(L * 0.34, 1.09);
    winShape.lineTo(L * 0.32, 0.96);
    winShape.lineTo(-L * 0.155, 0.865);

    const winW = W * 0.77;
    const wg = new THREE.ExtrudeGeometry(winShape, {
      depth: winW,
      bevelEnabled: false,
      curveSegments: 14,
    });
    wg.translate(0, 0, -winW / 2);

    // 4. Thin curved roof snow cap
    const snowShape = new THREE.Shape();
    snowShape.moveTo(-L * 0.02, H - 0.02);
    snowShape.quadraticCurveTo(L * 0.1, H + 0.045, L * 0.28, H - 0.03);
    snowShape.lineTo(L * 0.28, H - 0.06);
    snowShape.quadraticCurveTo(L * 0.1, H + 0.015, -L * 0.02, H - 0.05);
    snowShape.closePath();

    const snowW = W * 0.62;
    const sg = new THREE.ExtrudeGeometry(snowShape, {
      depth: snowW,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    sg.translate(0, 0, -snowW / 2);

    return { lowerGeo: lg, cabinGeo: cg, windowGeo: wg, roofSnowGeo: sg };
  }, [L, W, H]);

  return (
    <group>
      {/* ============================================================
          1. Sculpted Dark Blue Mica Body & Fastback Cabin (Clearcoat!)
         ============================================================ */}
      <group rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={lowerGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={bodyColor}
            metalness={0.55}
            roughness={0.18}
            clearcoat={0.92}
            clearcoatRoughness={0.12}
          />
        </mesh>

        <mesh geometry={cabinGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={bodyColor}
            metalness={0.55}
            roughness={0.18}
            clearcoat={0.92}
            clearcoatRoughness={0.12}
          />
        </mesh>

        {/* Flush Tinted Side Windows */}
        <mesh geometry={windowGeo}>
          <meshPhysicalMaterial
            color="#0e1724"
            metalness={0.45}
            roughness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        </mesh>

        {snowFactor > 0.08 && (
          <mesh geometry={roofSnowGeo} receiveShadow>
            <meshStandardMaterial
              color="#eef4fb"
              roughness={0.82}
              transparent
              opacity={Math.min(0.94, 0.4 + snowFactor * 0.58)}
            />
          </mesh>
        )}
      </group>

      {/* Dark Underbody Sill & Wheel Arch Liners */}
      <mesh position={[0, 0.165, 0.02]}>
        <boxGeometry args={[W * 0.86, 0.08, L * 0.72]} />
        <meshStandardMaterial color="#14181e" roughness={0.88} />
      </mesh>

      {/* Steeply Raked Front Windshield Glass */}
      <mesh position={[0, 1.13, -L * 0.13]} rotation={[-0.92, 0, 0]}>
        <boxGeometry args={[W * 0.73, 0.94, 0.035]} />
        <meshPhysicalMaterial
          color="#132234"
          metalness={0.45}
          roughness={0.06}
          clearcoat={1.0}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Windshield Wipers (subtle sporty detail) */}
      <mesh position={[-0.14, 0.87, -L * 0.23]} rotation={[0, 0.08, 0.05]}>
        <boxGeometry args={[0.56, 0.015, 0.018]} />
        <meshStandardMaterial color="#161a20" roughness={0.6} />
      </mesh>
      <mesh position={[0.24, 0.87, -L * 0.23]} rotation={[0, -0.06, -0.04]}>
        <boxGeometry args={[0.42, 0.015, 0.018]} />
        <meshStandardMaterial color="#161a20" roughness={0.6} />
      </mesh>

      {/* Blacked-Out B-Pillars & Smoked Rain Visors (ドアバイザー) */}
      {[-1, 1].map((side) => (
        <group key={`side-trim-${side}`}>
          {/* Gloss Black B-Pillar */}
          <mesh
            position={[side * (W * 0.388), 1.12, L * 0.04]}
            rotation={[0.04, 0, side * 0.18]}
          >
            <boxGeometry args={[0.02, 0.44, 0.1]} />
            <meshStandardMaterial color="#12161c" roughness={0.25} metalness={0.4} />
          </mesh>

          {/* Smoked Rain Visor (サイドバイザー) along upper door frame */}
          <mesh
            position={[side * (W * 0.398), 1.32, L * 0.07]}
            rotation={[0.03, 0, side * 0.32]}
          >
            <boxGeometry args={[0.045, 0.055, L * 0.36]} />
            <meshPhysicalMaterial
              color="#0b1018"
              roughness={0.12}
              metalness={0.3}
              transparent
              opacity={0.78}
            />
          </mesh>

          {/* Chrome Door Handles (Front & Rear - matches user photo!) */}
          <mesh position={[side * (W * 0.478), 0.84, L * 0.01]}>
            <boxGeometry args={[0.028, 0.03, 0.15]} />
            <meshStandardMaterial
              color="#e2ebf5"
              metalness={0.94}
              roughness={0.14}
            />
          </mesh>
          <mesh position={[side * (W * 0.478), 0.87, L * 0.23]}>
            <boxGeometry args={[0.028, 0.03, 0.14]} />
            <meshStandardMaterial
              color="#e2ebf5"
              metalness={0.94}
              roughness={0.14}
            />
          </mesh>

          {/* Front Fender HYBRID Silver/Blue Badge */}
          <mesh position={[side * (W * 0.476), 0.72, -L * 0.2]}>
            <boxGeometry args={[0.012, 0.026, 0.11]} />
            <meshStandardMaterial
              color="#c8ddf5"
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>

          {/* Sleek Painted Wing Mirror with Turn Signal Strip */}
          <group
            position={[side * (W * 0.505), 0.92, -L * 0.145]}
            rotation={[0, side * -0.18, 0]}
          >
            <mesh castShadow>
              <boxGeometry args={[0.16, 0.095, 0.12]} />
              <meshPhysicalMaterial
                color={bodyColor}
                metalness={0.55}
                roughness={0.18}
                clearcoat={0.9}
              />
            </mesh>
            <mesh position={[0, -0.01, -0.062]}>
              <boxGeometry args={[0.12, 0.016, 0.01]} />
              <meshStandardMaterial
                color="#f8fafc"
                emissive={lightsOn ? '#fde68a' : '#000000'}
                emissiveIntensity={lightsOn ? 0.6 : 0}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* ============================================================
          2. Iconic NHP10 Late-Model Front Fascia (Exact Photo Face!)
         ============================================================ */}
      {/* Large Trapezoidal Matte-Black Lower Grille */}
      <mesh position={[0, 0.34, -L * 0.502]} rotation={[0.14, 0, 0]}>
        <boxGeometry args={[W * 0.58, 0.34, 0.06]} />
        <meshStandardMaterial color="#151920" roughness={0.72} metalness={0.15} />
      </mesh>
      {/* Horizontal Grille Slats */}
      {[0.24, 0.3, 0.36, 0.42].map((gy, idx) => (
        <mesh key={`slat-${idx}`} position={[0, gy, -L * 0.515]}>
          <boxGeometry args={[W * 0.54, 0.016, 0.035]} />
          <meshStandardMaterial color="#202630" roughness={0.6} metalness={0.2} />
        </mesh>
      ))}

      {/* Gleaming Chrome Lower Front Lip Spoiler (Signature detail from user photo!) */}
      <mesh position={[0, 0.175, -L * 0.505]}>
        <boxGeometry args={[W * 0.56, 0.042, 0.07]} />
        <meshStandardMaterial
          color="#e2ebf5"
          metalness={0.95}
          roughness={0.12}
        />
      </mesh>

      {/* Hybrid-Blue Toyota Oval Emblem on Hood Nose */}
      <group position={[0, 0.57, -L * 0.495]} rotation={[-0.45, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.072, 0.072, 0.018, 20]} />
          <meshStandardMaterial
            color="#1c77db"
            emissive="#155ab8"
            emissiveIntensity={0.25}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.056, 0.074, 24]} />
          <meshStandardMaterial
            color="#e5edf7"
            metalness={0.95}
            roughness={0.12}
          />
        </mesh>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.08, 0.008, 0.018]} />
          <meshStandardMaterial color="#e5edf7" metalness={0.95} roughness={0.12} />
        </mesh>
        <mesh position={[0, 0.012, 0.015]}>
          <boxGeometry args={[0.02, 0.008, 0.065]} />
          <meshStandardMaterial color="#e5edf7" metalness={0.95} roughness={0.12} />
        </mesh>
      </group>

      {/* Sharp Swept-Back Boomerang Bi-Beam LED Headlights + Corner Fog Garnishes */}
      {[-1, 1].map((side) => (
        <group key={`front-corner-${side}`}>
          {/* Swept-Back Headlight Assembly */}
          <group
            position={[side * (W * 0.32), 0.63, -L * 0.425]}
            rotation={[0.26, side * 0.52, side * -0.24]}
          >
            {/* Dark Inner Headlight Bezel */}
            <mesh>
              <boxGeometry args={[0.42, 0.125, 0.14]} />
              <meshStandardMaterial color="#181e28" roughness={0.25} metalness={0.5} />
            </mesh>
            {/* Chrome Bi-Beam Projector Lens */}
            <mesh position={[side * -0.05, 0.0, -0.065]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.042, 0.046, 0.03, 16]} />
              <meshStandardMaterial
                color="#f8fafc"
                emissive={lightsOn ? '#fff7dc' : '#cbd5e1'}
                emissiveIntensity={isNight ? 2.6 : isEvening ? 1.1 : 0.25}
                roughness={0.1}
                metalness={0.3}
              />
            </mesh>
            {/* Signature White LED Boomerang Daylight Line */}
            <mesh position={[0, -0.055, -0.072]}>
              <boxGeometry args={[0.41, 0.022, 0.022]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#eef7ff"
                emissiveIntensity={isNight ? 2.2 : isEvening ? 1.2 : 0.55}
              />
            </mesh>
            {/* Gloss Clear Outer Lens */}
            <mesh position={[0, 0.005, -0.075]}>
              <boxGeometry args={[0.43, 0.13, 0.015]} />
              <meshPhysicalMaterial
                color="#e8f3ff"
                roughness={0.08}
                metalness={0.1}
                transparent
                opacity={0.38}
              />
            </mesh>
          </group>

          {/* Angular Boomerang Matte-Black Lower Side Air-Intake / Fog Garnish */}
          <group
            position={[side * (W * 0.395), 0.31, -L * 0.455]}
            rotation={[0.08, side * 0.52, side * 0.26]}
          >
            <mesh>
              <boxGeometry args={[0.25, 0.24, 0.075]} />
              <meshStandardMaterial color="#171b22" roughness={0.68} metalness={0.18} />
            </mesh>
            {[-0.06, 0, 0.06].map((fy, i) => (
              <mesh key={i} position={[0, fy, -0.04]}>
                <boxGeometry args={[0.19, 0.016, 0.02]} />
                <meshStandardMaterial color="#2a313c" roughness={0.5} />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* Clean Front License Plate */}
      <mesh position={[0, 0.36, -L * 0.532]} rotation={[0.12, 0, 0]}>
        <boxGeometry args={[0.33, 0.165, 0.014]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          3. Sporty Rear Spoiler, Vertical NHP10 Taillights & Openable Hatch
         ============================================================ */}
      {/* Rear Roof Spoiler */}
      <mesh position={[0, H - 0.1, L * 0.37]} rotation={[0.14, 0, 0]} castShadow>
        <boxGeometry args={[W * 0.72, 0.055, 0.2]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={0.55}
          roughness={0.18}
          clearcoat={0.92}
        />
      </mesh>

      {/* Openable Rear Hatch Assembly */}
      <group
        position={[0, H - 0.12, L * 0.36]}
        rotation={[hatchOpen ? 1.38 : 0, 0, 0]}
      >
        <mesh position={[0, -0.25, 0.18]} rotation={[0.62, 0, 0]} castShadow>
          <boxGeometry args={[W * 0.72, 0.56, 0.055]} />
          <meshPhysicalMaterial
            color="#101b29"
            metalness={0.45}
            roughness={0.08}
            clearcoat={1.0}
          />
        </mesh>
        {hatchOpen && (
          <mesh position={[0, -0.58, 0.36]} rotation={[0.2, 0, 0]} castShadow>
            <boxGeometry args={[W * 0.76, 0.34, 0.06]} />
            <meshPhysicalMaterial
              color={bodyColor}
              metalness={0.55}
              roughness={0.18}
              clearcoat={0.92}
            />
          </mesh>
        )}
      </group>

      {/* Dark Interior Cargo Cavity when Rear Hatch is Open */}
      {hatchOpen && (
        <mesh position={[0, 0.65, L * 0.34]}>
          <boxGeometry args={[W * 0.72, 0.58, 0.44]} />
          <meshStandardMaterial color="#161b22" roughness={0.95} />
        </mesh>
      )}

      {/* Iconic Vertical NHP10 Rear C-Pillar Taillights */}
      {[-1, 1].map((side) => (
        <group
          key={`tail-${side}`}
          position={[side * (W * 0.39), 0.88, L * 0.445]}
          rotation={[0.28, side * -0.22, 0]}
        >
          <mesh>
            <boxGeometry args={[0.13, 0.44, 0.06]} />
            <meshStandardMaterial
              color="#b91c1c"
              emissive={lightsOn ? '#ef4444' : '#7f1d1d'}
              emissiveIntensity={isNight ? 1.5 : isEvening ? 0.65 : 0.12}
              roughness={0.18}
            />
          </mesh>
          {/* Clear Reverse/Indicator Center Accent */}
          <mesh position={[0, -0.02, 0.032]}>
            <boxGeometry args={[0.075, 0.12, 0.015]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.15} />
          </mesh>
        </group>
      ))}

      {/* Rear License Plate */}
      <mesh position={[0, 0.48, L * 0.492]}>
        <boxGeometry args={[0.33, 0.165, 0.014]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          4. 4 Twisted 5-Spoke Turbine Alloy Wheels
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
          metalness={0.25}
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
          metalness={0.22}
          clearcoat={0.6}
        />
      </mesh>

      {/* Front Lower Grille */}
      <mesh position={[0, groundClear + lowerH * 0.28, -L * 0.502]}>
        <boxGeometry args={[W * 0.56, lowerH * 0.34, 0.04]} />
        <meshStandardMaterial color="#181c22" roughness={0.65} metalness={0.2} />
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
          metalness={isSienta ? 0.1 : 0.22}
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
          metalness={0.25}
          clearcoat={0.65}
        />
      </mesh>

      {/* Sloped Front Windshield */}
      <mesh
        position={[
          0,
          groundClear + lowerH + cabinH * 0.42,
          cabinCenterZ - cabinLength / 2 - (isSienta ? 0.09 : 0.18),
        ]}
        rotation={[isSienta ? -0.42 : -0.68, 0, 0]}
      >
        <boxGeometry
          args={[
            cabinWidth * 0.94,
            cabinH * (isSienta ? 0.92 : 1.08),
            0.05,
          ]}
        />
        <meshStandardMaterial
          color="#1e2d3d"
          roughness={0.14}
          metalness={0.65}
          transparent
          opacity={0.88}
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
            metalness={0.6}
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
        rotation={[hatchOpen ? 1.52 : 0, 0, 0]}
      >
        <mesh
          position={[0, -(cabinH * 0.55), 0.03]}
          rotation={[0.12, 0, 0]}
          castShadow
        >
          <boxGeometry args={[cabinWidth * 0.94, cabinH * 1.1, 0.06]} />
          <meshPhysicalMaterial
            color={bodyColor}
            roughness={0.32}
            metalness={0.25}
            clearcoat={0.65}
          />
        </mesh>
        <mesh
          position={[0, -(cabinH * 0.36), 0.065]}
          rotation={[0.12, 0, 0]}
        >
          <boxGeometry args={[cabinWidth * 0.82, cabinH * 0.58, 0.025]} />
          <meshStandardMaterial
            color="#1a2634"
            roughness={0.15}
            metalness={0.6}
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
          <meshStandardMaterial color={bodyColor} roughness={0.35} metalness={0.25} />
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
              color="#cbd5e1"
              metalness={0.75}
              roughness={0.28}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[wheelR * 0.2, wheelR * 0.2, wheelW + 0.022, 10]}
            />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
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
