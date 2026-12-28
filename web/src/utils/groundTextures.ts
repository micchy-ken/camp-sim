import * as THREE from 'three';
import type { SiteType } from '../types';

export interface GroundTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, GroundTexturePair>();

/** Deterministic fast PRNG for seamless repeatable natural textures */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw callback tiled across 3x3 wrap offsets near edges for seamless tiling */
function drawWrapped(
  size: number,
  x: number,
  y: number,
  margin: number,
  fn: (ox: number, oy: number) => void
) {
  const xs = [0];
  const ys = [0];
  if (x < margin) xs.push(size);
  if (x > size - margin) xs.push(-size);
  if (y < margin) ys.push(size);
  if (y > size - margin) ys.push(-size);
  for (const ox of xs) {
    for (const oy of ys) {
      fn(x + ox, y + oy);
    }
  }
}

function drawBaseGround(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D,
  siteType: SiteType,
  size: number
) {
  const rand = mulberry32(
    siteType === 'grass'
      ? 101
      : siteType === 'gravel'
        ? 202
        : siteType === 'wood_chip'
          ? 303
          : siteType === 'dirt'
            ? 404
            : 505
  );

  // Neutral mid-gray bump baseline
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  if (siteType === 'grass') {
    ctx.fillStyle = '#476e37';
    ctx.fillRect(0, 0, size, size);

    // Soft organic meadow patches
    for (let i = 0; i < 120; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 18 + rand() * 44;
      const shades = ['#3e632f', '#527c3e', '#5d8643', '#436834', '#638042'];
      const shade = shades[Math.floor(rand() * shades.length)];
      drawWrapped(size, x, y, r, (wx, wy) => {
        ctx.fillStyle = shade;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;

    // Fine grass blades + micro relief
    const bladeColors = ['#355827', '#4e7a3a', '#649246', '#769f50', '#849851'];
    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 4 + rand() * 9;
      const ang = (rand() - 0.5) * 1.4 - Math.PI / 2;
      const col = bladeColors[Math.floor(rand() * bladeColors.length)];
      const bumpVal = Math.floor(110 + rand() * 115);

      ctx.strokeStyle = col;
      ctx.lineWidth = 1 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();

      bctx.strokeStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bctx.lineWidth = 1.2;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bctx.stroke();
    }
  } else if (siteType === 'gravel') {
    ctx.fillStyle = '#717069';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, 0, size, size);

    const stoneColors = [
      '#9d9b92',
      '#87857c',
      '#b2afa6',
      '#73726c',
      '#a89e8e',
      '#61605b',
      '#c2beb4',
    ];

    for (let i = 0; i < 1650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 2.8 + rand() * 6.2;
      const ry = 2.2 + rand() * 4.8;
      const rot = rand() * Math.PI;
      const col = stoneColors[Math.floor(rand() * stoneColors.length)];
      const bumpBright = Math.floor(145 + rand() * 100);

      drawWrapped(size, x, y, rx + 2, (wx, wy) => {
        // Subtle crevice shadow
        ctx.save();
        ctx.translate(wx + 1, wy + 1.2);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(28,27,25,0.42)';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Pebble body
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Small specular edge
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.22, -ry * 0.22, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Pebble bump height
        bctx.save();
        bctx.translate(wx, wy);
        bctx.rotate(rot);
        bctx.fillStyle = `rgb(${bumpBright},${bumpBright},${bumpBright})`;
        bctx.beginPath();
        bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.restore();
      });
    }
  } else if (siteType === 'wood_chip') {
    // Rich cedar/bark wood-chip campsite surface
    ctx.fillStyle = '#5a3d27';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#3c3c3c';
    bctx.fillRect(0, 0, size, size);

    const chipColors = [
      '#9c6b42',
      '#b58052',
      '#845532',
      '#c89666',
      '#72492b',
      '#a87447',
      '#d1a374',
      '#664026',
    ];

    for (let i = 0; i < 1350; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const cw = 8 + rand() * 15;
      const ch = 3.2 + rand() * 5.8;
      const rot = rand() * Math.PI;
      const col = chipColors[Math.floor(rand() * chipColors.length)];
      const bumpBright = Math.floor(135 + rand() * 105);

      drawWrapped(size, x, y, cw, (wx, wy) => {
        // Chip shadow
        ctx.save();
        ctx.translate(wx + 1.2, wy + 1.4);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(25,15,8,0.45)';
        ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
        ctx.restore();

        // Splintered chip body
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-cw * 0.5, -ch * 0.38);
        ctx.lineTo(cw * 0.45, -ch * 0.5);
        ctx.lineTo(cw * 0.52, ch * 0.35);
        ctx.lineTo(-cw * 0.44, ch * 0.48);
        ctx.closePath();
        ctx.fill();

        // Wood grain streak
        ctx.strokeStyle = 'rgba(42,24,12,0.28)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-cw * 0.4, 0);
        ctx.lineTo(cw * 0.4, 0);
        ctx.stroke();
        ctx.restore();

        // Chip bump
        bctx.save();
        bctx.translate(wx, wy);
        bctx.rotate(rot);
        bctx.fillStyle = `rgb(${bumpBright},${bumpBright},${bumpBright})`;
        bctx.fillRect(-cw / 2, -ch / 2, cw, ch);
        bctx.restore();
      });
    }
  } else if (siteType === 'dirt') {
    ctx.fillStyle = '#6e523a';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 38;
      const shades = ['#5d4430', '#7a5d43', '#674c35', '#82654b'];
      drawWrapped(size, x, y, r, (wx, wy) => {
        ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;

    // Fine grit & dry twigs
    for (let i = 0; i < 2200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 2.2;
      const isDark = rand() > 0.5;
      ctx.fillStyle = isDark ? 'rgba(42,29,19,0.45)' : 'rgba(165,134,102,0.38)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bv = isDark ? 85 : 165;
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, r * 1.4, r * 1.4);
    }
  } else {
    // wood_deck
    const plankCount = 8;
    const plankH = size / plankCount;
    const tones = ['#936741', '#8a5f3b', '#9d714a', '#835a38', '#986c45'];

    for (let row = 0; row < plankCount; row++) {
      const y0 = row * plankH;
      const base = tones[row % tones.length];
      ctx.fillStyle = base;
      ctx.fillRect(0, y0, size, plankH - 3);
      bctx.fillStyle = '#b8b8b8';
      bctx.fillRect(0, y0, size, plankH - 3);

      // Wood grain lines
      for (let g = 0; g < 26; g++) {
        const gy = y0 + 2 + rand() * (plankH - 6);
        ctx.strokeStyle =
          rand() > 0.5 ? 'rgba(65,40,20,0.22)' : 'rgba(215,175,130,0.16)';
        ctx.lineWidth = 0.8 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(
          size * 0.33,
          gy + (rand() - 0.5) * 3,
          size * 0.66,
          gy + (rand() - 0.5) * 3,
          size,
          gy
        );
        ctx.stroke();
      }

      // Plank seam gap
      ctx.fillStyle = '#362314';
      ctx.fillRect(0, y0 + plankH - 3, size, 3);
      bctx.fillStyle = '#181818';
      bctx.fillRect(0, y0 + plankH - 3, size, 3);

      // Cross joint + nail dots
      const jointX = ((row * 173 + 90) % (size - 40)) + 20;
      ctx.fillStyle = '#3b2616';
      ctx.fillRect(jointX, y0, 2, plankH - 3);
      bctx.fillStyle = '#202020';
      bctx.fillRect(jointX, y0, 2, plankH - 3);
    }
  }
}

function overlaySnow(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D,
  snowDepthCm: number,
  size: number
) {
  if (snowDepthCm <= 0) return;

  const rand = mulberry32(9901);
  // Coverage ramps cleanly: 1cm -> patchy dusting, 8cm -> mostly white, 15cm+ -> deep snowfield
  const coverage = Math.min(1, snowDepthCm / 12);

  if (coverage < 0.98) {
    // Organic patchy snow drifts letting ground peek through
    const patchCount = Math.floor(80 + coverage * 360);
    for (let i = 0; i < patchCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = (10 + rand() * 34) * (0.45 + coverage * 0.85);
      drawWrapped(size, x, y, r, (wx, wy) => {
        const grad = ctx.createRadialGradient(wx, wy, r * 0.2, wx, wy, r);
        grad.addColorStop(0, `rgba(241, 246, 252, ${Math.min(0.95, 0.4 + coverage * 0.6)})`);
        grad.addColorStop(1, 'rgba(232, 240, 250, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = `rgba(200, 200, 200, ${0.25 + coverage * 0.4})`;
        bctx.beginPath();
        bctx.arc(wx, wy, r * 0.75, 0, Math.PI * 2);
        bctx.fill();
      });
    }
  } else {
    // Deep continuous sparkling snow blanket
    ctx.fillStyle = '#edf3fa';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#9e9e9e';
    bctx.fillRect(0, 0, size, size);
  }

  // Wind-sculpted soft snow ripples & subtle cool shadow contours
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 24 + rand() * 52;
    const ry = 8 + rand() * 18;
    const rot = (rand() - 0.5) * 0.45;
    drawWrapped(size, x, y, rx, (wx, wy) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(rot);
      ctx.fillStyle =
        rand() > 0.45
          ? `rgba(255, 255, 255, ${0.24 * coverage})`
          : `rgba(198, 214, 234, ${0.22 * coverage})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bctx.save();
      bctx.translate(wx, wy);
      bctx.rotate(rot);
      bctx.fillStyle =
        rand() > 0.5
          ? `rgba(235,235,235,${0.32 * coverage})`
          : `rgba(120,120,120,${0.25 * coverage})`;
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    });
  }

  // Fine crystalline snow sparkle flecks
  const sparkles = Math.floor(350 * coverage);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < sparkles; i++) {
    ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
  }
}

export function getGroundTextures(
  siteType: SiteType,
  snowDepthCm: number,
  repeat = 4
): GroundTexturePair {
  // Quantize snow depth in 2cm steps for smooth slider with great cache hit rate
  const snowBucket = snowDepthCm <= 0 ? 0 : Math.min(30, Math.ceil(snowDepthCm / 2) * 2);
  const key = `${siteType}_${snowBucket}_${repeat}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  drawBaseGround(ctx, bctx, siteType, size);
  overlaySnow(ctx, bctx, snowBucket, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat, repeat);
  bumpMap.anisotropy = 4;

  const pair = { map, bumpMap };
  textureCache.set(key, pair);
  return pair;
}
