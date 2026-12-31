import type { GearItem, HomeItem, HomeShelf, Placement, SimMode } from '../types';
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
  rawW?: number; // unrotated width (cm) for OBB stack detection
  rawD?: number; // unrotated depth (cm) for OBB stack detection
  isSolid: boolean; // false for deployed Shanty R shelter in setup mode
}

export interface WorldPose {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

/** Normalize an angle in degrees into [-180, 180] */
export function normalizeAngleDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return Math.round(d * 10) / 10;
}

/**
 * Rigidly transform a stacked rider around a base item's pivot when the base
 * moves and/or rotates. Matches Three.js right-handed Y-axis rotation:
 *   x' = ox * cos(dRad) + oz * sin(dRad)
 *   z' = -ox * sin(dRad) + oz * cos(dRad)
 */
export function transformRiderWithBase(
  rider: WorldPose,
  oldBase: WorldPose,
  newBase: WorldPose
): WorldPose {
  const deltaDeg = newBase.rotY - oldBase.rotY;
  const dRad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(dRad);
  const sin = Math.sin(dRad);
  const ox = rider.x - oldBase.x;
  const oz = rider.z - oldBase.z;
  const rx = ox * cos + oz * sin;
  const rz = -ox * sin + oz * cos;
  const dy = newBase.y - oldBase.y;
  return {
    x: Math.round((newBase.x + rx) * 10) / 10,
    y: Math.round((rider.y + dy) * 10) / 10,
    z: Math.round((newBase.z + rz) * 10) / 10,
    rotY: normalizeAngleDeg(rider.rotY + deltaDeg),
  };
}

