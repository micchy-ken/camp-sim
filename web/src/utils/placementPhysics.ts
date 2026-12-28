import type { GearItem, HomeShelf, SimMode } from '../types';
import { getShelfTierTopCm } from '../types';

export interface SpatialBox {
  id: string;
  gear: GearItem;
  x: number; // cm (center X in working space)
  y: number; // cm (bottom Y)
  z: number; // cm (center Z in working space)
  rotY: number; // degrees
  w: number; // effective rotated AABB width (cm)
  d: number; // effective rotated AABB depth (cm)
  h: number; // height (cm)
  isSolid: boolean; // false for deployed Shanty R shelter in setup mode
}

export interface SpaceBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
}

const GAP_CM = 1; // 1cm gap between adjacent items to avoid Z-fighting
const STACK_TOLERANCE_CM = 4.5;

/** Compute effective XZ bounding box dimensions given Y rotation */
export function getEffectiveSizeCm(
  gear: GearItem,
  usePackedSize: boolean,
  rotYDeg: number
): { w: number; d: number; h: number } {
  const rawW = usePackedSize ? gear.packed_w_cm : gear.deployed_w_cm;
  const rawD = usePackedSize ? gear.packed_d_cm : gear.deployed_d_cm;
  const rawH = usePackedSize ? gear.packed_h_cm : gear.deployed_h_cm;
  const rad = (rotYDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    w: rawW * cos + rawD * sin,
    d: rawW * sin + rawD * cos,
    h: rawH,
  };
}

/** Whether a gear acts as a solid obstacle (deployed Shanty R tent is walk-in, not a solid block) */
export function isSolidGear(gear: GearItem, usePackedSize: boolean): boolean {
  if (!usePackedSize && (gear.shape_preset === 'shanty_r' || gear.category === 'tent')) {
    return false;
  }
  return true;
}

/** Check XZ overlap between two boxes (strictly > 0 overlap area) */
function overlapsXZ(
  ax: number,
  az: number,
  aw: number,
  ad: number,
  bx: number,
  bz: number,
  bw: number,
  bd: number,
  pad = 0
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) / 2 + pad &&
    Math.abs(az - bz) < (ad + bd) / 2 + pad
  );
}

/** Check 3D AABB overlap */
function overlaps3D(
  ax: number,
  ay: number,
  az: number,
  aw: number,
  ah: number,
  ad: number,
  b: SpatialBox
): boolean {
  const eps = 0.5;
  return (
    Math.abs(ax - b.x) < (aw + b.w) / 2 + GAP_CM - eps &&
    Math.abs(az - b.z) < (ad + b.d) / 2 + GAP_CM - eps &&
    ay < b.y + b.h - eps &&
    ay + ah > b.y + eps
  );
}

/**
 * Determine whether `mover` is allowed to sit/stack on top of `support`.
 * - In packed / loading / storage-packed: sturdy items (containers, tables, bags, boxes) can support items.
 * - In deployed / setup: tables, containers, boxes can support smaller/equal items (e.g. lantern on table!).
 *   Tents, chairs, tables stay on the ground in deployed mode.
 */
export function canStackOn(
  mover: SpatialBox,
  support: SpatialBox,
  usePackedMover: boolean,
  modeContext: SimMode | 'storage'
): boolean {
  if (!support.isSolid) return false;

  // Deployed tents never stack on top of other gear
  if (!usePackedMover && (mover.gear.shape_preset === 'shanty_r' || mover.gear.category === 'tent')) {
    return false;
  }

  // Deployed chairs and tables stay on the floor in setup/display
  if (
    !usePackedMover &&
    (mover.gear.shape_preset === 'table' || mover.gear.shape_preset === 'chair')
  ) {
    return false;
  }

  // Lanterns cannot support heavier/other things on top of their handle/cap
  if (support.gear.shape_preset === 'lantern') {
    return false;
  }

  // Deployed chairs aren't flat stack surfaces unless a small pouch/lantern sits on seat
  if (
    modeContext !== 'loading' &&
    support.gear.shape_preset === 'chair' &&
    mover.w * mover.d > support.w * support.d * 0.45
  ) {
    return false;
  }

  // Support should have reasonable top surface area relative to mover
  const supportArea = support.w * support.d;
  const moverArea = mover.w * mover.d;
  if (supportArea < moverArea * 0.25) {
    return false;
  }

  return true;
}

/**
 * Recursively find all items resting on top of `baseId`.
 * When `baseId` moves, all riders move along with it preserving their relative offsets!
 */
