import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Grid, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type {
  LocationType,
  SimMode,
  SiteType,
  TimeOfDay,
  WeatherType,
} from '../../types';
import { getGroundTextures } from '../../utils/groundTextures';

interface EnvironmentSceneProps {
  mode: SimMode;
  cargoW: number;
  cargoD: number;
  cargoH: number;
  rearSeatW?: number;
  rearSeatD?: number;
  rearSeatH?: number;
  siteType: SiteType;
  locationType: LocationType;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  snowDepthCm: number;
}

interface SkyTheme {
  zenith: string;
  mid: string;
  horizon: string;
  sunGlowHorizon: string;
  fog: string;
  sunColor: string;
  sunDiscColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  cloudColor: string;
  cloudBottomColor: string;
  cloudOpacity: number;
  mountainNear: string;
  mountainFar: string;
  waterDeep: string;
  waterShallow: string;
}

const TIME_THEMES: Record<TimeOfDay, SkyTheme> = {
  morning: {
    zenith: '#2f6db8',
    mid: '#7fb7e8',
    horizon: '#ffe1bd',
    sunGlowHorizon: '#ffc285',
    fog: '#dcd7cf',
    sunColor: '#ffe0b5',
    sunDiscColor: '#fff5d8',
    sunIntensity: 1.75,
    sunPos: [22, 7.5, -18],
    ambientIntensity: 0.56,
    hemiSky: '#cfe7ff',
    hemiGround: '#546148',
    cloudColor: '#fff4e8',
    cloudBottomColor: '#e8c4b0',
    cloudOpacity: 0.72,
    mountainNear: '#476557',
    mountainFar: '#6e8ea8',
    waterDeep: '#2e6582',
    waterShallow: '#5d98ad',
  },
  day: {
    zenith: '#1660c7',
    mid: '#5eaaf0',
    horizon: '#d2ecff',
    sunGlowHorizon: '#edf6ff',
    fog: '#c9e3f9',
    sunColor: '#fffaf0',
    sunDiscColor: '#fffef0',
    sunIntensity: 2.25,
    sunPos: [14, 22, -10],
    ambientIntensity: 0.68,
    hemiSky: '#e0f1ff',
    hemiGround: '#5f6f52',
    cloudColor: '#ffffff',
    cloudBottomColor: '#d4e2f0',
    cloudOpacity: 0.82,
    mountainNear: '#3d6348',
    mountainFar: '#638ab0',
    waterDeep: '#1d698c',
    waterShallow: '#48a4bd',
  },
  evening: {
    zenith: '#1d2856',
    mid: '#8f4756',
    horizon: '#ff9652',
    sunGlowHorizon: '#ff6d3a',
    fog: '#c47a58',
    sunColor: '#ff8c44',
    sunDiscColor: '#ffd080',
    sunIntensity: 1.55,
    sunPos: [-22, 4.8, -16],
    ambientIntensity: 0.44,
    hemiSky: '#f79564',
    hemiGround: '#3d2f28',
    cloudColor: '#ffb98c',
    cloudBottomColor: '#7a4554',
    cloudOpacity: 0.78,
    mountainNear: '#3b2f38',
    mountainFar: '#6d4758',
    waterDeep: '#33344f',
    waterShallow: '#8f5b55',
  },
  night: {
    zenith: '#030712',
    mid: '#09142a',
    horizon: '#162845',
    sunGlowHorizon: '#1e355a',
    fog: '#0c1528',
    sunColor: '#9bc0ee',
    sunDiscColor: '#eef5ff',
    sunIntensity: 0.34,
    sunPos: [-16, 17, -18],
    ambientIntensity: 0.17,
    hemiSky: '#21355c',
    hemiGround: '#0e1420',
    cloudColor: '#253654',
    cloudBottomColor: '#121b2e',
    cloudOpacity: 0.38,
    mountainNear: '#101a28',
    mountainFar: '#162336',
    waterDeep: '#0c1a2e',
    waterShallow: '#1b314d',
  },
};

