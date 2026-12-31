import { z } from 'zod';

export const SHAPE_PRESETS = [
  'shanty_r',
  'container',
  'pouch',
  'lantern',
  'table',
  'chair',
  'box',
  'cylinder',
] as const;

export const SITE_TYPES = ['grass', 'gravel', 'wood_chip', 'dirt', 'wood_deck'] as const;
export const LOCATION_TYPES = ['meadow', 'forest', 'riverside'] as const;
export const WEATHERS = ['sunny', 'cloudy', 'rain', 'snow'] as const;
export const TIMES_OF_DAY = ['morning', 'day', 'evening', 'night'] as const;
export const MODES = ['loading', 'setup'] as const;
export const STORAGE_TIERS = ['large', 'medium', 'item'] as const;

export const vehicleInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, '車種名は必須です'),
  cargo_w_cm: z.number().positive().default(120),
  cargo_d_cm: z.number().positive().default(100),
  cargo_h_cm: z.number().positive().default(85),
  notes: z.string().default(''),
});

export const gearInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, 'ギア名は必須です'),
  category: z.string().min(1).default('other'),
  shape_preset: z.enum(SHAPE_PRESETS).default('box'),
  model_path: z.string().nullable().optional(),
  color: z.string().min(1).default('#8c7853'),
  packed_w_cm: z.number().positive(),
  packed_d_cm: z.number().positive(),
  packed_h_cm: z.number().positive(),
  deployed_w_cm: z.number().positive(),
  deployed_d_cm: z.number().positive(),
  deployed_h_cm: z.number().positive(),
  storage_tier: z.enum(STORAGE_TIERS).default('item'),
  can_contain_loading: z.boolean().default(false),
  can_contain_setup: z.boolean().default(false),
  is_light_source: z.boolean().default(false),
  light_color: z.string().default('#ffbe76'),
  light_intensity: z.number().min(0).max(20).default(2.5),
  owned_qty: z.number().int().min(0).default(1),
  home_location: z.string().default('未設定'),
  notes: z.string().default(''),
});

export const placementInputSchema = z.object({
  id: z.string().uuid(),
  gear_id: z.string().uuid(),
  mode: z.enum(MODES),
  parent_placement_id: z.string().uuid().nullable().default(null),
  label: z.string().default(''),
  pos_x: z.number().default(0),
  pos_y: z.number().default(0),
  pos_z: z.number().default(0),
  rot_y: z.number().default(0),
  color_override: z.string().nullable().optional(),
  is_lit: z.boolean().default(true),
  config: z.record(z.unknown()).optional().default({}),
});

export const siteCarSchema = z
  .object({
    enabled: z.boolean().default(false),
    vehicle_id: z.string().uuid().nullable().optional().default(null),
    pos_x: z.number().default(-280),
    pos_z: z.number().default(-120),
    rot_y: z.number().default(0),
    color: z.string().optional(),
    hatch_open: z.boolean().optional().default(false),
  })
  .partial()
  .optional()
  .default({});

export const presetSaveSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, 'プリセット名は必須です'),
  description: z.string().default(''),
  vehicle_id: z.string().uuid().nullable().optional(),
  cargo_w_cm: z.number().positive().default(120),
  cargo_d_cm: z.number().positive().default(100),
  cargo_h_cm: z.number().positive().default(85),
  site_type: z.enum(SITE_TYPES).default('grass'),
  location_type: z.enum(LOCATION_TYPES).default('meadow'),
  weather: z.enum(WEATHERS).default('sunny'),
  time_of_day: z.enum(TIMES_OF_DAY).default('day'),
  snow_depth_cm: z.number().int().min(0).max(40).default(0),
  site_car: siteCarSchema,
  placements: z.array(placementInputSchema).optional(),
});

export const SHELF_STYLES = ['wood_steel', 'metal', 'wood'] as const;
export const DISPLAY_STATES = ['packed', 'deployed'] as const;

export const homeShelfInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).default('ギアラック'),
  pos_x: z.number().default(0),
  pos_z: z.number().default(-150),
  rot_y: z.number().default(0),
  width_cm: z.number().min(50).max(320).default(150),
  depth_cm: z.number().min(25).max(120).default(55),
  height_cm: z.number().min(50).max(240).default(165),
  tiers: z.number().int().min(1).max(6).default(3),
  style: z.enum(SHELF_STYLES).default('wood_steel'),
});

export const homeItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  gear_id: z.string().uuid(),
  shelf_id: z.string().uuid().nullable().default(null),
  parent_home_item_id: z.string().uuid().nullable().optional().default(null),
  tier_index: z.number().int().min(0).max(5).default(0),
  label: z.string().default(''),
  display_state: z.enum(DISPLAY_STATES).default('packed'),
  pos_x: z.number().default(0),
  pos_y: z.number().default(0),
  pos_z: z.number().default(0),
  rot_y: z.number().default(0),
  color_override: z.string().nullable().optional(),
  is_lit: z.boolean().default(false),
  config: z.record(z.unknown()).optional().default({}),
  memory: z.record(z.unknown()).optional().default({}),
});

export const importPayloadSchema = z.object({
  version: z.number().optional().default(1),
  mode: z.enum(['merge', 'replace']).optional().default('merge'),
  vehicles: z
    .array(vehicleInputSchema.extend({ id: z.string().uuid() }))
    .optional()
    .default([]),
  gear_catalog: z.array(gearInputSchema.extend({ id: z.string().uuid() })).default([]),
  loadout_presets: z
    .array(
      presetSaveSchema.omit({ placements: true }).extend({ id: z.string().uuid() })
    )
    .default([]),
  placements: z
    .array(placementInputSchema.extend({ preset_id: z.string().uuid() }))
    .default([]),
  home_shelves: z
    .array(homeShelfInputSchema.extend({ id: z.string().uuid() }))
    .optional()
    .default([]),
  home_items: z
    .array(homeItemInputSchema.extend({ id: z.string().uuid() }))
    .optional()
    .default([]),
});

export type PlacementInput = z.infer<typeof placementInputSchema>;

/**
 * Sort placements topologically so parent rows are always inserted before children.
 * Breaks any accidental cycle safely by nulling cyclic parent references.
 */
export function sortPlacementsTopologically<
  T extends { id: string; parent_placement_id: string | null }
>(items: T[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const result: T[] = [];

  const visit = (item: T) => {
    if (visited.has(item.id)) return;
    if (visiting.has(item.id)) return;
    visiting.add(item.id);

    const parentId = item.parent_placement_id;
    if (parentId && byId.has(parentId) && parentId !== item.id) {
      if (visiting.has(parentId)) {
        // Cycle detected: detach from parent
        item = { ...item, parent_placement_id: null };
      } else {
        visit(byId.get(parentId)!);
      }
    }

    visiting.delete(item.id);
    visited.add(item.id);
    result.push(item);
  };

  for (const item of items) {
    visit(item);
  }
  return result;
}