export function findStackedRiders(
  baseId: string,
  allBoxes: SpatialBox[]
): SpatialBox[] {
  const byId = new Map(allBoxes.map((b) => [b.id, b]));
  const base = byId.get(baseId);
  if (!base || !base.isSolid) return [];

  const riders: SpatialBox[] = [];
  const visited = new Set<string>([baseId]);
  const queue: SpatialBox[] = [base];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currTop = curr.y + curr.h;

    for (const cand of allBoxes) {
      if (visited.has(cand.id)) continue;
      // Candidate bottom rests on curr's top surface
      if (Math.abs(cand.y - currTop) <= STACK_TOLERANCE_CM) {
        // Check XZ overlap (at least center within support OR meaningful overlap)
        const overlapX =
          Math.min(curr.x + curr.w / 2, cand.x + cand.w / 2) -
          Math.max(curr.x - curr.w / 2, cand.x - cand.w / 2);
        const overlapZ =
          Math.min(curr.z + curr.d / 2, cand.z + cand.d / 2) -
          Math.max(curr.z - curr.d / 2, cand.z - cand.d / 2);
        if (overlapX > 0 && overlapZ > 0) {
          const overlapArea = overlapX * overlapZ;
          const candArea = Math.max(1, cand.w * cand.d);
          const centerInside =
            Math.abs(cand.x - curr.x) <= curr.w / 2 + 2 &&
            Math.abs(cand.z - curr.z) <= curr.d / 2 + 2;
          if (centerInside || overlapArea >= candArea * 0.25) {
            visited.add(cand.id);
            riders.push(cand);
            queue.push(cand);
          }
        }
      }
    }
  }

  return riders;
}

/** Clamp (x, z) inside space bounds considering item's half-size */
function clampToBounds(
  x: number,
  z: number,
  w: number,
  d: number,
  bounds: SpaceBounds
): { x: number; z: number } {
  const halfW = w / 2;
  const halfD = d / 2;
  const minX = bounds.minX + halfW;
  const maxX = bounds.maxX - halfW;
  const minZ = bounds.minZ + halfD;
  const maxZ = bounds.maxZ - halfD;
  return {
    x: minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : (bounds.minX + bounds.maxX) / 2,
    z: minZ <= maxZ ? Math.max(minZ, Math.min(maxZ, z)) : (bounds.minZ + bounds.maxZ) / 2,
  };
}

/**
 * Evaluate whether placing `mover` + `riders` at (candX, candZ) is valid.
 * Computes the exact grounded/stacked Y height and ensures ZERO 3D overlap with obstacles.
 */
function tryPlaceAt(
  candX: number,
  candZ: number,
  mover: SpatialBox,
  riders: SpatialBox[],
  obstacles: SpatialBox[],
  bounds: SpaceBounds,
  usePackedMover: boolean,
  modeContext: SimMode | 'storage'
): { x: number; y: number; z: number } | null {
  const clamped = clampToBounds(candX, candZ, mover.w, mover.d, bounds);
  const cx = clamped.x;
  const cz = clamped.z;

  // Deployed tent (non-solid shelter) just sits cleanly on floorY
  if (!mover.isSolid) {
    return { x: Math.round(cx), y: bounds.floorY, z: Math.round(cz) };
  }

  // Total stack height including any riders above mover
  let maxRiderTopOffset = mover.h;
  for (const r of riders) {
    const topOff = r.y - mover.y + r.h;
    if (topOff > maxRiderTopOffset) maxRiderTopOffset = topOff;
  }

  // Find solid obstacles overlapping mover's XZ footprint
  const xzHits = obstacles.filter(
    (b) => b.isSolid && overlapsXZ(cx, cz, mover.w, mover.d, b.x, b.z, b.w, b.d, GAP_CM)
  );

  let targetY = bounds.floorY;

  if (xzHits.length > 0) {
    // Check if EVERY overlapping obstacle below can serve as a valid support
    const validSupports = xzHits.filter((b) =>
      canStackOn(mover, b, usePackedMover, modeContext)
    );
    if (validSupports.length !== xzHits.length) {
      return null; // Cannot stack on one of the overlapping obstacles -> must slide around!
    }
    targetY = Math.max(
      bounds.floorY,
      ...validSupports.map((b) => b.y + b.h)
    );
  }

  // Must fit under ceiling (e.g. car roof or next shelf tier!)
  if (targetY + maxRiderTopOffset > bounds.ceilingY + 0.5) {
    return null;
  }

  // Verify ZERO 3D collision for mover AND every rider at this resolved height
  for (const obs of obstacles) {
    if (!obs.isSolid) continue;
    if (overlaps3D(cx, targetY, cz, mover.w, mover.h, mover.d, obs)) {
      return null;
    }
    for (const r of riders) {
      const rx = cx + (r.x - mover.x);
      const ry = targetY + (r.y - mover.y);
      const rz = cz + (r.z - mover.z);
      if (overlaps3D(rx, ry, rz, r.w, r.h, r.d, obs)) {
        return null;
      }
    }
  }

  return {
    x: Math.round(cx),
    y: Math.round(targetY),
    z: Math.round(cz),
  };
}

