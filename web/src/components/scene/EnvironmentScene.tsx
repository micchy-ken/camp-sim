import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Grid, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { SimMode, SiteType, TimeOfDay, WeatherType } from '../../types';

interface EnvironmentSceneProps {
  mode: SimMode;
  cargoW: number;
  cargoD: number;
  cargoH: number;
  siteType: SiteType;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
}

const SITE_VISUALS: Record<
  SiteType,
  { ground: string; secondary: string; roughness: number }
> = {
  grass: { ground: '#4a703a', secondary: '#3c5d2f', roughness: 0.94 },
  gravel: { ground: '#92928a', secondary: '#7a7a72', roughness: 0.96 },
  dirt: { ground: '#735840', secondary: '#5e4632', roughness: 0.98 },
  wood_deck: { ground: '#8f653f', secondary: '#755030', roughness: 0.78 },
};

interface SkyTheme {
  zenith: string;
  mid: string;
  horizon: string;
  fog: string;
  sunColor: string;
  sunDiscColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  cloudColor: string;
  cloudOpacity: number;
}

const TIME_THEMES: Record<TimeOfDay, SkyTheme> = {
  morning: {
    zenith: '#3e7cc2',
    mid: '#8fc0ea',
    horizon: '#ffd9b0',
    fog: '#d9d5cc',
    sunColor: '#ffdfb3',
    sunDiscColor: '#fff1d1',
    sunIntensity: 1.65,
    sunPos: [16, 6.5, -14],
    ambientIntensity: 0.55,
    hemiSky: '#c7e3ff',
    hemiGround: '#546148',
    cloudColor: '#fff3e6',
    cloudOpacity: 0.72,
  },
  day: {
    zenith: '#1e6fd9',
    mid: '#6ab2f2',
    horizon: '#cde8ff',
    fog: '#c4e0f9',
    sunColor: '#fffaf0',
    sunDiscColor: '#fffde8',
    sunIntensity: 2.2,
    sunPos: [10, 18, -8],
    ambientIntensity: 0.68,
    hemiSky: '#dff0ff',
    hemiGround: '#5f6f52',
    cloudColor: '#ffffff',
    cloudOpacity: 0.85,
  },
  evening: {
    zenith: '#25315e',
    mid: '#a8534b',
    horizon: '#ff9b54',
    fog: '#c27955',
    sunColor: '#ff8e47',
    sunDiscColor: '#ffbd6e',
    sunIntensity: 1.45,
    sunPos: [-16, 4.2, -12],
    ambientIntensity: 0.42,
    hemiSky: '#f59564',
    hemiGround: '#3d3028',
    cloudColor: '#ffb58a',
    cloudOpacity: 0.75,
  },
  night: {
    zenith: '#050916',
    mid: '#0c162c',
    horizon: '#182844',
    fog: '#0d1629',
    sunColor: '#8eb2e0',
    sunDiscColor: '#e8f1ff',
    sunIntensity: 0.3,
    sunPos: [-12, 14, -14],
    ambientIntensity: 0.16,
    hemiSky: '#1f3154',
    hemiGround: '#0e141f',
    cloudColor: '#263552',
    cloudOpacity: 0.35,
  },
};

function getEffectiveSky(timeOfDay: TimeOfDay, weather: WeatherType): SkyTheme {
  const base = TIME_THEMES[timeOfDay];
  if (weather === 'sunny') return base;

  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';

  if (weather === 'cloudy') {
    if (isNight) {
      return {
        ...base,
        zenith: '#080c16',
        mid: '#121a2a',
        horizon: '#1c2638',
        fog: '#141c2b',
        sunIntensity: 0.16,
        ambientIntensity: 0.15,
        cloudColor: '#242e40',
        cloudOpacity: 0.78,
      };
    }
    return {
      ...base,
      zenith: isEvening ? '#454a5c' : '#6c7c8e',
      mid: isEvening ? '#7d6e73' : '#96a5b4',
      horizon: isEvening ? '#b89484' : '#bcc6cf',
      fog: isEvening ? '#9b877d' : '#a8b4bf',
      sunIntensity: base.sunIntensity * 0.52,
      ambientIntensity: base.ambientIntensity * 0.92,
      cloudColor: isEvening ? '#b8a098' : '#d5dce3',
      cloudOpacity: 0.9,
    };
  }

  // weather === 'rain'
  if (isNight) {
    return {
      ...base,
      zenith: '#05080f',
      mid: '#0c121e',
      horizon: '#161f2e',
      fog: '#0f1622',
      sunIntensity: 0.12,
      ambientIntensity: 0.14,
      cloudColor: '#1b2433',
      cloudOpacity: 0.88,
    };
  }
  return {
    ...base,
    zenith: isEvening ? '#303645' : '#465463',
    mid: isEvening ? '#52525c' : '#617080',
    horizon: isEvening ? '#73686a' : '#7b8996',
    fog: isEvening ? '#5c585c' : '#677582',
    sunIntensity: base.sunIntensity * 0.34,
    ambientIntensity: base.ambientIntensity * 0.78,
    cloudColor: '#697582',
    cloudOpacity: 0.94,
  };
}