/** Compute world-space poses for all placements in a given mode */
export function computePlacementWorldPoses(
  placements: Placement[]
): Map<string, WorldPose> {
  const byId = new Map(placements.map((p) => [p.id, p]));
  const cache = new Map<string, WorldPose>();

  const resolve = (p: Placement, depth = 0): WorldPose => {
    const existing = cache.get(p.id);
    if (existing) return existing;
    if (!p.parent_placement_id || !byId.has(p.parent_placement_id) || depth > 8) {
      const pose: WorldPose = { x: p.pos_x, y: p.pos_y, z: p.pos_z, rotY: p.rot_y };
      cache.set(p.id, pose);
      return pose;
    }
    const parentPose = resolve(byId.get(p.parent_placement_id)!, depth + 1);
    const rad = (parentPose.rotY * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const wx = parentPose.x + p.pos_x * cos + p.pos_z * sin;
    const wy = parentPose.y + p.pos_y;
    const wz = parentPose.z - p.pos_x * sin + p.pos_z * cos;
    const pose: WorldPose = {
      x: wx,
      y: wy,
      z: wz,
      rotY: parentPose.rotY + p.rot_y,
    };
    cache.set(p.id, pose);
    return pose;
  };

  for (const p of placements) resolve(p);
  return cache;
}

/** Convert a world pose back to local coordinates under an optional parent pose */
export function worldPoseToLocalPlacement(
  pose: WorldPose,
  parentPose: WorldPose | undefined
): { pos_x: number; pos_y: number; pos_z: number; rot_y: number } {
  if (!parentPose) {
    return {
      pos_x: Math.round(pose.x * 10) / 10,
      pos_y: Math.max(0, Math.round(pose.y * 10) / 10),
      pos_z: Math.round(pose.z * 10) / 10,
      rot_y: Math.round(normalizeAngleDeg(pose.rotY)),
    };
  }
  const dx = pose.x - parentPose.x;
  const dy = pose.y - parentPose.y;
  const dz = pose.z - parentPose.z;
  const rad = (-parentPose.rotY * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    pos_x: Math.round((dx * cos + dz * sin) * 10) / 10,
    pos_y: Math.max(0, Math.round(dy * 10) / 10),
    pos_z: Math.round((-dx * sin + dz * cos) * 10) / 10,
    rot_y: Math.round(normalizeAngleDeg(pose.rotY - parentPose.rotY)),
  };
}

/** Collect all parent-child descendant placement IDs (excluding root) */
export function getPlacementDescendantIds(
  parentId: string,
  placements: Placement[]
): Set<string> {
  const result = new Set<string>();
  const stack = [parentId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const p of placements) {
      if (p.parent_placement_id === curr && !result.has(p.id)) {
        result.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return result;
}

/** Build world-space spatial boxes for placements in a mode */
export function buildPlacementWorldBoxes(
  list: Placement[],
  poses: Map<string, WorldPose>,
  gearById: Map<string, GearItem>,
  mode: SimMode
): SpatialBox[] {
  const usePacked = mode === 'loading';
  const boxes: SpatialBox[] = [];
  for (const p of list) {
    const g = gearById.get(p.gear_id);
    const pose = poses.get(p.id);
    if (!g || !pose) continue;
    if (p.parent_placement_id) {
      const parentPl = list.find((x) => x.id === p.parent_placement_id);
      const parentGear = parentPl ? gearById.get(parentPl.gear_id) : undefined;
      if (parentGear && parentGear.shape_preset !== 'shanty_r') {
        continue;
      }
    }
    const sz = getEffectiveSizeCm(g, usePacked, pose.rotY, p.config);
    boxes.push({
      id: p.id,
      gear: g,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      rotY: pose.rotY,
      w: sz.w,
      d: sz.d,
      h: sz.h,
      rawW: sz.rawW,
      rawD: sz.rawD,
      isSolid: isSolidGear(g, usePacked),
    });
  }
  return boxes;
}

/** Build spatial boxes for Home Storage items within a single shelf tier or the floor */
export function buildHomeSpaceBoxes(
  list: HomeItem[],
  shelfId: string | null,
  tierIndex: number,
  shelfById: Map<string, HomeShelf>,
  gearById: Map<string, GearItem>
): SpatialBox[] {
  const shelf = shelfId ? shelfById.get(shelfId) : undefined;
  const relevant = list.filter((it) => {
    // Skip items nested inside containers
    if (
      it.parent_home_item_id &&
      list.some((p) => p.id === it.parent_home_item_id)
    ) {
      return false;
    }
    const itShelf =
      it.shelf_id && shelfById.has(it.shelf_id) ? it.shelf_id : null;
    if (itShelf !== shelfId) return false;
    if (shelfId !== null && it.tier_index !== tierIndex) return false;
    return true;
  });

  const boxes: SpatialBox[] = [];
  for (const it of relevant) {
    const g = gearById.get(it.gear_id);
    if (!g) continue;
    const usePacked = it.display_state === 'packed';
    const rawW = usePacked ? g.packed_w_cm : g.deployed_w_cm;
    const rawD = usePacked ? g.packed_d_cm : g.deployed_d_cm;
    const sz = getEffectiveSizeCm(g, usePacked, it.rot_y);
    const yCm = shelf
      ? Math.max(getShelfTierTopCm(shelf, it.tier_index), it.pos_y)
      : Math.max(0, it.pos_y);
    boxes.push({
      id: it.id,
      gear: g,
      x: it.pos_x,
      y: yCm,
      z: it.pos_z,
      rotY: it.rot_y,
      w: sz.w,
      d: sz.d,
      h: sz.h,
      rawW,
      rawD,
      isSolid: isSolidGear(g, usePacked),
    });
  }
  return boxes;
}

export interface SpaceBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
  /** Optional zone-dependent ceiling height (e.g. trunk vs rear seat vs outside) */
  getCeilingY?: (x: number, z: number) => number;
  /** Optional magnetic wall snap planes (cm) for flush car loading */
  snapPlanes?: {
    xEdges: number[];
    zEdges: number[];
  };
}

export type VerticalOrientation = 'flat' | 'stand_depth' | 'stand_width';

/** Read vertical orientation (rot_x / rot_z) from placement.config */
export function getVerticalOrientation(
  config?: Record<string, unknown>
): VerticalOrientation {
  const rx = typeof config?.rot_x === 'number' ? Math.round(config.rot_x) : 0;
  const rz = typeof config?.rot_z === 'number' ? Math.round(config.rot_z) : 0;
  if (Math.abs(rx % 180) === 90) return 'stand_depth';
  if (Math.abs(rz % 180) === 90) return 'stand_width';
  return 'flat';
}

/** Return effective unrotated (w, d, h) in cm after vertical 90° tilt */
export function getTiltedDimsCm(
  rawW: number,
  rawD: number,
  rawH: number,
  config?: Record<string, unknown>
): { w: number; d: number; h: number; rotXDeg: number; rotZDeg: number } {
  const orient = getVerticalOrientation(config);
  if (orient === 'stand_depth') {
    // Pitch 90° around X: depth becomes height, height becomes depth
    return { w: rawW, d: rawH, h: rawD, rotXDeg: 90, rotZDeg: 0 };
  }
  if (orient === 'stand_width') {
    // Roll 90° around Z: width becomes height, height becomes width
    return { w: rawH, d: rawD, h: rawW, rotXDeg: 0, rotZDeg: 90 };
  }
  return { w: rawW, d: rawD, h: rawH, rotXDeg: 0, rotZDeg: 0 };
}

const GAP_CM = 1; // 1cm gap between adjacent items in setup/home
const STACK_TOLERANCE_CM = 4.5;
const SNAP_THRESHOLD_CM = 5.5;

/** Compute effective XZ bounding box dimensions given Y rotation & optional vertical tilt */
export function getEffectiveSizeCm(
  gear: GearItem,
  usePackedSize: boolean,
  rotYDeg: number,
  config?: Record<string, unknown>
): { w: number; d: number; h: number; rawW: number; rawD: number } {
  const baseW = usePackedSize ? gear.packed_w_cm : gear.deployed_w_cm;
  const baseD = usePackedSize ? gear.packed_d_cm : gear.deployed_d_cm;
  const baseH = usePackedSize ? gear.packed_h_cm : gear.deployed_h_cm;
  const tilted = usePackedSize
    ? getTiltedDimsCm(baseW, baseD, baseH, config)
    : { w: baseW, d: baseD, h: baseH };
  const rad = (rotYDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    w: tilted.w * cos + tilted.d * sin,
    d: tilted.w * sin + tilted.d * cos,
    h: tilted.h,
    rawW: tilted.w,
    rawD: tilted.d,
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
  b: SpatialBox,
  gapCm = GAP_CM
): boolean {
  const eps = 0.25;
  return (
    Math.abs(ax - b.x) < (aw + b.w) / 2 + gapCm - eps &&
    Math.abs(az - b.z) < (ad + b.d) / 2 + gapCm - eps &&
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

  // Deployed chairs and regular tables stay on the floor in setup/display
  // (Stackable racks like Field Racks are allowed to stack on racks/tables/containers!)
  if (
    !usePackedMover &&
    mover.gear.category !== 'rack' &&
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
        // Transform candidate center into curr's local rotated OBB frame
        const dx = cand.x - curr.x;
        const dz = cand.z - curr.z;
        const rad = (-curr.rotY * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const lx = dx * cos + dz * sin;
        const lz = -dx * sin + dz * cos;

        const currW = curr.rawW ?? curr.w;
        const currD = curr.rawD ?? curr.d;

        // Candidate effective half-extents projected into curr's local frame
        const relRad = ((cand.rotY - curr.rotY) * Math.PI) / 180;
        const rCos = Math.abs(Math.cos(relRad));
        const rSin = Math.abs(Math.sin(relRad));
        const candRawW = cand.rawW ?? cand.w;
        const candRawD = cand.rawD ?? cand.d;
        const candLocalW = candRawW * rCos + candRawD * rSin;
        const candLocalD = candRawW * rSin + candRawD * rCos;

        const overlapX =
          Math.min(currW / 2, lx + candLocalW / 2) -
          Math.max(-currW / 2, lx - candLocalW / 2);
        const overlapZ =
          Math.min(currD / 2, lz + candLocalD / 2) -
          Math.max(-currD / 2, lz - candLocalD / 2);

        if (overlapX > 0 && overlapZ > 0) {
          const overlapArea = overlapX * overlapZ;
          const candArea = Math.max(1, candRawW * candRawD);
          const centerInside =
            Math.abs(lx) <= currW / 2 + 2.5 &&
            Math.abs(lz) <= currD / 2 + 2.5;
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

  const effGap = modeContext === 'loading' ? 0 : GAP_CM;
  const roundCoord = (v: number) =>
    modeContext === 'loading' ? Math.round(v * 2) / 2 : Math.round(v);

  // Find solid obstacles overlapping mover's XZ footprint
  const xzHits = obstacles.filter(
    (b) =>
      b.isSolid &&
      overlapsXZ(cx, cz, mover.w, mover.d, b.x, b.z, b.w, b.d, effGap - 0.25)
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

  // Must fit under ceiling (e.g. car roof, rear seat ceiling, or next shelf tier!)
  const effCeiling = bounds.getCeilingY
    ? bounds.getCeilingY(cx, cz)
    : bounds.ceilingY;
  if (targetY + maxRiderTopOffset > effCeiling + 0.5) {
    return null;
  }

  // Verify ZERO 3D collision for mover AND every rider at this resolved height
  for (const obs of obstacles) {
    if (!obs.isSolid) continue;
    if (overlaps3D(cx, targetY, cz, mover.w, mover.h, mover.d, obs, effGap)) {
      return null;
    }
    for (const r of riders) {
      const rx = cx + (r.x - mover.x);
      const ry = targetY + (r.y - mover.y);
      const rz = cz + (r.z - mover.z);
      if (overlaps3D(rx, ry, rz, r.w, r.h, r.d, obs, effGap)) {
        return null;
      }
    }
  }

  return {
    x: roundCoord(cx),
    y: roundCoord(targetY),
    z: roundCoord(cz),
  };
}

/**
 * Compute magnetic flush-snap coordinates for Car Loading mode:
 * snaps item edges cleanly against trunk/rear-seat walls AND adjacent gear faces!
 */
function snapLoadingCoords(
  targetX: number,
  targetZ: number,
  mover: SpatialBox,
  obstacles: SpatialBox[],
  bounds: SpaceBounds
): { x: number; z: number; snapped: boolean } {
  let bestX = targetX;
  let bestXDist = SNAP_THRESHOLD_CM + 0.01;
  let bestZ = targetZ;
  let bestZDist = SNAP_THRESHOLD_CM + 0.01;

  const tryX = (candX: number) => {
    const dist = Math.abs(targetX - candX);
    if (dist < bestXDist) {
      bestXDist = dist;
      bestX = candX;
    }
  };
  const tryZ = (candZ: number) => {
    const dist = Math.abs(targetZ - candZ);
    if (dist < bestZDist) {
      bestZDist = dist;
      bestZ = candZ;
    }
  };

  // 1. Snap flush to trunk / rear-seat wall planes
  if (bounds.snapPlanes) {
    for (const xEdge of bounds.snapPlanes.xEdges) {
      tryX(xEdge + mover.w / 2); // mover left face flush on xEdge
      tryX(xEdge - mover.w / 2); // mover right face flush on xEdge
    }
    for (const zEdge of bounds.snapPlanes.zEdges) {
      tryZ(zEdge + mover.d / 2); // mover back face flush on zEdge
      tryZ(zEdge - mover.d / 2); // mover front face flush on zEdge
    }
  }

  // 2. Snap flush to neighboring solid gear faces (0cm flush contact!)
  for (const obs of obstacles) {
    if (!obs.isSolid) continue;
    const zNear = Math.abs(targetZ - obs.z) <= (mover.d + obs.d) / 2 + 3;
    const xNear = Math.abs(targetX - obs.x) <= (mover.w + obs.w) / 2 + 3;

    if (zNear) {
      tryX(obs.x - (obs.w + mover.w) / 2); // flush on obstacle's left face
      tryX(obs.x + (obs.w + mover.w) / 2); // flush on obstacle's right face
      // Also align front/back edges when side-by-side
      if (Math.abs(Math.abs(targetX - obs.x) - (obs.w + mover.w) / 2) <= SNAP_THRESHOLD_CM) {
        const alignThresh = 3.5;
        const backAlign = obs.z - obs.d / 2 + mover.d / 2;
        const frontAlign = obs.z + obs.d / 2 - mover.d / 2;
        if (Math.abs(targetZ - backAlign) <= alignThresh) tryZ(backAlign);
        if (Math.abs(targetZ - frontAlign) <= alignThresh) tryZ(frontAlign);
      }
    }

    if (xNear) {
      tryZ(obs.z - (obs.d + mover.d) / 2); // flush on obstacle's back face
      tryZ(obs.z + (obs.d + mover.d) / 2); // flush on obstacle's front face
      // Also align left/right edges when front-to-back
      if (Math.abs(Math.abs(targetZ - obs.z) - (obs.d + mover.d) / 2) <= SNAP_THRESHOLD_CM) {
        const alignThresh = 3.5;
        const leftAlign = obs.x - obs.w / 2 + mover.w / 2;
        const rightAlign = obs.x + obs.w / 2 - mover.w / 2;
        if (Math.abs(targetX - leftAlign) <= alignThresh) tryX(leftAlign);
        if (Math.abs(targetX - rightAlign) <= alignThresh) tryX(rightAlign);
      }
    }
  }

  return {
    x: bestX,
    z: bestZ,
    snapped: bestXDist <= SNAP_THRESHOLD_CM || bestZDist <= SNAP_THRESHOLD_CM,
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
  const effGap = modeContext === 'loading' ? 0 : GAP_CM;

  // 0. Magnetic flush snap to walls & neighboring gear in Car Loading mode
  if (modeContext === 'loading') {
    const snap = snapLoadingCoords(targetX, targetZ, mover, obstacles, bounds);
    if (snap.snapped) {
      const snappedRes = tryPlaceAt(
        snap.x,
        snap.z,
        mover,
        riders,
        obstacles,
        bounds,
        usePackedMover,
        modeContext
      );
      if (snappedRes) return snappedRes;
    }
  }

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

  // 2. Slide candidates around overlapping obstacles' 4 edges (flush 0cm in loading!)
  const clamped = clampToBounds(targetX, targetZ, mover.w, mover.d, bounds);
  const xzHits = obstacles.filter((b) =>
    overlapsXZ(clamped.x, clamped.z, mover.w, mover.d, b.x, b.z, b.w, b.d, effGap)
  );

  const candidates: { x: number; z: number }[] = [];
  for (const hit of xzHits) {
    const pushX = (mover.w + hit.w) / 2 + (modeContext === 'loading' ? 0 : GAP_CM + 0.5);
    const pushZ = (mover.d + hit.d) / 2 + (modeContext === 'loading' ? 0 : GAP_CM + 0.5);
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