function getEffectiveSky(
  timeOfDay: TimeOfDay,
  weather: WeatherType,
  snowDepthCm: number
): SkyTheme {
  const base = TIME_THEMES[timeOfDay];
  const snowBoost = snowDepthCm > 0 ? Math.min(0.14, (snowDepthCm / 30) * 0.14) : 0;

  if (weather === 'sunny') {
    return {
      ...base,
      ambientIntensity: base.ambientIntensity + snowBoost,
      hemiGround: snowDepthCm > 8 ? (timeOfDay === 'night' ? '#233248' : '#b8c9db') : base.hemiGround,
    };
  }

  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';

  if (weather === 'cloudy') {
    if (isNight) {
      return {
        ...base,
        zenith: '#080c16',
        mid: '#121b2b',
        horizon: '#1d283b',
        sunGlowHorizon: '#1d283b',
        fog: '#141d2d',
        sunIntensity: 0.18,
        ambientIntensity: 0.16 + snowBoost * 0.6,
        cloudColor: '#263246',
        cloudBottomColor: '#151c29',
        cloudOpacity: 0.8,
      };
    }
    return {
      ...base,
      zenith: isEvening ? '#454a5c' : '#6b7e91',
      mid: isEvening ? '#7d6e73' : '#96a7b7',
      horizon: isEvening ? '#b89484' : '#c0cbd4',
      sunGlowHorizon: isEvening ? '#c49680' : '#c7d2db',
      fog: isEvening ? '#9c887e' : '#aebbc6',
      sunIntensity: base.sunIntensity * 0.52,
      ambientIntensity: base.ambientIntensity * 0.92 + snowBoost,
      cloudColor: isEvening ? '#bda39a' : '#dce2e8',
      cloudBottomColor: isEvening ? '#6f6266' : '#8e9ba8',
      cloudOpacity: 0.9,
    };
  }

  if (weather === 'snow') {
    if (isNight) {
      return {
        ...base,
        zenith: '#0b1220',
        mid: '#172336',
        horizon: '#24344c',
        sunGlowHorizon: '#283952',
        fog: '#1a273b',
        sunIntensity: 0.22,
        ambientIntensity: 0.24 + snowBoost,
        hemiSky: '#3b4e6e',
        hemiGround: '#2f3e52',
        cloudColor: '#36465e',
        cloudBottomColor: '#212c3d',
        cloudOpacity: 0.85,
      };
    }
    return {
      ...base,
      zenith: isEvening ? '#4b5063' : '#7b8c9e',
      mid: isEvening ? '#7e7985' : '#a8b7c6',
      horizon: isEvening ? '#b6a8ab' : '#d5dfe8',
      sunGlowHorizon: isEvening ? '#c0aeb0' : '#dde6ee',
      fog: isEvening ? '#9a9299' : '#c4d0dc',
      sunIntensity: base.sunIntensity * 0.45,
      ambientIntensity: base.ambientIntensity * 0.95 + 0.12,
      hemiSky: '#d4e0ec',
      hemiGround: '#c4d1de',
      cloudColor: '#e4ebf2',
      cloudBottomColor: '#98a6b5',
      cloudOpacity: 0.92,
    };
  }

  // weather === 'rain'
  if (isNight) {
    return {
      ...base,
      zenith: '#05080f',
      mid: '#0c121e',
      horizon: '#161f2e',
      sunGlowHorizon: '#161f2e',
      fog: '#0f1622',
      sunIntensity: 0.12,
      ambientIntensity: 0.14,
      cloudColor: '#1b2433',
      cloudBottomColor: '#0e141f',
      cloudOpacity: 0.9,
    };
  }
  return {
    ...base,
    zenith: isEvening ? '#303645' : '#465463',
    mid: isEvening ? '#52525c' : '#617080',
    horizon: isEvening ? '#73686a' : '#7b8996',
    sunGlowHorizon: isEvening ? '#7a6c6d' : '#82909c',
    fog: isEvening ? '#5c585c' : '#687683',
    sunIntensity: base.sunIntensity * 0.34,
    ambientIntensity: base.ambientIntensity * 0.78,
    cloudColor: '#6d7987',
    cloudBottomColor: '#444e59',
    cloudOpacity: 0.94,
  };
}

/** Atmospheric gradient Sky Dome with Rayleigh sun glow, Milky Way band, and Moon */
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
    const isNight = timeOfDay === 'night';
    const isClear = weather === 'sunny';
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(theme.zenith) },
        uMid: { value: new THREE.Color(theme.mid) },
        uHorizon: { value: new THREE.Color(theme.horizon) },
        uSunGlowHorizon: { value: new THREE.Color(theme.sunGlowHorizon) },
        uSunDir: {
          value: new THREE.Vector3(...theme.sunPos).normalize(),
        },
        uSunColor: { value: new THREE.Color(theme.sunDiscColor) },
        uSunStrength: {
          value: isClear ? (isNight ? 0.75 : 1.0) : weather === 'cloudy' ? 0.22 : 0.06,
        },
        uMilkyWayStrength: {
          value: isNight && isClear ? 1.0 : isNight && weather === 'cloudy' ? 0.18 : 0.0,
        },
        uIsNight: { value: isNight ? 1.0 : 0.0 },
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
        uniform vec3 uSunGlowHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        uniform float uMilkyWayStrength;
        uniform float uIsNight;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          vec3 sunDir = normalize(uSunDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Directional warm glow near sun azimuth at horizon
          float sunAzimuth = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
          vec3 horizCol = mix(uHorizon, uSunGlowHorizon, pow(sunAzimuth, 2.2) * 0.72);

          vec3 col = mix(horizCol, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.18, 0.82, h));

          // Milky Way luminous band on clear nights
          if (uMilkyWayStrength > 0.01 && dir.y > 0.02) {
            // Tilted galactic plane
            float planeDist = abs(dot(dir, normalize(vec3(0.52, -0.35, 0.78))));
            float band = exp(-planeDist * planeDist * 28.0);
            vec2 uv = dir.xz / (dir.y + 0.45) * 3.8;
            float n = noise2(uv) * 0.65 + noise2(uv * 2.4 + 4.1) * 0.35;
            float dustLane = smoothstep(0.02, 0.09, planeDist + (n - 0.5) * 0.06);
            vec3 mwColor = mix(vec3(0.22, 0.30, 0.52), vec3(0.55, 0.62, 0.82), n);
            col += mwColor * band * (0.32 + 0.42 * n) * (0.45 + 0.55 * dustLane) * smoothstep(0.02, 0.25, h) * uMilkyWayStrength;
          }

          // Sun or Moon optical halo & disc
          float sunDot = max(dot(dir, sunDir), 0.0);
          float wideGlow = pow(sunDot, 5.0) * (uIsNight > 0.5 ? 0.09 : 0.24) * uSunStrength;
          float tightHalo = pow(sunDot, 36.0) * (uIsNight > 0.5 ? 0.28 : 0.52) * uSunStrength;
          float discRadius = uIsNight > 0.5 ? 0.9986 : 0.9978;
          float disc = smoothstep(discRadius, discRadius + 0.001, sunDot) * 1.15 * uSunStrength;

          if (uIsNight > 0.5 && disc > 0.05) {
            // Subtle lunar maria shading on the Moon disc
            float maria = noise2(dir.xy * 45.0) * 0.24;
            col += uSunColor * (disc * (1.0 - maria) + tightHalo + wideGlow);
          } else {
            col += uSunColor * (disc + tightHalo + wideGlow);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [theme, weather, timeOfDay]);

  return (
    <mesh material={material} scale={[62, 62, 62]}>
      <sphereGeometry args={[1, 36, 28]} />
    </mesh>
  );
}