/**
 * Resolve drag target (targetX, targetZ) for `mover` + its `riders`:
 * 1. Tries exact cursor spot (snapping cleanly to floor OR top of stackable gear underneath!).
 * 2. If blocked (non-stackable or too tall), slides cleanly around obstacles to the nearest non-overlapping spot!
 */
export function resolveDragPosition(params: {
  targetX: number;
  targetZ: number;
  mover: SpatialBox;
  riders: SpatialBox[];
  allBoxes: SpatialBox[];
  bounds: SpaceBounds;
  usePackedMover: boolean;
  modeContext: SimMode | 'storage';
  fallbackPos: { x: number; y: number; z: number };
}): { x: number; y: number; z: number } {
  const {
    targetX,
    targetZ,
    mover,
    riders,
    allBoxes,
    bounds,
    usePackedMover,
    modeContext,
    fallbackPos,
  } = params;

  const movingIds = new Set<string>([mover.id, ...riders.map((r) => r.id)]);
  const obstacles = allBoxes.filter((b) => !movingIds.has(b.id) && b.isSolid);

  // 1. Direct spot (grounded or stacked cleanly on top of valid support)
  const direct = tryPlaceAt(
    targetX,
    targetZ,
    mover,
    riders,
    obstacles,
    bounds,
    usePackedMover,
    modeContext
  );
  if (direct) return direct;

  // 2. Slide candidates around overlapping obstacles' 4 edges
  const clamped = clampToBounds(targetX, targetZ, mover.w, mover.d, bounds);
  const xzHits = obstacles.filter((b) =>
    overlapsXZ(clamped.x, clamped.z, mover.w, mover.d, b.x, b.z, b.w, b.d, GAP_CM)
  );

  const candidates: { x: number; z: number }[] = [];
  for (const hit of xzHits) {
    const pushX = (mover.w + hit.w) / 2 + GAP_CM + 0.5;
    const pushZ = (mover.d + hit.d) / 2 + GAP_CM + 0.5;
    candidates.push(
      { x: hit.x - pushX, z: clamped.z },
      { x: hit.x + pushX, z: clamped.z },
      { x: clamped.x, z: hit.z - pushZ },
      { x: clamped.x, z: hit.z + pushZ }
    );
  }

  let best: { x: number; y: number; z: number; distSq: number } | null = null;
  for (const c of candidates) {
    const res = tryPlaceAt(
      c.x,
      c.z,
      mover,
      riders,
      obstacles,
      bounds,
      usePackedMover,
      modeContext
    );
    if (res) {
      const dx = res.x - targetX;
      const dz = res.z - targetZ;
      const distSq = dx * dx + dz * dz;
      if (!best || distSq < best.distSq) {
        best = { ...res, distSq };
      }
    }
  }
  if (best) return { x: best.x, y: best.y, z: best.z };

  // 3. Expanding ring search for tight car trunks / shelves
  for (let radius = 10; radius <= 120; radius += 12) {
    for (let angleDeg = 0; angleDeg < 360; angleDeg += 30) {
      const rad = (angleDeg * Math.PI) / 180;
      const cx = clamped.x + Math.cos(rad) * radius;
      const cz = clamped.z + Math.sin(rad) * radius;
      const res = tryPlaceAt(
        cx,
        cz,
        mover,
        riders,
        obstacles,
        bounds,
        usePackedMover,
        modeContext
      );
      if (res) {
        const dx = res.x - targetX;
        const dz = res.z - targetZ;
        const distSq = dx * dx + dz * dz;
        if (!best || distSq < best.distSq) {
          best = { ...res, distSq };
        }
      }
    }
    if (best) return { x: best.x, y: best.y, z: best.z };
  }

  return fallbackPos;
}

/** Compute shelf tier bounds & vertical clearance ceiling for Home Storage */
export function getShelfTierBounds(
  shelf: HomeShelf,
  tierIndex: number
): SpaceBounds {
  const clampedTier = Math.max(0, Math.min(shelf.tiers - 1, tierIndex));
  const floorY = getShelfTierTopCm(shelf, clampedTier);
  const ceilingY =
    clampedTier < shelf.tiers - 1
      ? getShelfTierTopCm(shelf, clampedTier + 1) - 4 // leave 4cm for upper plank thickness
      : floorY + 130; // top tier is open above
  return {
    minX: -shelf.width_cm / 2 + 2,
    maxX: shelf.width_cm / 2 - 2,
    minZ: -shelf.depth_cm / 2 + 2,
    maxZ: shelf.depth_cm / 2 - 2,
    floorY,
    ceilingY,
  };
}
