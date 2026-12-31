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
 * Procedural 3D vehicle models for auto-camping simulation on a 10m×10m site.
 * Oriented with front facing -Z and rear tailgate facing +Z, centered at (0, 0, 0).
 */
export function VehicleModel3D({
  spec,
  color,
  timeOfDay,
  hatchOpen = false,
  snowDepthCm = 0,
}: VehicleModel3DProps) {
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

  // Cabin proportions: Sienta is tall & boxy minivan; Aqua is sleek hatchback
  const cabinLength = isSienta ? L * 0.67 : L * 0.54;
  const cabinCenterZ = isSienta ? L * 0.08 : L * 0.05;
  const cabinWidth = isSienta ? W * 0.87 : W * 0.83;

  const snowFactor = Math.min(1, Math.max(0, snowDepthCm / 22));

  return (
    <group>
      {/* ============================================================
          1. Lower Chassis & Bumpers
         ============================================================ */}
      <mesh
        position={[0, groundClear + lowerH / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W * 0.96, lowerH, L * 0.95]} />
        <meshStandardMaterial
          color={bodyColor}
          roughness={0.34}
          metalness={0.25}
        />
      </mesh>

      {/* Rounded Front Bumper / Nose */}
      <mesh
        position={[0, groundClear + lowerH * 0.44, -L * 0.48]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W * 0.92, lowerH * 0.78, 0.14]} />
        <meshStandardMaterial
          color={bodyColor}
          roughness={0.36}
          metalness={0.22}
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

      {/* Sienta signature black side protector molding ("シカクマル" lower cladding) */}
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
              {/* Sliding door rail groove */}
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

      {/* ============================================================
          2. Upper Cabin / Greenhouse
         ============================================================ */}
      <mesh
        position={[0, groundClear + lowerH + cabinH / 2 - 0.02, cabinCenterZ]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[cabinWidth, cabinH, cabinLength]} />
        <meshStandardMaterial
          color={bodyColor}
          roughness={0.34}
          metalness={0.25}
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

      {/* Side Windows (Left & Right) */}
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

      {/* Aqua sloped rear hatchback glass vs Sienta upright tailgate */}
      <group
        position={[
          0,
          groundClear + lowerH + cabinH - 0.03,
          cabinCenterZ + cabinLength / 2,
        ]}
        rotation={[hatchOpen ? (isSienta ? 1.52 : 1.38) : 0, 0, 0]}
      >
        {/* Rear Hatch Door Panel */}
        <mesh
          position={[
            0,
            -(cabinH * 0.55),
            isSienta ? 0.03 : 0.12,
          ]}
          rotation={[isSienta ? 0.12 : 0.42, 0, 0]}
          castShadow
        >
          <boxGeometry
            args={[
              cabinWidth * 0.94,
              cabinH * (isSienta ? 1.1 : 1.02),
              0.06,
            ]}
          />
          <meshStandardMaterial
            color={bodyColor}
            roughness={0.34}
            metalness={0.25}
          />
        </mesh>
        {/* Rear Window Glass */}
        <mesh
          position={[
            0,
            -(cabinH * 0.36),
            isSienta ? 0.065 : 0.145,
          ]}
          rotation={[isSienta ? 0.12 : 0.42, 0, 0]}
        >
          <boxGeometry
            args={[cabinWidth * 0.82, cabinH * 0.58, 0.025]}
          />
          <meshStandardMaterial
            color="#1a2634"
            roughness={0.15}
            metalness={0.6}
          />
        </mesh>
      </group>

      {/* Dark cargo interior cavity visible when rear hatch is open */}
      {hatchOpen && (
        <mesh
          position={[0, groundClear + lowerH * 0.78, L * 0.36]}
        >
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

      {/* ============================================================
          3. Headlights, Taillights & License Plates
         ============================================================ */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Headlight */}
          <mesh
            position={[
              side * (W * 0.34),
              groundClear + lowerH * 0.66,
              -L * 0.502,
            ]}
          >
            <boxGeometry
              args={[isSienta ? 0.28 : 0.32, isSienta ? 0.14 : 0.11, 0.04]}
            />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={lightsOn ? '#fff2cc' : '#000000'}
              emissiveIntensity={isNight ? 1.8 : isEvening ? 0.8 : 0}
              roughness={0.15}
            />
          </mesh>

          {/* Taillight */}
          <mesh
            position={[
              side * (W * 0.37),
              groundClear + lowerH * (isSienta ? 0.92 : 0.72),
              L * 0.49,
            ]}
          >
            <boxGeometry
              args={[isSienta ? 0.12 : 0.28, isSienta ? 0.34 : 0.12, 0.04]}
            />
            <meshStandardMaterial
              color="#b91c1c"
              emissive={lightsOn ? '#ef4444' : '#000000'}
              emissiveIntensity={isNight ? 1.2 : isEvening ? 0.5 : 0}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* Front & Rear License Plates */}
      <mesh position={[0, groundClear + lowerH * 0.26, -L * 0.515]}>
        <boxGeometry args={[0.33, 0.165, 0.015]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>
      <mesh position={[0, groundClear + lowerH * 0.44, L * 0.5]}>
        <boxGeometry args={[0.33, 0.165, 0.015]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>

      {/* ============================================================
          4. 4 Wheels (Tires + Alloy Rims)
         ============================================================ */}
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

      {/* ============================================================
          5. Optional Snow Dusting on Roof & Hood
         ============================================================ */}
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