/** Layered drifting stylized clouds that pick up sunrise/sunset warmth */
function SkyClouds({
  color,
  bottomColor,
  opacity,
  dense,
}: {
  color: string;
  bottomColor: string;
  opacity: number;
  dense: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const base: [number, number, number, number][] = [
      [-18, 15.5, -24, 3.2],
      [7, 17, -28, 3.8],
      [23, 14.5, -16, 2.9],
      [-26, 16, -6, 3.3],
      [19, 16.5, 14, 3.5],
      [-11, 17.5, 22, 3.1],
      [2, 16, 26, 2.8],
    ];
    if (!dense) return base;
    return [
      ...base,
      [-6, 13.5, -14, 4.0],
      [12, 13.2, -8, 3.8],
      [-18, 13.8, 8, 3.7],
      [4, 14.0, 6, 4.1],
      [0, 14.6, -24, 4.4],
      [-14, 13.4, -20, 3.5],
    ];
  }, [dense]);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.006;
    }
  });

  return (
    <group ref={groupRef}>
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={[s, s * 0.36, s * 0.72]}>
          <mesh position={[0, 0.25, 0]}>
            <sphereGeometry args={[1.0, 12, 10]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[-1.05, 0.02, 0.15]} scale={[0.88, 0.75, 0.82]}>
            <sphereGeometry args={[1.0, 10, 8]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[1.05, -0.02, -0.1]} scale={[0.85, 0.72, 0.86]}>
            <sphereGeometry args={[1.0, 10, 8]} />
            <meshStandardMaterial
              color={color}
              roughness={1}
              transparent
              opacity={opacity}
            />
          </mesh>
          {/* Warm/shaded cloud belly */}
          <mesh position={[0, -0.22, 0]} scale={[1.45, 0.45, 0.9]}>
            <sphereGeometry args={[1.0, 10, 8]} />
            <meshStandardMaterial
              color={bottomColor}
              roughness={1}
              transparent
              opacity={opacity * 0.75}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 360-degree distant mountain ridge silhouettes blending naturally into horizon */
function MountainHorizon({
  nearColor,
  farColor,
  snowDepthCm,
  isNight,
}: {
  nearColor: string;
  farColor: string;
  snowDepthCm: number;
  isNight: boolean;
}) {
  const { nearGeom, farGeom, snowCapGeom } = useMemo(() => {
    const buildRidge = (
      radius: number,
      baseHeight: number,
      amp: number,
      seedOffset: number,
      segments = 96
    ) => {
      const positions: number[] = [];
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const hFn = (a: number) =>
          baseHeight +
          Math.sin(a * 3 + seedOffset) * amp * 0.55 +
          Math.sin(a * 7 - seedOffset * 1.4) * amp * 0.32 +
          Math.cos(a * 13 + seedOffset * 0.7) * amp * 0.16;

        const h0 = Math.max(0.8, hFn(a0));
        const h1 = Math.max(0.8, hFn(a1));

        const x0 = Math.cos(a0) * radius;
        const z0 = Math.sin(a0) * radius;
        const x1 = Math.cos(a1) * radius;
        const z1 = Math.sin(a1) * radius;

        // Quad facing inward
        positions.push(x0, -0.3, z0, x1, -0.3, z1, x1, h1, z1);
        positions.push(x0, -0.3, z0, x1, h1, z1, x0, h0, z0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.computeVertexNormals();
      return g;
    };

    // High snowy peak crown band on far mountains
    const buildSnowCrown = (radius: number, baseHeight: number, amp: number, seedOffset: number) => {
      const segments = 96;
      const positions: number[] = [];
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const hFn = (a: number) =>
          baseHeight +
          Math.sin(a * 3 + seedOffset) * amp * 0.55 +
          Math.sin(a * 7 - seedOffset * 1.4) * amp * 0.32 +
          Math.cos(a * 13 + seedOffset * 0.7) * amp * 0.16;

        const h0 = Math.max(0.8, hFn(a0));
        const h1 = Math.max(0.8, hFn(a1));
        const snowLine = baseHeight + amp * 0.15;
        if (h0 < snowLine && h1 < snowLine) continue;

        const b0 = Math.min(h0, snowLine);
        const b1 = Math.min(h1, snowLine);
        const r = radius - 0.12;
        const x0 = Math.cos(a0) * r;
        const z0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r;
        const z1 = Math.sin(a1) * r;

        positions.push(x0, b0, z0, x1, b1, z1, x1, h1, z1);
        positions.push(x0, b0, z0, x1, h1, z1, x0, h0, z0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.computeVertexNormals();
      return g;
    };

    return {
      nearGeom: buildRidge(31, 3.2, 2.8, 0.8),
      farGeom: buildRidge(43, 6.2, 5.2, 2.4),
      snowCapGeom: buildSnowCrown(43, 6.2, 5.2, 2.4),
    };
  }, []);

  const nearFinal = snowDepthCm >= 12 ? (isNight ? '#243448' : '#b8c8d8') : nearColor;
  const farFinal = snowDepthCm >= 16 ? (isNight ? '#2a3c52' : '#c6d6e6') : farColor;

  return (
    <group>
      <mesh geometry={farGeom}>
        <meshStandardMaterial color={farFinal} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {snowDepthCm > 0 && (
        <mesh geometry={snowCapGeom}>
          <meshStandardMaterial
            color={isNight ? '#586d88' : '#eef4fa'}
            roughness={0.95}
            transparent
            opacity={Math.min(0.92, 0.28 + (snowDepthCm / 15) * 0.64)}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      <mesh geometry={nearGeom}>
        <meshStandardMaterial color={nearFinal} roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Instanced multi-tier conifers & broadleaf trees with snow-capped foliage */
function ScenicTrees({
  locationType,
  isNight,
  snowDepthCm,
}: {
  locationType: LocationType;
  isNight: boolean;
  snowDepthCm: number;
}) {
  const { conifers, broadleafs, stumps } = useMemo(() => {
    const cList: { x: number; z: number; s: number; rot: number }[] = [];
    const bList: { x: number; z: number; s: number; rot: number }[] = [];
    const sList: { x: number; z: number; s: number; rot: number }[] = [];

    if (locationType === 'forest') {
      // Dense cozy forest ring surrounding the 10m x 10m clearing
      const ringSpecs = [
        { count: 22, rMin: 6.8, rMax: 10.5 },
        { count: 26, rMin: 11.2, rMax: 17.5 },
      ];
      let seed = 17;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (const ring of ringSpecs) {
        for (let i = 0; i < ring.count; i++) {
          const baseAng = (i / ring.count) * Math.PI * 2;
          // Leave a gentle viewing gap in the front-right so initial camera isn't blocked
          const deg = ((baseAng * 180) / Math.PI) % 360;
          if (ring.rMin < 10 && deg > 28 && deg < 82) continue;

          const ang = baseAng + (rand() - 0.5) * 0.22;
          const r = ring.rMin + rand() * (ring.rMax - ring.rMin);
          const x = Math.cos(ang) * r;
          const z = Math.sin(ang) * r;
          const s = 0.95 + rand() * 0.7;
          const rot = rand() * Math.PI * 2;
          if (rand() < 0.68) {
            cList.push({ x, z, s, rot });
          } else {
            bList.push({ x, z, s, rot });
          }
        }
      }
      // Rustic stumps & logs around forest edge
      sList.push(
        { x: -6.2, z: -3.2, s: 1.0, rot: 0.4 },
        { x: 6.1, z: -4.4, s: 0.85, rot: 1.8 },
        { x: -5.8, z: 3.9, s: 0.95, rot: 2.5 }
      );
    } else if (locationType === 'riverside') {
      // Keep right side (x = 5.5 .. 14.5) clear for the river! Trees on left/back and far riverbank
      const farBank: [number, number, number][] = [
        [15.8, -11, 1.35],
        [16.5, -7.2, 1.15],
        [15.5, -3.5, 1.45],
        [16.8, 0.4, 1.2],
        [16.0, 4.5, 1.3],
        [17.2, 8.8, 1.4],
        [19.5, -9, 1.5],
        [20.2, -2, 1.35],
        [19.8, 6, 1.45],
      ];
      farBank.forEach(([x, z, s], i) => {
        if (i % 3 === 0) bList.push({ x, z, s, rot: i * 1.1 });
        else cList.push({ x, z, s, rot: i * 0.7 });
      });
      const nearBack: [number, number, number][] = [
        [-8.5, -9.2, 1.25],
        [-4.2, -10.5, 1.4],
        [0.8, -9.8, 1.15],
        [-10.2, -4.5, 1.3],
        [-11.0, 1.2, 1.1],
        [-9.2, 6.8, 1.25],
      ];
      nearBack.forEach(([x, z, s], i) => {
        if (i % 2 === 0) bList.push({ x, z, s, rot: i * 0.9 });
        else cList.push({ x, z, s, rot: i * 1.3 });
      });
    } else {
      // meadow: wide open panoramic highland with a few picturesque distant clusters
      const scenic: [number, number, number, boolean][] = [
        [-12.5, -13.5, 1.4, true],
        [-9.5, -15.2, 1.2, false],
        [-15.0, -8.0, 1.35, false],
        [11.5, -14.2, 1.3, true],
        [14.8, -11.8, 1.15, true],
        [16.5, -5.5, 1.25, false],
        [-14.5, 4.5, 1.2, false],
        [1.5, -17.5, 1.3, true],
      ];
      scenic.forEach(([x, z, s, isConifer], i) => {
        if (isConifer) cList.push({ x, z, s, rot: i * 0.8 });
        else bList.push({ x, z, s, rot: i * 1.2 });
      });
    }

    return { conifers: cList, broadleafs: bList, stumps: sList };
  }, [locationType]);

  const trunkColor = isNight ? '#211913' : '#57402e';
  const coniferDark = isNight ? '#102219' : '#254830';
  const coniferLight = isNight ? '#152b20' : '#315c3c';
  const broadColor = isNight ? '#182c1e' : '#426f39';
  const broadLight = isNight ? '#1e3524' : '#568545';
  const snowColor = isNight ? '#7c92ad' : '#eef4fb';
  const snowFactor = Math.min(1, snowDepthCm / 12);

  return (
    <group>
      {/* Multi-tier Conifers */}
      {conifers.map((t, i) => (
        <group key={`c-${i}`} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, t.rot, 0]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.2, 1.4, 7]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          {/* 4 layered irregular foliage tiers */}
          {[
            { y: 1.75, r: 1.18, h: 1.55, col: coniferDark },
            { y: 2.65, r: 0.96, h: 1.45, col: coniferLight },
            { y: 3.45, r: 0.72, h: 1.3, col: coniferDark },
            { y: 4.15, r: 0.46, h: 1.05, col: coniferLight },
          ].map((tier, idx) => (
            <group key={idx} position={[0, tier.y, 0]} rotation={[0, idx * 0.7, 0]}>
              <mesh castShadow receiveShadow>
                <coneGeometry args={[tier.r, tier.h, 7]} />
                <meshStandardMaterial color={tier.col} roughness={0.9} />
              </mesh>
              {snowFactor > 0.05 && (
                <mesh position={[0, tier.h * 0.16, 0]}>
                  <coneGeometry
                    args={[tier.r * (0.72 + snowFactor * 0.24), tier.h * 0.62, 7]}
                  />
                  <meshStandardMaterial
                    color={snowColor}
                    roughness={0.85}
                    transparent
                    opacity={Math.min(0.95, snowFactor * 1.1)}
                  />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}

      {/* Clustered Broadleaf Trees */}
      {broadleafs.map((t, i) => (
        <group key={`b-${i}`} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, t.rot, 0]}>
          <mesh position={[0, 1.15, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.22, 2.3, 8]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          <mesh position={[0, 2.7, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[1.15, 1]} />
            <meshStandardMaterial color={broadColor} roughness={0.9} />
          </mesh>
          <mesh position={[-0.72, 2.35, 0.35]} castShadow>
            <dodecahedronGeometry args={[0.78, 1]} />
            <meshStandardMaterial color={broadLight} roughness={0.9} />
          </mesh>
          <mesh position={[0.75, 2.45, -0.3]} castShadow>
            <dodecahedronGeometry args={[0.82, 1]} />
            <meshStandardMaterial color={broadColor} roughness={0.9} />
          </mesh>
          {snowFactor > 0.05 && (
            <mesh position={[0, 3.35, 0]} scale={[1.05, 0.48, 1.05]}>
              <dodecahedronGeometry args={[0.92, 1]} />
              <meshStandardMaterial
                color={snowColor}
                roughness={0.85}
                transparent
                opacity={Math.min(0.94, snowFactor * 1.05)}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Forest stumps & fallen logs */}
      {stumps.map((st, i) => (
        <group key={`st-${i}`} position={[st.x, 0, st.z]} rotation={[0, st.rot, 0]} scale={st.s}>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.3, 0.44, 10]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          <mesh position={[0.9, 0.14, 0.3]} rotation={[0, 0.4, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.13, 0.16, 1.6, 8]} />
            <meshStandardMaterial color={trunkColor} roughness={0.95} />
          </mesh>
          {snowFactor > 0.05 && (
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.24, 0.25, 0.05, 10]} />
              <meshStandardMaterial
                color={snowColor}
                roughness={0.85}
                transparent
                opacity={Math.min(0.95, snowFactor)}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/** Swaying 3D grass blades around the site perimeter (InstancedMesh for 60fps!) */
function SwayingGrass({
  locationType,
  isNight,
  snowDepthCm,
}: {
  locationType: LocationType;
  isNight: boolean;
  snowDepthCm: number;
}) {
  const count = locationType === 'meadow' ? 520 : 260;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const blades = useMemo(() => {
    let seed = 421;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const arr: { x: number; z: number; h: number; rot: number; phase: number }[] = [];
    for (let i = 0; i < count; i++) {
      // Place grass outside the inner 10m x 10m tent site (so it frames the plot naturally)
      let x = (rand() - 0.5) * 26;
      let z = (rand() - 0.5) * 26;
      if (Math.abs(x) < 5.15 && Math.abs(z) < 5.15) {
        if (rand() > 0.5) x = (x >= 0 ? 1 : -1) * (5.2 + rand() * 5.5);
        else z = (z >= 0 ? 1 : -1) * (5.2 + rand() * 5.5);
      }
      // Keep river clear in riverside location
      if (locationType === 'riverside' && x > 5.4 && x < 15.2) {
        x = -5.5 - rand() * 7;
      }
      arr.push({
        x,
        z,
        h: 0.16 + rand() * 0.24,
        rot: rand() * Math.PI * 2,
        phase: rand() * Math.PI * 2,
      });
    }
    return arr;
  }, [count, locationType]);

  // Buried under deep snow
  const visibleScale = Math.max(0, 1 - snowDepthCm / 16);

  useFrame(({ clock }) => {
    if (!meshRef.current || visibleScale <= 0.02) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < blades.length; i++) {
      const b = blades[i];
      const sway = Math.sin(t * 1.7 + b.phase) * 0.14;
      dummy.position.set(b.x, (b.h * visibleScale) / 2, b.z);
      dummy.rotation.set(sway, b.rot, sway * 0.5);
      dummy.scale.set(1, b.h * visibleScale, 1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (visibleScale <= 0.02) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, blades.length]}>
      <coneGeometry args={[0.045, 1, 3]} />
      <meshStandardMaterial
        color={isNight ? '#1b311d' : '#5b8a42'}
        roughness={0.92}
      />
    </instancedMesh>
  );
}

/** Animated Flowing River + Shoreline Cobblestones for Riverside Location */
function AnimatedRiver({
  theme,
  snowDepthCm,
  isNight,
}: {
  theme: SkyTheme;
  snowDepthCm: number;
  isNight: boolean;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const waterMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(theme.waterDeep) },
        uShallowColor: { value: new THREE.Color(theme.waterShallow) },
        uSkyReflect: { value: new THREE.Color(theme.horizon) },
        uSunColor: { value: new THREE.Color(theme.sunDiscColor) },
        uSunIntensity: { value: theme.sunIntensity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyReflect;
        uniform vec3 uSunColor;
        uniform float uSunIntensity;
        varying vec2 vUv;

        void main() {
          // Flowing multi-frequency ripples along river length (vUv.y)
          float flow = uTime * 0.55;
          float wave1 = sin(vUv.y * 42.0 - flow * 3.2 + sin(vUv.x * 10.0) * 1.4);
          float wave2 = cos(vUv.y * 27.0 - flow * 2.1 - vUv.x * 16.0);
          float ripple = (wave1 * 0.5 + wave2 * 0.5) * 0.5 + 0.5;

          // Shallow bank edges, deeper middle channel
          float edgeDist = min(vUv.x, 1.0 - vUv.x);
          float depth = smoothstep(0.0, 0.28, edgeDist);

          vec3 col = mix(uShallowColor, uDeepColor, depth);
          col = mix(col, uSkyReflect, 0.22 + ripple * 0.14);

          // Sparkling sunlight / moonlight glints
          float glint = pow(ripple, 7.0) * clamp(uSunIntensity * 0.48, 0.14, 0.85);
          col += uSunColor * glint;

          // Gentle white foam along shallow shore
          float foam = smoothstep(0.08, 0.0, edgeDist + (ripple - 0.5) * 0.03) * 0.42;
          col = mix(col, vec3(0.92, 0.96, 1.0), foam);

          gl_FragColor = vec4(col, 0.92);
        }
      `,
    });
  }, [theme]);

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta;
    }
  });

  // Smooth cobblestone rocks along near & far riverbanks
  const cobbles = useMemo(() => {
    let seed = 883;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const stones: { x: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
    for (let i = 0; i < 85; i++) {
      const nearSide = i < 55;
      const x = nearSide ? 5.3 + rand() * 1.45 : 13.8 + rand() * 1.5;
      const z = (rand() - 0.5) * 34;
      const s = 0.14 + rand() * 0.34;
      stones.push({
        x,
        z,
        sx: s * (0.9 + rand() * 0.5),
        sy: s * (0.45 + rand() * 0.3),
        sz: s * (0.85 + rand() * 0.45),
        rot: rand() * Math.PI,
      });
    }
    return stones;
  }, []);

  const stoneMeshRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!stoneMeshRef.current) return;
    const dummy = new THREE.Object3D();
    cobbles.forEach((c, idx) => {
      dummy.position.set(c.x, c.sy * 0.42, c.z);
      dummy.rotation.set(0, c.rot, 0);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.updateMatrix();
      stoneMeshRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    stoneMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [cobbles]);

  return (
    <group>
      {/* Riverbed gravel bank */}
      <mesh position={[10.2, -0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10.2, 64]} />
        <meshStandardMaterial
          color={snowDepthCm > 10 ? (isNight ? '#445468' : '#d8e3ee') : isNight ? '#262b30' : '#7b786f'}
          roughness={0.95}
        />
      </mesh>

      {/* Animated Flowing Water Surface */}
      <mesh position={[10.2, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.4, 64, 1, 1]} />
        <primitive ref={matRef} object={waterMaterial} attach="material" />
      </mesh>

      {/* Riverbank cobble stones */}
      <instancedMesh
        ref={stoneMeshRef}
        args={[undefined, undefined, cobbles.length]}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          color={
            snowDepthCm >= 10
              ? isNight
                ? '#6a7c92'
                : '#cfd9e3'
              : isNight
                ? '#363c42'
                : '#8b8982'
          }
          roughness={0.88}
        />
      </instancedMesh>
    </group>
  );
}

/** Subtle wooden corner posts framing the 10m x 10m campsite plot */
function SiteCornerPosts({ snowDepthCm }: { snowDepthCm: number }) {
  const corners: [number, number][] = [
    [-5, -5],
    [5, -5],
    [-5, 5],
    [5, 5],
  ];
  return (
    <group>
      {corners.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.045, 0.44, 8]} />
            <meshStandardMaterial color="#5b432e" roughness={0.92} />
          </mesh>
          {snowDepthCm > 2 && (
            <mesh position={[0, 0.45, 0]}>
              <sphereGeometry args={[0.048, 8, 6]} />
              <meshStandardMaterial color="#eef4fb" roughness={0.85} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/** Soft drifted snow mounds around outer site edge when snowDepthCm > 0 */
function SnowPerimeterDrifts({
  snowDepthCm,
  isNight,
}: {
  snowDepthCm: number;
  isNight: boolean;
}) {
  const drifts = useMemo(
    () => [
      [-6.8, -6.2, 2.4, 1.6],
      [-2.2, -6.9, 2.8, 1.5],
      [3.4, -6.5, 2.2, 1.8],
      [-7.1, 0.8, 1.9, 2.6],
      [-6.4, 5.8, 2.5, 1.7],
      [6.5, 5.2, 2.1, 1.9],
    ],
    []
  );

  if (snowDepthCm < 4) return null;
  const heightM = Math.min(0.45, (snowDepthCm / 30) * 0.42);

  return (
    <group>
      {drifts.map(([x, z, sx, sz], i) => (
        <mesh
          key={i}
          position={[x, heightM * 0.22, z]}
          scale={[sx, heightM, sz]}
          receiveShadow
        >
          <sphereGeometry args={[1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial
            color={isNight ? '#6e829c' : '#eef4fa'}
            roughness={0.88}
          />
        </mesh>
      ))}
    </group>
  );
}

function RainEffect() {
  const count = 450;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 16,
        y: Math.random() * 9.5,
        z: (Math.random() - 0.5) * 16,
        speed: 9.5 + Math.random() * 5,
      })),
    []
  );

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      drop.y -= drop.speed * delta;
      if (drop.y < 0) drop.y = 8.8 + Math.random() * 1.5;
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

/** Gentle drifting snowflakes with sinusoidal horizontal flutter */
function SnowEffect() {
  const count = 520;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 18,
        y: Math.random() * 10,
        z: (Math.random() - 0.5) * 18,
        speed: 0.75 + Math.random() * 0.9,
        swayAmp: 0.3 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        scale: 0.02 + Math.random() * 0.025,
      })),
    []
  );

  useFrame(({ clock }, delta) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      f.y -= f.speed * delta;
      if (f.y < 0.02) f.y = 9.5 + Math.random() * 1.5;
      const sx = f.x + Math.sin(t * 0.9 + f.phase) * f.swayAmp;
      const sz = f.z + Math.cos(t * 0.75 + f.phase) * f.swayAmp * 0.7;
      dummy.position.set(sx, f.y, sz);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#f8fbff" transparent opacity={0.86} />
    </instancedMesh>
  );
}

export function EnvironmentScene({
  mode,
  cargoW,
  cargoD,
  cargoH,
  rearSeatW = 126,
  rearSeatD = 78,
  rearSeatH = 92,
  siteType,
  locationType,
  weather,
  timeOfDay,
  snowDepthCm,
}: EnvironmentSceneProps) {
  // Procedural tactile ground textures for Setup mode
  const siteTextures = useMemo(
    () =>
      mode === 'setup' ? getGroundTextures(siteType, snowDepthCm, 5) : null,
    [mode, siteType, snowDepthCm]
  );

  const outerGroundType: SiteType =
    locationType === 'forest' && siteType === 'wood_deck'
      ? 'dirt'
      : locationType === 'riverside'
        ? 'gravel'
        : 'grass';

  const outerTextures = useMemo(
    () =>
      mode === 'setup'
        ? getGroundTextures(outerGroundType, snowDepthCm, 26)
        : null,
    [mode, outerGroundType, snowDepthCm]
  );

  if (mode === 'loading') {
    const w = cargoW / 100;
    const d = cargoD / 100;
    const h = cargoH / 100;
    const rw = rearSeatW / 100;
    const rd = rearSeatD / 100;
    const rh = rearSeatH / 100;
    const rearCenterZ = -d / 2 - rd / 2;

    return (
      <>
        <color attach="background" args={['#141923']} />

        <group>
          <ambientLight intensity={0.78} />
          <directionalLight
            position={[3.5, 6.5, 4.5]}
            intensity={1.55}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-3.5}
            shadow-camera-right={3.5}
            shadow-camera-top={3.5}
            shadow-camera-bottom={-3.5}
          />
          <directionalLight position={[-3, 3, -3]} intensity={0.48} />

          {/* ==========================================================
              Zone 3: Outside Car Staging Ground (4.6m × 4.6m)
             ========================================================== */}
          <mesh position={[0, -0.024, 0]} receiveShadow>
            <boxGeometry args={[4.6, 0.02, 4.6]} />
            <meshStandardMaterial color="#1a202b" roughness={0.95} />
          </mesh>
          <Grid
            position={[0, -0.012, 0]}
            args={[4.6, 4.6]}
            cellSize={0.25}
            cellThickness={0.4}
            cellColor="#252f3f"
            sectionSize={1.0}
            sectionThickness={0.8}
            sectionColor="#334155"
            fadeDistance={10}
          />
          {/* Subtle staging area border frame (車外検討エリア) */}
          <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[2.18, 2.22, 4]} />
            <meshBasicMaterial color="#475569" transparent opacity={0.25} />
          </mesh>

          {/* ==========================================================
              Zone 1: Trunk / Luggage Cargo Bay (ラゲッジ荷室)
             ========================================================== */}
          <mesh position={[0, -0.008, 0]} receiveShadow>
            <boxGeometry args={[w, 0.02, d]} />
            <meshStandardMaterial color="#273140" roughness={0.9} />
          </mesh>

          {/* Rear tailgate bumper threshold bar (+Z = Rear opening) */}
          <mesh position={[0, 0.012, d / 2 + 0.035]}>
            <boxGeometry args={[w * 0.96, 0.024, 0.06]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.45} />
          </mesh>

          {/* Trunk wireframe bounds */}
          <mesh position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshBasicMaterial
              color="#38bdf8"
              wireframe
              transparent
              opacity={0.45}
            />
          </mesh>

          {/* Trunk side walls */}
          {[-w / 2, w / 2].map((x, idx) => (
            <mesh
              key={`trunk-wall-${idx}`}
              position={[x, h / 2, 0]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <planeGeometry args={[d, h]} />
              <meshStandardMaterial
                color="#1f2d3f"
                transparent
                opacity={0.16}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}

          <Grid
            position={[0, 0.004, 0]}
            args={[w, d]}
            cellSize={0.1}
            cellThickness={0.5}
            cellColor="#3b4d63"
            sectionSize={0.5}
            sectionThickness={1}
            sectionColor="#60a5fa"
            fadeDistance={8}
          />

          {/* ==========================================================
              Zone 2: Rear Seat Cargo Area (後部座席エリア)
             ========================================================== */}
          <mesh position={[0, -0.008, rearCenterZ]} receiveShadow>
            <boxGeometry args={[rw, 0.02, rd]} />
            <meshStandardMaterial color="#312b26" roughness={0.92} />
          </mesh>

          {/* Divider strip between Trunk and Rear Seat */}
          <mesh position={[0, 0.01, -d / 2]}>
            <boxGeometry args={[Math.max(w, rw), 0.02, 0.03]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.5} />
          </mesh>

          {/* Rear Seat wireframe bounds */}
          <mesh position={[0, rh / 2, rearCenterZ]}>
            <boxGeometry args={[rw, rh, rd]} />
            <meshBasicMaterial
              color="#f59e0b"
              wireframe
              transparent
              opacity={0.38}
            />
          </mesh>

          {/* Rear Seat subtle side walls */}
          {[-rw / 2, rw / 2].map((x, idx) => (
            <mesh
              key={`rear-wall-${idx}`}
              position={[x, rh / 2, rearCenterZ]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <planeGeometry args={[rd, rh]} />
              <meshStandardMaterial
                color="#3b2f22"
                transparent
                opacity={0.14}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}

          {/* Ghosted Front Seat Backrests ahead of Rear Seat (-Z = Front of Car) */}
          {[-rw * 0.26, rw * 0.26].map((sx, idx) => (
            <group
              key={`front-seat-${idx}`}
              position={[sx, 0, -d / 2 - rd - 0.14]}
            >
              <mesh position={[0, 0.36, 0]}>
                <boxGeometry args={[0.44, 0.62, 0.12]} />
                <meshStandardMaterial
                  color="#334155"
                  transparent
                  opacity={0.35}
                  roughness={0.85}
                />
              </mesh>
              <mesh position={[0, 0.78, 0.01]}>
                <boxGeometry args={[0.22, 0.18, 0.1]} />
                <meshStandardMaterial
                  color="#475569"
                  transparent
                  opacity={0.38}
                  roughness={0.8}
                />
              </mesh>
            </group>
          ))}

          <Grid
            position={[0, 0.004, rearCenterZ]}
            args={[rw, rd]}
            cellSize={0.1}
            cellThickness={0.45}
            cellColor="#5c4b32"
            sectionSize={0.5}
            sectionThickness={0.9}
            sectionColor="#f59e0b"
            fadeDistance={8}
          />
        </group>
      </>
    );
  }

  // SETUP MODE (CAMPSITE)
  const sky = getEffectiveSky(timeOfDay, weather, snowDepthCm);
  const isNight = timeOfDay === 'night';
  const bumpScale =
    snowDepthCm >= 12
      ? 0.022
      : siteType === 'gravel' || siteType === 'wood_chip'
        ? 0.05
        : siteType === 'wood_deck'
          ? 0.038
          : 0.028;

  const groundRoughness =
    weather === 'rain'
      ? 0.34
      : snowDepthCm >= 10
        ? 0.72
        : siteType === 'wood_deck'
          ? 0.76
          : 0.94;

  return (
    <>
      <color attach="background" args={[sky.horizon]} />
      <fog
        attach="fog"
        args={[
          sky.fog,
          weather === 'rain' || weather === 'snow' ? 14 : 22,
          weather === 'rain' || weather === 'snow' ? 44 : 74,
        ]}
      />

      {/* Atmospheric Sky Dome + Sun / Moon / Milky Way */}
      <SkyDome theme={sky} weather={weather} timeOfDay={timeOfDay} />

      {/* Crisp Starfield on Clear Nights */}
      {isNight && (weather === 'sunny' || weather === 'cloudy') && (
        <Stars
          radius={44}
          depth={18}
          count={weather === 'sunny' ? 2200 : 450}
          factor={3.4}
          saturation={0.28}
          fade
        />
      )}

      {/* Drifting Layered Clouds */}
      <SkyClouds
        color={sky.cloudColor}
        bottomColor={sky.cloudBottomColor}
        opacity={sky.cloudOpacity}
        dense={weather !== 'sunny'}
      />

      <group>
        <ambientLight intensity={sky.ambientIntensity} />
        <hemisphereLight
          args={[sky.hemiSky, sky.hemiGround, isNight ? 0.36 : 0.68]}
        />
        <directionalLight
          position={sky.sunPos}
          color={sky.sunColor}
          intensity={sky.sunIntensity}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-bias={-0.0005}
        />

        {/* 360-degree Distant Mountain Silhouette */}
        <MountainHorizon
          nearColor={sky.mountainNear}
          farColor={sky.mountainFar}
          snowDepthCm={snowDepthCm}
          isNight={isNight}
        />

        {/* Surrounding Landscape Terrain */}
        <mesh
          position={[0, -0.025, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[90, 90]} />
          <meshStandardMaterial
            map={outerTextures?.map}
            bumpMap={outerTextures?.bumpMap}
            bumpScale={0.03}
            roughness={groundRoughness}
            metalness={weather === 'rain' ? 0.1 : 0}
          />
        </mesh>

        {/* Main 10m x 10m Campsite Plot with Tactile Procedural Texture */}
        <mesh
          position={[0, 0, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[10, 10]} />
          <meshStandardMaterial
            map={siteTextures?.map}
            bumpMap={siteTextures?.bumpMap}
            bumpScale={bumpScale}
            roughness={groundRoughness}
            metalness={weather === 'rain' ? 0.14 : snowDepthCm >= 10 ? 0.04 : 0}
          />
        </mesh>

        {/* Subtle 1m Campsite measurement grid */}
        <Grid
          position={[0, 0.006, 0]}
          args={[10, 10]}
          cellSize={0.5}
          cellThickness={0.35}
          cellColor={isNight ? '#243247' : snowDepthCm >= 10 ? '#9ab0c8' : '#e2e8f0'}
          sectionSize={1}
          sectionThickness={0.7}
          sectionColor={isNight ? '#364d6d' : snowDepthCm >= 10 ? '#7c96b2' : '#f8fafc'}
          fadeDistance={16}
          fadeStrength={1.6}
        />

        {/* Wooden Corner Boundary Posts */}
        <SiteCornerPosts snowDepthCm={snowDepthCm} />

        {/* Location-Specific Scenery */}
        <ScenicTrees
          locationType={locationType}
          isNight={isNight}
          snowDepthCm={snowDepthCm}
        />

        {(locationType === 'meadow' || locationType === 'forest') && (
          <SwayingGrass
            locationType={locationType}
            isNight={isNight}
            snowDepthCm={snowDepthCm}
          />
        )}

        {locationType === 'riverside' && (
          <AnimatedRiver
            theme={sky}
            snowDepthCm={snowDepthCm}
            isNight={isNight}
          />
        )}

        {/* Volumetric Snow Drifts around site perimeter */}
        <SnowPerimeterDrifts snowDepthCm={snowDepthCm} isNight={isNight} />

        {/* Precipitation Effects */}
        {weather === 'rain' && <RainEffect />}
        {weather === 'snow' && <SnowEffect />}
      </group>
    </>
  );
}
