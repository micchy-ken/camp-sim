import type { LoadingZone, Vehicle } from '../types';

export type VehicleModelVariant = 'aqua' | 'sienta' | 'generic';

export interface VehicleExtendedSpec {
  variant: VehicleModelVariant;
  displayName: string;
  /** Exterior body dimensions (cm) for 10m×10m campsite placement */
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  defaultColor: string;
  /** Rear seat usable cargo space (cm) in Car Loading mode */
  rearSeatW: number;
  rearSeatD: number;
  rearSeatH: number;
}

export const VEHICLE_COLOR_PRESETS = [
  { name: 'ダークブルーマイカ', hex: '#1f3c6e' },
  { name: '落ち着いたブルー', hex: '#2c5282' },
  { name: 'スレートブルー', hex: '#46698c' },
  { name: 'アーバンカーキ', hex: '#6f7b5d' },
  { name: 'ベージュ', hex: '#c5b89a' },
  { name: 'ホワイトパール', hex: '#e7ebf0' },
  { name: 'ダークグレー', hex: '#454e59' },
  { name: 'ブラック', hex: '#252a33' },
];

/** Resolve realistic exterior & rear-seat dimensions from a Vehicle record */
export function getVehicleExtendedSpec(
  vehicle: Pick<Vehicle, 'name' | 'cargo_w_cm' | 'cargo_d_cm' | 'cargo_h_cm'> | undefined,
  fallbackCargoW = 120,
  fallbackCargoH = 85
): VehicleExtendedSpec {
  const name = (vehicle?.name ?? '').trim();
  const lower = name.toLowerCase();

  if (name.includes('アクア') || lower.includes('aqua')) {
    return {
      variant: 'aqua',
      displayName: name || 'アクア',
      lengthCm: 405,
      widthCm: 169.5,
      heightCm: 145.5,
      defaultColor: '#1f3c6e',
      rearSeatW: 126,
      rearSeatD: 78,
      rearSeatH: 92,
    };
  }

  if (
    name.includes('シエンタ') ||
    name.includes('シェンタ') ||
    lower.includes('sienta')
  ) {
    return {
      variant: 'sienta',
      displayName: name || 'シエンタ',
      lengthCm: 426,
      widthCm: 169.5,
      heightCm: 169.5,
      defaultColor: '#6f7b5d',
      rearSeatW: 132,
      rearSeatD: 88,
      rearSeatH: 112,
    };
  }

  const cw = vehicle?.cargo_w_cm ?? fallbackCargoW;
  const ch = vehicle?.cargo_h_cm ?? fallbackCargoH;
  return {
    variant: 'generic',
    displayName: name || 'マイカー',
    lengthCm: 420,
    widthCm: 172,
    heightCm: 158,
    defaultColor: '#64748b',
    rearSeatW: Math.max(cw, 124),
    rearSeatD: 82,
    rearSeatH: Math.max(ch + 12, 98),
  };
}

export const LOADING_ZONE_LABELS: Record<LoadingZone, string> = {
  trunk: '荷室',
  rear_seat: '後部座席',
  outside: '車外',
};

/**
 * Classify a loading-mode world (x, z) position into:
 * - 'trunk'     : X ∈ [-cargoW/2, +cargoW/2], Z ∈ [-cargoD/2, +cargoD/2]
 * - 'rear_seat' : X ∈ [-rearSeatW/2, +rearSeatW/2], Z ∈ [-cargoD/2 - rearSeatD, -cargoD/2)
 * - 'outside'   : staging area outside the vehicle for overflow gear
 */
export function classifyLoadingZone(
  xCm: number,
  zCm: number,
  cargoW: number,
  cargoD: number,
  rearSeatW: number,
  rearSeatD: number
): LoadingZone {
  const pad = 2;
  if (
    Math.abs(xCm) <= cargoW / 2 + pad &&
    zCm >= -cargoD / 2 - pad &&
    zCm <= cargoD / 2 + pad
  ) {
    return 'trunk';
  }
  if (
    Math.abs(xCm) <= rearSeatW / 2 + pad &&
    zCm >= -cargoD / 2 - rearSeatD - pad &&
    zCm < -cargoD / 2 - pad
  ) {
    return 'rear_seat';
  }
  return 'outside';
}

/** Return the ceiling clearance (cm) at any (x, z) in Car Loading mode */
export function getLoadingCeilingCm(
  xCm: number,
  zCm: number,
  cargoW: number,
  cargoD: number,
  cargoH: number,
  rearSeatW: number,
  rearSeatD: number,
  rearSeatH: number
): number {
  const zone = classifyLoadingZone(
    xCm,
    zCm,
    cargoW,
    cargoD,
    rearSeatW,
    rearSeatD
  );
  if (zone === 'trunk') return cargoH;
  if (zone === 'rear_seat') return rearSeatH;
  return 220; // Unrestricted staging area outside the car
}
