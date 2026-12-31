import * as THREE from 'three';
import type { GearItem, Placement, ShantyConfig, SimMode, TimeOfDay } from '../../types';
import { getTiltedDimsCm } from '../../utils/placementPhysics';
import { ShantyRModel } from './ShantyRModel';

interface GearMeshProps {
  gear: GearItem;
  placement: Pick<Placement, 'color_override' | 'is_lit' | 'config'>;
  mode: SimMode;
  timeOfDay: TimeOfDay;
  isSelected: boolean;
  xrayContainers: boolean;
  hasChildren: boolean;
  hasLitLanternInside: boolean;
  ghosted?: boolean;
  snowDepthCm?: number;
  onShantyStatus?: (status: 'loaded' | 'fallback') => void;
}

export function GearMesh({
  gear,
  placement,
  mode,
  timeOfDay,
  isSelected,
  xrayContainers,
  hasChildren,
  hasLitLanternInside,
  ghosted = false,
  snowDepthCm = 0,
  onShantyStatus,
}: GearMeshProps) {
  const w = (mode === 'loading' ? gear.packed_w_cm : gear.deployed_w_cm) / 100;
  const d = (mode === 'loading' ? gear.packed_d_cm : gear.deployed_d_cm) / 100;
  const h = (mode === 'loading' ? gear.packed_h_cm : gear.deployed_h_cm) / 100;

  const color = placement.color_override || gear.color;
  const shouldXray =
    !ghosted &&
    xrayContainers &&
    (hasChildren ||
      (mode === 'loading' ? gear.can_contain_loading : gear.can_contain_setup));

  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const lanternActive =
    !ghosted &&
    gear.is_light_source &&
    placement.is_lit &&
    (isNight || isEvening);

  const matProps = (
    baseColor: string,
    opts?: { roughness?: number; metalness?: number; xrayOpacity?: number }
  ) => {
    if (ghosted) {
      return {
        color: baseColor,
        emissive: '#38bdf8',
        emissiveIntensity: 0.26,
        roughness: opts?.roughness ?? 0.7,
        metalness: opts?.metalness ?? 0,
        transparent: true,
        opacity: 0.27,
        depthWrite: false,
      };
    }
    if (shouldXray && opts?.xrayOpacity !== undefined) {
      return {
        color: baseColor,
        roughness: opts?.roughness ?? 0.7,
        metalness: opts?.metalness ?? 0,
        transparent: true,
        opacity: opts.xrayOpacity,
      };
    }
    return {
      color: baseColor,
      roughness: opts?.roughness ?? 0.75,
      metalness: opts?.metalness ?? 0,
    };
  };

  const renderShape = () => {
    switch (gear.shape_preset) {
      case 'shanty_r':
        return (
          <ShantyRModel
            modelPath={gear.model_path}
            mode={mode}
            widthM={w}
            depthM={d}
            heightM={h}
            color={color}
            timeOfDay={timeOfDay}
            hasLitLanternInside={hasLitLanternInside}
            xray={shouldXray}
            ghosted={ghosted}
            snowDepthCm={snowDepthCm}
            shantyConfig={placement.config as ShantyConfig | undefined}
            onModelStatus={onShantyStatus}
          />
        );

      case 'container':
        return (
          <group>
            <mesh
              position={[0, (h * 0.84) / 2, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w * 0.96, h * 0.84, d * 0.94]} />
              <meshStandardMaterial
                {...matProps(color, { roughness: 0.65, xrayOpacity: 0.28 })}
              />
            </mesh>
            <mesh
              position={[0, h * 0.92, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w, h * 0.16, d]} />
              <meshStandardMaterial
                {...matProps(color, { roughness: 0.55, xrayOpacity: 0.22 })}
              />
            </mesh>
            {[-w / 2 - 0.008, w / 2 + 0.008].map((x, idx) => (
              <mesh key={idx} position={[x, h * 0.82, 0]} castShadow={!ghosted}>
                <boxGeometry args={[0.018, h * 0.18, d * 0.25]} />
                <meshStandardMaterial
                  {...matProps('#1f2328', { roughness: 0.5 })}
                />
              </mesh>
            ))}
          </group>
        );

      case 'pouch':
        return (
          <group>
            <mesh
              position={[0, h * 0.45, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w, h * 0.9, d]} />
              <meshStandardMaterial
                {...matProps(color, { roughness: 0.92, xrayOpacity: 0.32 })}
              />
            </mesh>
            <mesh position={[0, h * 0.93, 0]} castShadow={!ghosted}>
              <boxGeometry args={[w * 0.82, h * 0.12, d * 0.82]} />
              <meshStandardMaterial
                {...matProps('#2a2d32', { roughness: 0.85, xrayOpacity: 0.35 })}
              />
            </mesh>
          </group>
        );

      case 'lantern': {
        const radius = Math.min(w, d) / 2;
        return (
          <group>
            <mesh
              position={[0, h * 0.16, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <cylinderGeometry args={[radius, radius * 1.05, h * 0.32, 18]} />
              <meshStandardMaterial
                {...matProps(color, { metalness: 0.45, roughness: 0.4 })}
              />
            </mesh>
            <mesh position={[0, h * 0.54, 0]}>
              <cylinderGeometry
                args={[radius * 0.78, radius * 0.78, h * 0.44, 18]}
              />
              <meshStandardMaterial
                color={lanternActive ? '#fff4d6' : '#dfe7ee'}
                emissive={
                  ghosted
                    ? '#38bdf8'
                    : lanternActive
                      ? gear.light_color || '#ffb347'
                      : '#000000'
                }
                emissiveIntensity={
                  ghosted ? 0.3 : isNight ? 3.2 : isEvening ? 1.6 : 0
                }
                transparent
                opacity={ghosted ? 0.28 : 0.9}
                depthWrite={!ghosted}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0, h * 0.84, 0]} castShadow={!ghosted}>
              <cylinderGeometry args={[radius * 0.7, radius * 1.05, h * 0.18, 18]} />
              <meshStandardMaterial
                {...matProps(color, { metalness: 0.5, roughness: 0.35 })}
              />
            </mesh>
            {lanternActive && (
              <pointLight
                position={[0, h * 0.56, 0]}
                color={gear.light_color || '#ffb347'}
                intensity={
                  isNight
                    ? gear.light_intensity || 3.5
                    : (gear.light_intensity || 3.5) * 0.45
                }
                distance={isNight ? 7.5 : 4.2}
                decay={2}
              />
            )}
          </group>
        );
      }

      case 'table':
        if (mode === 'loading') {
          return (
            <mesh
              position={[0, h / 2, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...matProps(color, { roughness: 0.85 })} />
            </mesh>
          );
        }
        return (
          <group>
            <mesh
              position={[0, h - 0.025, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w, 0.04, d]} />
              <meshStandardMaterial {...matProps(color, { roughness: 0.72 })} />
            </mesh>
            {[
              [-w * 0.42, -d * 0.4],
              [w * 0.42, -d * 0.4],
              [-w * 0.42, d * 0.4],
              [w * 0.42, d * 0.4],
            ].map(([lx, lz], idx) => (
              <mesh key={idx} position={[lx, (h - 0.04) / 2, lz]} castShadow={!ghosted}>
                <cylinderGeometry args={[0.016, 0.016, h - 0.04, 10]} />
                <meshStandardMaterial {...matProps('#3b332c', { roughness: 0.65 })} />
              </mesh>
            ))}
          </group>
        );

      case 'chair':
        if (mode === 'loading') {
          const isTubePacked =
            Math.abs(w - d) <= Math.max(w, d) * 0.25 && h > Math.max(w, d) * 1.4;
          if (isTubePacked) {
            return (
              <mesh
                position={[0, h / 2, 0]}
                castShadow={!ghosted}
                receiveShadow={!ghosted}
              >
                <cylinderGeometry args={[w / 2, w / 2, h, 14]} />
                <meshStandardMaterial {...matProps(color, { roughness: 0.85 })} />
              </mesh>
            );
          }
          return (
            <mesh
              position={[0, h / 2, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...matProps(color, { roughness: 0.85 })} />
            </mesh>
          );
        }
        return (
          <group>
            <mesh
              position={[0, h * 0.42, 0.03]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w * 0.88, 0.05, d * 0.72]} />
              <meshStandardMaterial {...matProps(color, { roughness: 0.88 })} />
            </mesh>
            <mesh
              position={[0, h * 0.72, -d * 0.28]}
              rotation={[-0.22, 0, 0]}
              castShadow={!ghosted}
              receiveShadow={!ghosted}
            >
              <boxGeometry args={[w * 0.88, h * 0.56, 0.05]} />
              <meshStandardMaterial {...matProps(color, { roughness: 0.88 })} />
            </mesh>
            {[
              [-w * 0.4, -d * 0.26],
              [w * 0.4, -d * 0.26],
              [-w * 0.4, d * 0.28],
              [w * 0.4, d * 0.28],
            ].map(([lx, lz], idx) => (
              <mesh key={idx} position={[lx, h * 0.21, lz]} castShadow={!ghosted}>
                <cylinderGeometry args={[0.014, 0.014, h * 0.42, 8]} />
                <meshStandardMaterial
                  {...matProps('#25282c', { metalness: 0.5, roughness: 0.4 })}
                />
              </mesh>
            ))}
          </group>
        );

      case 'cylinder':
        return (
          <mesh
            position={[0, h / 2, 0]}
            castShadow={!ghosted}
            receiveShadow={!ghosted}
          >
            <cylinderGeometry args={[w / 2, w / 2, h, 20]} />
            <meshStandardMaterial
              {...matProps(color, { roughness: 0.75, xrayOpacity: 0.3 })}
            />
          </mesh>
        );

      case 'box':
      default:
        if (gear.category === 'bonfire' && mode === 'setup') {
          return (
            <group>
              {/* Firepit legs & stainless body */}
              <mesh
                position={[0, h * 0.42, 0]}
                castShadow={!ghosted}
                receiveShadow={!ghosted}
              >
                <boxGeometry args={[w, h * 0.56, d]} />
                <meshStandardMaterial
                  {...matProps(color, { metalness: 0.65, roughness: 0.35 })}
                />
              </mesh>
              {[
                [-w * 0.42, -d * 0.4],
                [w * 0.42, -d * 0.4],
                [-w * 0.42, d * 0.4],
                [w * 0.42, d * 0.4],
              ].map(([lx, lz], idx) => (
                <mesh key={idx} position={[lx, h * 0.14, lz]} castShadow={!ghosted}>
                  <cylinderGeometry args={[0.01, 0.01, h * 0.28, 8]} />
                  <meshStandardMaterial
                    {...matProps('#4a5058', { metalness: 0.7, roughness: 0.4 })}
                  />
                </mesh>
              ))}
              {/* Glowing embers / flames when lit at evening or night */}
              {lanternActive && (
                <>
                  <mesh position={[0, h * 0.78, 0]}>
                    <coneGeometry args={[Math.min(w, d) * 0.34, h * 0.65, 7]} />
                    <meshStandardMaterial
                      color="#ff9f43"
                      emissive={gear.light_color || '#ff6b1a'}
                      emissiveIntensity={isNight ? 3.4 : 1.8}
                      transparent
                      opacity={0.9}
                    />
                  </mesh>
                  <pointLight
                    position={[0, h * 1.1, 0]}
                    color={gear.light_color || '#ff7b29'}
                    intensity={
                      isNight
                        ? gear.light_intensity || 3.2
                        : (gear.light_intensity || 3.2) * 0.45
                    }
                    distance={isNight ? 7.0 : 4.0}
                    decay={2}
                  />
                </>
              )}
            </group>
          );
        }
        return (
          <mesh
            position={[0, h / 2, 0]}
            castShadow={!ghosted}
            receiveShadow={!ghosted}
          >
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              {...matProps(color, { roughness: 0.75, xrayOpacity: 0.3 })}
            />
          </mesh>
        );
    }
  };

  const tilted =
    mode === 'loading'
      ? getTiltedDimsCm(
          gear.packed_w_cm,
          gear.packed_d_cm,
          gear.packed_h_cm,
          placement.config
        )
      : { w: gear.deployed_w_cm, d: gear.deployed_d_cm, h: gear.deployed_h_cm, rotXDeg: 0, rotZDeg: 0 };
  const isVerticallyTilted =
    mode === 'loading' && (tilted.rotXDeg !== 0 || tilted.rotZDeg !== 0);
  const tiltedH = tilted.h / 100;
  const rotXRad = THREE.MathUtils.degToRad(tilted.rotXDeg);
  const rotZRad = THREE.MathUtils.degToRad(tilted.rotZDeg);
  const ghostFootprintR = Math.max(tilted.w / 100, tilted.d / 100);

  return (
    <group>
      {isVerticallyTilted ? (
        <group
          position={[0, tiltedH / 2, 0]}
          rotation={[rotXRad, 0, rotZRad]}
        >
          <group position={[0, -h / 2, 0]}>{renderShape()}</group>
        </group>
      ) : (
        renderShape()
      )}

      {/* Ghosted ("Carried Out in Car") subtle cyan rim indicator */}
      {ghosted && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[
              ghostFootprintR * 0.46,
              ghostFootprintR * 0.5 + 0.02,
              28,
            ]}
          />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
        </mesh>
      )}
    </group>
  );
}
