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
        <cylinderGeometry args={[radius, radius, width, 24]} />
        <meshStandardMaterial color="#181c22" roughness={0.86} />
      </mesh>
      {/* Gloss Black Wheel Backing */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.67, radius * 0.67, width + 0.006, 20]} />
        <meshStandardMaterial color="#1f252e" metalness={0.2} roughness={0.35} />
      </mesh>
      {/* Bright Silver Outer Rim Ring */}
      <mesh
        position={[faceX, 0, 0]}
        rotation={[0, isRight ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <ringGeometry args={[radius * 0.56, radius * 0.66, 24]} />
        <meshStandardMaterial color="#e2ebf5" metalness={0.32} roughness={0.22} />
      </mesh>
      {/* 5 Swept Silver Turbine Blades */}
      {spokeAngles.map((ang, i) => (
        <group
          key={i}
          position={[faceX + (isRight ? 0.004 : -0.004), 0, 0]}
          rotation={[ang, 0, 0]}
        >
          <mesh
            position={[0, radius * 0.34, 0.02]}
            rotation={[0.36, 0, 0]}
          >
            <boxGeometry args={[0.012, radius * 0.43, 0.048]} />
            <meshStandardMaterial
              color="#e6eff8"
              metalness={0.32}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
      {/* Center Cap */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.17, radius * 0.17, width + 0.018, 14]} />
        <meshStandardMaterial color="#333c4a" metalness={0.3} roughness={0.3} />
      </mesh>
    </group>
  );
}

/**
 * Sculpted NHP10 Late-Model Toyota Aqua (Glossy Calm Navy / Dark Blue Mica)
 * Front faces -Z, Rear faces +Z, centered at (0, 0, 0).
 * Every windshield, headlight, grille, and trim angle is verified against the
 * exact extruded side profile so all parts sit 100% flush with zero protrusion.
 */
function AquaNHP10Model({
  spec,
  color,
  timeOfDay,
  hatchOpen = false,
  snowDepthCm = 0,
}: VehicleModel3DProps) {
  const W = spec.widthCm / 100; // 1.695m (halfW = 0.8475m)
  const H = spec.heightCm / 100; // 1.455m
  const bodyColor = color || spec.defaultColor;
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const lightsOn = isNight || isEvening;
  const snowFactor = Math.min(1, Math.max(0, snowDepthCm / 22));

  const wheelR = 0.292;
  const wheelW = 0.195;
  const wheelBaseZ = 1.28;
  const wheelTrackX = W / 2 - 0.105; // 0.7425m

  // Key verified spine coordinates (Z: -2.025 front -> +2.025 rear, Y: ground=0 -> roof=1.455)
  const zNose = -1.98;
  const zCowl = -0.92;
  const yNoseTop = 0.56;
  const yCowl = 0.84;

  const zRoofFront = -0.14;
  const yRoofFront = 1.4;
  const zRoofRear = 1.32;
  const yRoofRear = 1.36;
  const zTailDeck = 1.88;
  const yTailDeck = 0.94;

  // Exact windshield math: (zCowl, yCowl) -> (zRoofFront, yRoofFront)
  const wsDz = zRoofFront - zCowl; // +0.78
  const wsDy = yRoofFront - yCowl; // +0.56
  const wsLen = Math.hypot(wsDz, wsDy); // 0.96m
  const wsMidZ = (zCowl + zRoofFront) / 2; // -0.53
  const wsMidY = (yCowl + yRoofFront) / 2; // 1.12
  // Positive X-rotation leans +Y toward +Z (backward toward roof!)
  const wsRotX = Math.atan2(wsDz, wsDy); // +0.948 rad

  // Exact rear window math: (zRoofRear, yRoofRear) -> (zTailDeck, yTailDeck)
  const rwDz = zTailDeck - zRoofRear; // +0.56
  const rwDy = yRoofRear - yTailDeck; // +0.42
  const rwLen = Math.hypot(rwDz, rwDy); // 0.70m
  const rwMidZ = (zRoofRear + zTailDeck) / 2; // +1.60
  const rwMidY = (yRoofRear + yTailDeck) / 2; // 1.15
  // Negative X-rotation leans +Y toward -Z (forward toward roof rear!)
  const rwRotX = -Math.atan2(rwDz, rwDy); // -0.927 rad

  // Hood slope: (zNose, yNoseTop) -> (zCowl, yCowl)
  const hoodSlopeAngle = Math.atan2(yCowl - yNoseTop, zCowl - zNose); // ~0.258 rad

  // Sculpted 2D side profiles rotated by -PI/2 around Y -> local X becomes world +Z!
  const { lowerGeo, cabinGeo, windowGeo, roofSnowGeo } = useMemo(() => {
    // 1. Crisp sculpted lower wedge body (total width = 1.56 + 2*0.045 = 1.65m, half = 0.825m)
    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(-1.92, 0.19);
    lowerShape.lineTo(-1.99, 0.25);
    lowerShape.lineTo(-2.0, 0.44);
    lowerShape.lineTo(zNose, yNoseTop);
    lowerShape.lineTo(zCowl, yCowl);
    lowerShape.lineTo(1.5, 0.96);
    lowerShape.lineTo(zTailDeck, yTailDeck);
    lowerShape.lineTo(1.98, 0.72);
    lowerShape.lineTo(1.97, 0.25);
    lowerShape.lineTo(1.88, 0.19);
    lowerShape.closePath();

    const lowerDepth = 1.56;
    const lg = new THREE.ExtrudeGeometry(lowerShape, {
      depth: lowerDepth,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 12,
    });
    lg.translate(0, 0, -lowerDepth / 2);

    // 2. Tapered aerodynamic fastback cabin (total width = 1.24 + 2*0.075 = 1.39m, half = 0.695m)
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(zCowl - 0.02, 0.8);
    cabinShape.lineTo(zRoofFront, yRoofFront);
    cabinShape.quadraticCurveTo(0.35, H + 0.015, zRoofRear, yRoofRear);
    cabinShape.lineTo(zTailDeck, yTailDeck);
    cabinShape.lineTo(zTailDeck, 0.82);
    cabinShape.closePath();

    const cabinDepth = 1.24;
    const cg = new THREE.ExtrudeGeometry(cabinShape, {
      depth: cabinDepth,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 14,
    });
    cg.translate(0, 0, -cabinDepth / 2);

    // 3. Flush side window silhouette (width = 1.396m -> sits cleanly 3mm proud of cabin sides ±0.695m)
    const winShape = new THREE.Shape();
    winShape.moveTo(-0.74, 0.88);
    winShape.lineTo(-0.1, 1.33);
    winShape.quadraticCurveTo(0.38, 1.375, 1.18, 1.3);
    winShape.lineTo(1.42, 1.03);
    winShape.lineTo(1.36, 0.96);
    winShape.closePath();

    const winDepth = 1.396;
    const wg = new THREE.ExtrudeGeometry(winShape, {
      depth: winDepth,
      bevelEnabled: false,
      curveSegments: 12,
    });
    wg.translate(0, 0, -winDepth / 2);

    // 4. Thin curved roof snow cap
    const snowShape = new THREE.Shape();
    snowShape.moveTo(zRoofFront + 0.06, yRoofFront + 0.01);
    snowShape.quadraticCurveTo(0.35, H + 0.05, zRoofRear - 0.06, yRoofRear + 0.01);
    snowShape.lineTo(zRoofRear - 0.06, yRoofRear - 0.025);
    snowShape.quadraticCurveTo(0.35, H + 0.015, zRoofFront + 0.06, yRoofFront - 0.025);
    snowShape.closePath();

    const snowDepth = 1.18;
    const sg = new THREE.ExtrudeGeometry(snowShape, {
      depth: snowDepth,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    sg.translate(0, 0, -snowDepth / 2);

    return { lowerGeo: lg, cabinGeo: cg, windowGeo: wg, roofSnowGeo: sg };
  }, [H]);

  return (
    <group>
      {/* ============================================================
          1. Sculpted Calm Metallic Blue Body & Fastback Cabin
             (Low metalness + high clearcoat so color stays rich blue!)
         ============================================================ */}
      <group rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={lowerGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={bodyColor}
            metalness={0.18}
            roughness={0.26}
            clearcoat={0.85}
            clearcoatRoughness={0.16}
          />
        </mesh>

        <mesh geometry={cabinGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={bodyColor}
            metalness={0.18}
            roughness={0.26}
            clearcoat={0.85}
            clearcoatRoughness={0.16}
          />
        </mesh>

        {/* Flush Tinted Side Windows */}
        <mesh geometry={windowGeo}>
          <meshPhysicalMaterial
            color="#152233"
            metalness={0.15}
            roughness={0.12}
            clearcoat={0.95}
            clearcoatRoughness={0.08}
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

      {/* Dark Underbody Sill */}
      <mesh position={[0, 0.175, 0]}>
        <boxGeometry args={[1.48, 0.06, 3.6]} />
        <meshStandardMaterial color="#151920" roughness={0.9} />
      </mesh>

      {/* ============================================================
          2. Exact-Angle Flush Front Windshield (+wsRotX leans back!)
         ============================================================ */}
      <mesh position={[0, wsMidY + 0.015, wsMidZ - 0.012]} rotation={[wsRotX, 0, 0]}>
        <boxGeometry args={[1.26, wsLen * 0.94, 0.024]} />
        <meshPhysicalMaterial
          color="#1a2c42"
          metalness={0.15}
          roughness={0.08}
          clearcoat={1.0}
          clearcoatRoughness={0.06}
        />
      </mesh>

      {/* Subtle Windshield Wipers resting flush at cowl */}
      <mesh position={[-0.18, yCowl + 0.03, zCowl + 0.02]} rotation={[0, 0.05, 0.03]}>
        <boxGeometry args={[0.52, 0.014, 0.016]} />
        <meshStandardMaterial color="#171b22" roughness={0.6} />
      </mesh>
      <mesh position={[0.26, yCowl + 0.03, zCowl + 0.02]} rotation={[0, -0.05, -0.03]}>
        <boxGeometry args={[0.4, 0.014, 0.016]} />
        <meshStandardMaterial color="#171b22" roughness={0.6} />
      </mesh>

      {/* ============================================================
          3. Side Details: B-Pillar, Rain Visors, Chrome Handles, Mirrors
         ============================================================ */}
      {[-1, 1].map((side) => (
        <group key={`side-trim-${side}`}>
          {/* Matte Black B-Pillar flush on window glass (±0.701m) */}
          <mesh position={[side * 0.701, 1.13, 0.22]}>
            <boxGeometry args={[0.01, 0.39, 0.085]} />
            <meshStandardMaterial color="#14181f" roughness={0.45} />
          </mesh>
          {/* Rear door vertical divider */}
          <mesh position={[side * 0.701, 1.13, 0.96]} rotation={[0.14, 0, 0]}>
            <boxGeometry args={[0.01, 0.33, 0.055]} />
            <meshStandardMaterial color="#14181f" roughness={0.45} />
          </mesh>

          {/* Slim Smoked Rain Visor (ドアバイザー) hugging upper window frame */}
          <mesh
            position={[side * 0.715, 1.32, 0.36]}
            rotation={[0.02, 0, side * 0.22]}
          >
            <boxGeometry args={[0.035, 0.042, 1.18]} />
            <meshStandardMaterial
              color="#0e141d"
              roughness={0.2}
              transparent
              opacity={0.78}
            />
          </mesh>

          {/* Bright Chrome Door Handles flush on body side (±0.828m) */}
          <mesh position={[side * 0.828, 0.82, 0.14]}>
            <boxGeometry args={[0.024, 0.028, 0.145]} />
            <meshStandardMaterial
              color="#e8f1fa"
              metalness={0.35}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[side * 0.828, 0.85, 0.84]}>
            <boxGeometry args={[0.024, 0.028, 0.14]} />
            <meshStandardMaterial
              color="#e8f1fa"
              metalness={0.35}
              roughness={0.18}
            />
          </mesh>

          {/* Front Fender HYBRID Silver Badge */}
          <mesh position={[side * 0.828, 0.71, -0.82]}>
            <boxGeometry args={[0.01, 0.024, 0.11]} />
            <meshStandardMaterial
              color="#dce8f5"
              metalness={0.35}
              roughness={0.2}
            />
          </mesh>

          {/* Sleek Painted Wing Mirror with Turn-Signal Strip */}
          <group
            position={[side * 0.86, 0.9, -0.66]}
            rotation={[0, side * -0.16, 0]}
          >
            <mesh castShadow>
              <boxGeometry args={[0.16, 0.09, 0.11]} />
              <meshPhysicalMaterial
                color={bodyColor}
                metalness={0.18}
                roughness={0.26}
                clearcoat={0.85}
              />
            </mesh>
            <mesh position={[0, -0.008, -0.058]}>
              <boxGeometry args={[0.11, 0.015, 0.01]} />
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
          4. NHP10 Late-Model Front Face (Flush Headlights, Grille, Chrome Lip!)
         ============================================================ */}
      {/* Large Trapezoidal Matte-Black Lower Front Grille */}
      <mesh position={[0, 0.35, -2.018]}>
        <boxGeometry args={[0.96, 0.27, 0.035]} />
        <meshStandardMaterial color="#161a22" roughness={0.75} />
      </mesh>
      {/* Horizontal Grille Slats */}
      {[0.26, 0.32, 0.38, 0.44].map((gy, idx) => (
        <mesh key={`slat-${idx}`} position={[0, gy, -2.032]}>
          <boxGeometry args={[0.9, 0.014, 0.018]} />
          <meshStandardMaterial color="#252c38" roughness={0.6} />
        </mesh>
      ))}

      {/* Gleaming Bright Chrome Lower Front Lip Trim (Signature detail!) */}
      <mesh position={[0, 0.205, -2.02]}>
        <boxGeometry args={[0.94, 0.036, 0.048]} />
        <meshStandardMaterial
          color="#e8f1fa"
          metalness={0.35}
          roughness={0.16}
        />
      </mesh>

      {/* Hybrid-Blue Toyota Oval Emblem flush on front nose */}
      <group position={[0, 0.545, -1.99]} rotation={[-1.12, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.068, 0.068, 0.016, 20]} />
          <meshStandardMaterial
            color="#2580e8"
            emissive="#1a5fb8"
            emissiveIntensity={0.28}
            roughness={0.22}
          />
        </mesh>
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.052, 0.068, 24]} />
          <meshStandardMaterial
            color="#edf4fc"
            metalness={0.35}
            roughness={0.16}
          />
        </mesh>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.074, 0.008, 0.016]} />
          <meshStandardMaterial color="#edf4fc" metalness={0.35} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.012, 0.014]}>
          <boxGeometry args={[0.018, 0.008, 0.06]} />
          <meshStandardMaterial color="#edf4fc" metalness={0.35} roughness={0.16} />
        </mesh>
      </group>

      {/* Flush Swept-Back Boomerang Bi-Beam LED Headlights + Corner Fog Garnishes */}
      {[-1, 1].map((side) => (
        <group key={`front-corner-${side}`}>
          {/* Headlight unit: hugs front corner, sweeps cleanly BACK along fender!
              - rotY = side * -0.44 sweeps outer edge backward (+Z)
              - rotX = +hoodSlopeAngle tilts cleanly with hood slope
              - rotZ = side * +0.12 lifts outer wing tip subtly */}
          <group
            position={[side * 0.585, 0.565, -1.875]}
            rotation={[hoodSlopeAngle, side * -0.44, side * 0.12]}
          >
            {/* Bright Crystal Headlight Housing */}
            <mesh>
              <boxGeometry args={[0.42, 0.095, 0.12]} />
              <meshStandardMaterial
                color="#dce7f4"
                metalness={0.25}
                roughness={0.18}
              />
            </mesh>
            {/* Inner Dark Projector Accent */}
            <mesh position={[side * -0.02, 0.005, -0.056]}>
              <boxGeometry args={[0.34, 0.062, 0.016]} />
              <meshStandardMaterial color="#202a38" roughness={0.25} />
            </mesh>
            {/* Bright White Bi-Beam LED Projector Eye */}
            <mesh
              position={[side * -0.05, 0.004, -0.064]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.032, 0.036, 0.018, 16]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={lightsOn ? '#fff7dc' : '#e2eeff'}
                emissiveIntensity={isNight ? 2.6 : isEvening ? 1.2 : 0.45}
                roughness={0.1}
              />
            </mesh>
            {/* Crisp White LED Daylight Lower Signature Strip */}
            <mesh position={[0, -0.038, -0.064]}>
              <boxGeometry args={[0.41, 0.018, 0.016]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#eef7ff"
                emissiveIntensity={isNight ? 2.2 : isEvening ? 1.2 : 0.65}
              />
            </mesh>
          </group>

          {/* Angular Black Lower Side Fog-Lamp / Air-Intake Garnish (wrapped neatly!) */}
          <group
            position={[side * 0.65, 0.32, -1.915]}
            rotation={[0.04, side * -0.44, side * -0.14]}
          >
            <mesh>
              <boxGeometry args={[0.25, 0.21, 0.045]} />
              <meshStandardMaterial color="#171b22" roughness={0.72} />
            </mesh>
            {[-0.055, 0, 0.055].map((fy, i) => (
              <mesh key={i} position={[0, fy, -0.025]}>
                <boxGeometry args={[0.19, 0.015, 0.014]} />
                <meshStandardMaterial color="#2b3340" roughness={0.55} />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* Clean White Front License Plate */}
      <mesh position={[0, 0.365, -2.044]}>
        <boxGeometry args={[0.33, 0.165, 0.012]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          5. Sporty Rear Spoiler, Exact-Angle Rear Hatch & Vertical Taillights
         ============================================================ */}
      {/* Sporty Rear Roof Spoiler flush on roof trailing edge */}
      <mesh position={[0, yRoofRear + 0.01, zRoofRear + 0.08]} castShadow>
        <boxGeometry args={[1.28, 0.045, 0.19]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={0.18}
          roughness={0.26}
          clearcoat={0.85}
        />
      </mesh>

      {/* Rear Window & Openable Hatch (hinged at roof trailing edge!) */}
      <group
        position={[0, yRoofRear, zRoofRear]}
        rotation={[hatchOpen ? -1.35 : 0, 0, 0]}
      >
        {/* Rear Glass Panel (exact flush angle -rwRotX leans top forward!) */}
        <mesh
          position={[0, rwMidY - yRoofRear + 0.012, rwMidZ - zRoofRear + 0.012]}
          rotation={[rwRotX, 0, 0]}
          castShadow
        >
          <boxGeometry args={[1.24, rwLen * 0.94, 0.026]} />
          <meshPhysicalMaterial
            color="#152233"
            metalness={0.15}
            roughness={0.08}
            clearcoat={1.0}
          />
        </mesh>
        {hatchOpen && (
          <mesh
            position={[0, -0.56, 0.62]}
            rotation={[-0.18, 0, 0]}
            castShadow
          >
            <boxGeometry args={[1.34, 0.34, 0.045]} />
            <meshPhysicalMaterial
              color={bodyColor}
              metalness={0.18}
              roughness={0.26}
              clearcoat={0.85}
            />
          </mesh>
        )}
      </group>

      {/* Dark Interior Cargo Cavity visible when Rear Hatch is Open */}
      {hatchOpen && (
        <mesh position={[0, 0.65, 1.56]}>
          <boxGeometry args={[1.24, 0.56, 0.44]} />
          <meshStandardMaterial color="#161b22" roughness={0.95} />
        </mesh>
      )}

      {/* Iconic NHP10 Vertical C-Pillar Taillights (flush on rear flanks!) */}
      {[-1, 1].map((side) => (
        <group
          key={`tail-${side}`}
          position={[side * 0.665, 0.88, 1.9]}
          rotation={[-0.24, side * 0.24, 0]}
        >
          <mesh>
            <boxGeometry args={[0.13, 0.42, 0.045]} />
            <meshStandardMaterial
              color="#c81e1e"
              emissive={lightsOn ? '#ef4444' : '#7f1d1d'}
              emissiveIntensity={isNight ? 1.5 : isEvening ? 0.65 : 0.14}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[0, -0.02, 0.024]}>
            <boxGeometry args={[0.075, 0.11, 0.012]} />
            <meshStandardMaterial color="#e8f0f8" roughness={0.16} />
          </mesh>
        </group>
      ))}

      {/* Clean White Rear License Plate */}
      <mesh position={[0, 0.5, 2.0]}>
        <boxGeometry args={[0.33, 0.165, 0.012]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>

      {/* ============================================================
          6. 4 Twisted 5-Spoke Turbine Alloy Wheels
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

      {/* Sloped Front Windshield (+X leans top backward toward roof!) */}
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