/** Smooth vertical gradient sky dome with sun/moon glow */
function SkyDome({
  theme,
  weather,
  timeOfDay,
}: {
  theme: SkyTheme;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
}) {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(theme.zenith) },
        uMid: { value: new THREE.Color(theme.mid) },
        uHorizon: { value: new THREE.Color(theme.horizon) },
        uSunDir: {
          value: new THREE.Vector3(...theme.sunPos).normalize(),
        },
        uSunColor: { value: new THREE.Color(theme.sunDiscColor) },
        uSunStrength: {
          value: weather === 'sunny' ? (timeOfDay === 'night' ? 0.55 : 1.0) : 0.12,
        },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 16.0) * 0.42 * uSunStrength;
          float disc = smoothstep(0.9965, 0.9992, sunDot) * 1.1 * uSunStrength;
          col += uSunColor * (halo + disc);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [
    theme.zenith,
    theme.mid,
    theme.horizon,
    theme.sunPos,
    theme.sunDiscColor,
    weather,
    timeOfDay,
  ]);

  return (
    <mesh material={material} scale={[48, 48, 48]}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

/** Stylized soft drifting clouds */
function SkyClouds({
  color,
  opacity,
  dense,
}: {
  color: string;
  opacity: number;
  dense: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const base: [number, number, number, number][] = [
      [-14, 13, -18, 2.2],
      [6, 15, -22, 2.8],
      [18, 12.5, -12, 2.1],
      [-20, 14, -4, 2.4],
      [14, 14.5, 10, 2.5],
      [-8, 15.5, 16, 2.3],
    ];
    if (!dense) return base;
    return [
      ...base,
      [-4, 12, -12, 3.1],
      [10, 11.8, -6, 3.0],
      [-15, 12.2, 6, 2.9],
      [2, 12.5, 4, 3.2],
      [0, 13.2, -20, 3.4],
    ];
  }, [dense]);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.008;
    }
  });

  return (
    <group ref={groupRef}>
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[1.0, 12, 10]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[-0.95, -0.15, 0.2]} scale={[0.85, 0.65, 0.8]}>
            <sphereGeometry args={[1.0, 10, 8]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0.95, -0.18, -0.15]} scale={[0.8, 0.6, 0.85]}>
            <sphereGeometry args={[1.0, 10, 8]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function EnvironmentScene({
  mode,
  cargoW,
  cargoD,
  cargoH,
  siteType,
  weather,
  timeOfDay,
}: EnvironmentSceneProps) {
  if (mode === 'loading') {
    const w = cargoW / 100;
    const d = cargoD / 100;
    const h = cargoH / 100;

    return (
      <>
        {/* Direct children of scene via Fragment so R3F attaches background properly */}
        <color attach="background" args={['#141923']} />

        <group>
          <ambientLight intensity={0.75} />
          <directionalLight
            position={[3, 6, 4]}
            intensity={1.5}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-3, 3, -3]} intensity={0.45} />

          {/* Cargo floor mat */}
          <mesh position={[0, -0.015, 0]} receiveShadow>
            <boxGeometry args={[w, 0.03, d]} />
            <meshStandardMaterial color="#272d38" roughness={0.92} />
          </mesh>

          {/* Rear tailgate indicator (+Z) */}
          <mesh position={[0, 0.01, d / 2 + 0.04]}>
            <boxGeometry args={[w * 0.9, 0.02, 0.06]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.5} />
          </mesh>

          {/* Cargo bounding wireframe */}
          <mesh position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshBasicMaterial
              color="#4b6484"
              wireframe
              transparent
              opacity={0.45}
            />
          </mesh>

          {/* Cargo translucent walls */}
          <mesh position={[0, h / 2, -d / 2]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial
              color="#202a38"
              transparent
              opacity={0.35}
              side={THREE.DoubleSide}
            />
          </mesh>
          {[-w / 2, w / 2].map((x, idx) => (
            <mesh
              key={idx}
              position={[x, h / 2, 0]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <planeGeometry args={[d, h]} />
              <meshStandardMaterial
                color="#202a38"
                transparent
                opacity={0.18}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}

          {/* 10cm precision grid inside cargo bay */}
          <Grid
            position={[0, 0.002, 0]}
            args={[w, d]}
            cellSize={0.1}
            cellThickness={0.5}
            cellColor="#3b4759"
            sectionSize={0.5}
            sectionThickness={1}
            sectionColor="#5c7290"
            fadeDistance={8}
          />
        </group>
      </>
    );
  }

  // SETUP MODE
  const sky = getEffectiveSky(timeOfDay, weather);
  const site = SITE_VISUALS[siteType];

  return (
    <>
      {/* Attach directly to THREE.Scene (NOT inside <group>) */}
      <color attach="background" args={[sky.horizon]} />
      <fog
        attach="fog"
        args={[sky.fog, weather === 'rain' ? 12 : 18, weather === 'rain' ? 36 : 56]}
      />

      {/* Procedural Gradient Sky Dome + Sun/Moon Glow */}
      <SkyDome theme={sky} weather={weather} timeOfDay={timeOfDay} />

      {/* Stars on clear nights */}
      {timeOfDay === 'night' && weather === 'sunny' && (
        <Stars
          radius={36}
          depth={16}
          count={1600}
          factor={3.2}
          saturation={0.25}
          fade
        />
      )}

      {/* Drifting Clouds */}
      <SkyClouds
        color={sky.cloudColor}
        opacity={sky.cloudOpacity}
        dense={weather !== 'sunny'}
      />

      <group>
        <ambientLight intensity={sky.ambientIntensity} />
        <hemisphereLight
          args={[sky.hemiSky, sky.hemiGround, timeOfDay === 'night' ? 0.35 : 0.65]}
        />
        <directionalLight
          position={sky.sunPos}
          color={sky.sunColor}
          intensity={sky.sunIntensity}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
          shadow-bias={-0.0005}
        />

        {/* Surrounding landscape ground */}
        <mesh
          position={[0, -0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[80, 80]} />
          <meshStandardMaterial
            color={site.secondary}
            roughness={weather === 'rain' ? 0.42 : site.roughness}
            metalness={weather === 'rain' ? 0.12 : 0}
          />
        </mesh>

        {/* Main 10m x 10m Campsite Plot */}
        <mesh
          position={[0, 0, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[10, 10]} />
          <meshStandardMaterial
            color={site.ground}
            roughness={weather === 'rain' ? 0.35 : site.roughness}
            metalness={weather === 'rain' ? 0.14 : 0}
          />
        </mesh>

        {/* Wood deck plank seams if siteType === 'wood_deck' */}
        {siteType === 'wood_deck' && (
          <group position={[0, 0.004, 0]}>
            {Array.from({ length: 24 }).map((_, i) => {
              const z = -4.8 + i * 0.42;
              return (
                <mesh
                  key={i}
                  position={[0, 0, z]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <planeGeometry args={[10, 0.02]} />
                  <meshBasicMaterial color="#4e341e" transparent opacity={0.55} />
                </mesh>
              );
            })}
          </group>
        )}

        {/* 1m Campsite measurement grid */}
        <Grid
          position={[0, 0.006, 0]}
          args={[10, 10]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor={timeOfDay === 'night' ? '#243247' : '#ffffff'}
          sectionSize={1}
          sectionThickness={0.9}
          sectionColor={timeOfDay === 'night' ? '#364d6d' : '#f1f5f9'}
          fadeDistance={18}
          fadeStrength={1.5}
        />

        {/* Perimeter low-poly forest backdrop */}
        <PerimeterTrees isNight={timeOfDay === 'night'} />

        {/* Rain particle effect */}
        {weather === 'rain' && <RainEffect />}
      </group>
    </>
  );
}

function PerimeterTrees({ isNight }: { isNight: boolean }) {
  const trees = useMemo(
    () => [
      [-7.2, -6.8, 1.2],
      [-4.8, -7.8, 1.4],
      [-1.5, -8.2, 1.1],
      [2.8, -7.9, 1.35],
      [6.4, -7.2, 1.25],
      [7.8, -3.5, 1.15],
      [8.2, 1.2, 1.3],
      [-8.0, -2.6, 1.35],
      [-7.8, 2.5, 1.1],
    ],
    []
  );

  const foliageColor = isNight ? '#13241c' : '#2c4c34';
  const trunkColor = isNight ? '#1f1812' : '#4f3b2b';

  return (
    <group>
      {trees.map(([x, z, scale], idx) => (
        <group key={idx} position={[x, 0, z]} scale={scale}>
          <mesh position={[0, 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 1, 8]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.7, 0]} castShadow>
            <coneGeometry args={[0.95, 2.2, 7]} />
            <meshStandardMaterial color={foliageColor} roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.8, 0]} castShadow>
            <coneGeometry args={[0.72, 1.7, 7]} />
            <meshStandardMaterial color={foliageColor} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function RainEffect() {
  const count = 420;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 14,
        y: Math.random() * 9,
        z: (Math.random() - 0.5) * 14,
        speed: 9 + Math.random() * 5,
      })),
    []
  );

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      drop.y -= drop.speed * delta;
      if (drop.y < 0) {
        drop.y = 8.5 + Math.random() * 1.5;
      }
      dummy.position.set(drop.x, drop.y, drop.z);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.006, 0.006, 0.34, 4]} />
      <meshBasicMaterial color="#cbd5e1" transparent opacity={0.42} />
    </instancedMesh>
  );
}
