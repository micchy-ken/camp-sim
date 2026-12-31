import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { importPayloadSchema, sortPlacementsTopologically } from '../types.js';

export const transferRouter = Router();

// GET /api/export  (optional query ?presetId=<uuid>)
transferRouter.get('/export', async (req, res, next) => {
  try {
    const presetId = typeof req.query.presetId === 'string' ? req.query.presetId : undefined;

    const gearRes = await pool.query('SELECT * FROM gear_catalog ORDER BY created_at ASC');
    const presetsRes = presetId
      ? await pool.query('SELECT * FROM loadout_presets WHERE id = $1', [presetId])
      : await pool.query('SELECT * FROM loadout_presets ORDER BY created_at ASC');
    const placementsRes = presetId
      ? await pool.query('SELECT * FROM placements WHERE preset_id = $1 ORDER BY created_at ASC', [
          presetId,
        ])
      : await pool.query('SELECT * FROM placements ORDER BY created_at ASC');
    const [shelvesRes, homeItemsRes, vehiclesRes] = await Promise.all([
      pool.query('SELECT * FROM home_shelves ORDER BY created_at ASC'),
      pool.query('SELECT * FROM home_items ORDER BY created_at ASC'),
      pool.query('SELECT * FROM vehicles ORDER BY created_at ASC'),
    ]);

    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      vehicles: vehiclesRes.rows,
      gear_catalog: gearRes.rows,
      loadout_presets: presetsRes.rows,
      placements: placementsRes.rows,
      home_shelves: shelvesRes.rows,
      home_items: homeItemsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/import
transferRouter.post('/import', async (req, res, next) => {
  try {
    const parsed = importPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid import JSON', details: parsed.error.flatten() });
      return;
    }
    const {
      mode,
      vehicles,
      gear_catalog,
      loadout_presets,
      placements,
      home_shelves,
      home_items,
    } = parsed.data;

    const summary = await withTransaction(async (client) => {
      if (mode === 'replace') {
        await client.query('DELETE FROM home_items');
        await client.query('DELETE FROM home_shelves');
        await client.query('DELETE FROM placements');
        await client.query('DELETE FROM loadout_presets');
        await client.query('DELETE FROM vehicles');
        await client.query('DELETE FROM gear_catalog');
      }

      for (const v of vehicles) {
        await client.query(
          `INSERT INTO vehicles (id, name, cargo_w_cm, cargo_d_cm, cargo_h_cm, notes)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             cargo_w_cm = EXCLUDED.cargo_w_cm,
             cargo_d_cm = EXCLUDED.cargo_d_cm,
             cargo_h_cm = EXCLUDED.cargo_h_cm,
             notes = EXCLUDED.notes`,
          [v.id, v.name, v.cargo_w_cm, v.cargo_d_cm, v.cargo_h_cm, v.notes]
        );
      }

      for (const g of gear_catalog) {
        await client.query(
          `INSERT INTO gear_catalog (
            id, name, category, shape_preset, model_path, color,
            packed_w_cm, packed_d_cm, packed_h_cm,
            deployed_w_cm, deployed_d_cm, deployed_h_cm,
            can_contain_loading, can_contain_setup,
            storage_tier,
            is_light_source, light_color, light_intensity,
            owned_qty, home_location, notes
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            category = EXCLUDED.category,
            shape_preset = EXCLUDED.shape_preset,
            model_path = EXCLUDED.model_path,
            color = EXCLUDED.color,
            packed_w_cm = EXCLUDED.packed_w_cm,
            packed_d_cm = EXCLUDED.packed_d_cm,
            packed_h_cm = EXCLUDED.packed_h_cm,
            deployed_w_cm = EXCLUDED.deployed_w_cm,
            deployed_d_cm = EXCLUDED.deployed_d_cm,
            deployed_h_cm = EXCLUDED.deployed_h_cm,
            can_contain_loading = EXCLUDED.can_contain_loading,
            can_contain_setup = EXCLUDED.can_contain_setup,
            storage_tier = EXCLUDED.storage_tier,
            is_light_source = EXCLUDED.is_light_source,
            light_color = EXCLUDED.light_color,
            light_intensity = EXCLUDED.light_intensity,
            owned_qty = EXCLUDED.owned_qty,
            home_location = EXCLUDED.home_location,
            notes = EXCLUDED.notes`,
          [
            g.id,
            g.name,
            g.category,
            g.shape_preset,
            g.model_path ?? null,
            g.color,
            g.packed_w_cm,
            g.packed_d_cm,
            g.packed_h_cm,
            g.deployed_w_cm,
            g.deployed_d_cm,
            g.deployed_h_cm,
            g.can_contain_loading,
            g.can_contain_setup,
            g.storage_tier,
            g.is_light_source,
            g.light_color,
            g.light_intensity,
            g.owned_qty,
            g.home_location,
            g.notes,
          ]
        );
      }

      for (const p of loadout_presets) {
        await client.query(
          `INSERT INTO loadout_presets (
            id, name, description, vehicle_id,
            cargo_w_cm, cargo_d_cm, cargo_h_cm,
            site_type, location_type, weather, time_of_day, snow_depth_cm, site_car
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            vehicle_id = EXCLUDED.vehicle_id,
            cargo_w_cm = EXCLUDED.cargo_w_cm,
            cargo_d_cm = EXCLUDED.cargo_d_cm,
            cargo_h_cm = EXCLUDED.cargo_h_cm,
            site_type = EXCLUDED.site_type,
            location_type = EXCLUDED.location_type,
            weather = EXCLUDED.weather,
            time_of_day = EXCLUDED.time_of_day,
            snow_depth_cm = EXCLUDED.snow_depth_cm,
            site_car = EXCLUDED.site_car`,
          [
            p.id,
            p.name,
            p.description,
            p.vehicle_id ?? null,
            p.cargo_w_cm,
            p.cargo_d_cm,
            p.cargo_h_cm,
            p.site_type,
            p.location_type,
            p.weather,
            p.time_of_day,
            p.snow_depth_cm,
            JSON.stringify(p.site_car ?? {}),
          ]
        );
      }

      // If merging, clear existing placements for imported presets to avoid stale orphans
      if (mode === 'merge' && loadout_presets.length > 0) {
        const presetIds = loadout_presets.map((p) => p.id);
        await client.query('DELETE FROM placements WHERE preset_id = ANY($1::uuid[])', [
          presetIds,
        ]);
      }

      const ordered = sortPlacementsTopologically(placements);
      const validIds = new Set(ordered.map((pl) => pl.id));

      for (const pl of ordered) {
        const safeParent =
          pl.parent_placement_id && validIds.has(pl.parent_placement_id)
            ? pl.parent_placement_id
            : null;
        await client.query(
          `INSERT INTO placements (
            id, preset_id, gear_id, mode, parent_placement_id, label,
            pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
          ON CONFLICT (id) DO UPDATE SET
            preset_id = EXCLUDED.preset_id,
            gear_id = EXCLUDED.gear_id,
            mode = EXCLUDED.mode,
            parent_placement_id = EXCLUDED.parent_placement_id,
            label = EXCLUDED.label,
            pos_x = EXCLUDED.pos_x,
            pos_y = EXCLUDED.pos_y,
            pos_z = EXCLUDED.pos_z,
            rot_y = EXCLUDED.rot_y,
            color_override = EXCLUDED.color_override,
            is_lit = EXCLUDED.is_lit,
            config = EXCLUDED.config`,
          [
            pl.id,
            pl.preset_id,
            pl.gear_id,
            pl.mode,
            safeParent,
            pl.label,
            pl.pos_x,
            pl.pos_y,
            pl.pos_z,
            pl.rot_y,
            pl.color_override ?? null,
            pl.is_lit,
            JSON.stringify(pl.config ?? {}),
          ]
        );
      }

      for (const s of home_shelves) {
        await client.query(
          `INSERT INTO home_shelves (
            id, name, pos_x, pos_z, rot_y, width_cm, depth_cm, height_cm, tiers, style
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            pos_x = EXCLUDED.pos_x,
            pos_z = EXCLUDED.pos_z,
            rot_y = EXCLUDED.rot_y,
            width_cm = EXCLUDED.width_cm,
            depth_cm = EXCLUDED.depth_cm,
            height_cm = EXCLUDED.height_cm,
            tiers = EXCLUDED.tiers,
            style = EXCLUDED.style`,
          [s.id, s.name, s.pos_x, s.pos_z, s.rot_y, s.width_cm, s.depth_cm, s.height_cm, s.tiers, s.style]
        );
      }

      const orderedHome = sortPlacementsTopologically(
        home_items.map((it) => ({
          ...it,
          parent_placement_id: it.parent_home_item_id ?? null,
        }))
      );
      const validHomeIds = new Set(orderedHome.map((h) => h.id));

      for (const it of orderedHome) {
        const safeParent =
          it.parent_home_item_id && validHomeIds.has(it.parent_home_item_id)
            ? it.parent_home_item_id
            : null;
        await client.query(
          `INSERT INTO home_items (
            id, gear_id, shelf_id, parent_home_item_id, tier_index, label, display_state,
            pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config, memory
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
          ON CONFLICT (id) DO UPDATE SET
            gear_id = EXCLUDED.gear_id,
            shelf_id = EXCLUDED.shelf_id,
            parent_home_item_id = EXCLUDED.parent_home_item_id,
            tier_index = EXCLUDED.tier_index,
            label = EXCLUDED.label,
            display_state = EXCLUDED.display_state,
            pos_x = EXCLUDED.pos_x,
            pos_y = EXCLUDED.pos_y,
            pos_z = EXCLUDED.pos_z,
            rot_y = EXCLUDED.rot_y,
            color_override = EXCLUDED.color_override,
            is_lit = EXCLUDED.is_lit,
            config = EXCLUDED.config,
            memory = EXCLUDED.memory`,
          [
            it.id,
            it.gear_id,
            it.shelf_id ?? null,
            safeParent,
            it.tier_index,
            it.label,
            it.display_state,
            it.pos_x,
            it.pos_y,
            it.pos_z,
            it.rot_y,
            it.color_override ?? null,
            it.is_lit,
            JSON.stringify(it.config ?? {}),
            JSON.stringify(it.memory ?? {}),
          ]
        );
      }

      return {
        importedGear: gear_catalog.length,
        importedPresets: loadout_presets.length,
        importedPlacements: ordered.length,
        importedShelves: home_shelves.length,
        importedHomeItems: home_items.length,
      };
    });

    res.json({ ok: true, ...summary });
  } catch (err) {
    next(err);
  }
});
