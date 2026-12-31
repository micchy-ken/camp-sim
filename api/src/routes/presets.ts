import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { presetSaveSchema, sortPlacementsTopologically } from '../types.js';

export const presetsRouter = Router();

// GET /api/presets
presetsRouter.get('/', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*,
        v.name AS vehicle_name,
        (SELECT COUNT(*)::int FROM placements pl WHERE pl.preset_id = p.id AND pl.mode = 'loading') AS loading_count,
        (SELECT COUNT(*)::int FROM placements pl WHERE pl.preset_id = p.id AND pl.mode = 'setup') AS setup_count
       FROM loadout_presets p
       LEFT JOIN vehicles v ON v.id = p.vehicle_id
       ORDER BY p.updated_at DESC, p.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/presets/:id
presetsRouter.get('/:id', async (req, res, next) => {
  try {
    const presetRes = await pool.query(
      'SELECT * FROM loadout_presets WHERE id = $1',
      [req.params.id]
    );
    if (presetRes.rows.length === 0) {
      res.status(404).json({ error: 'Preset not found' });
      return;
    }
    const placementsRes = await pool.query(
      'SELECT * FROM placements WHERE preset_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    res.json({
      ...presetRes.rows[0],
      placements: placementsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/presets
presetsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = presetSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preset payload', details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;

    const saved = await withTransaction(async (client) => {
      const presetRes = await client.query(
        `INSERT INTO loadout_presets (
          name, description, vehicle_id,
          cargo_w_cm, cargo_d_cm, cargo_h_cm,
          site_type, location_type, weather, time_of_day, snow_depth_cm, site_car
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING *`,
        [
          data.name,
          data.description,
          data.vehicle_id ?? null,
          data.cargo_w_cm,
          data.cargo_d_cm,
          data.cargo_h_cm,
          data.site_type,
          data.location_type,
          data.weather,
          data.time_of_day,
          data.snow_depth_cm,
          JSON.stringify(data.site_car ?? {}),
        ]
      );
      const preset = presetRes.rows[0];

      const ordered = sortPlacementsTopologically(data.placements ?? []);
      const validIds = new Set(ordered.map((p) => p.id));

      for (const pl of ordered) {
        const safeParent =
          pl.parent_placement_id && validIds.has(pl.parent_placement_id)
            ? pl.parent_placement_id
            : null;
        await client.query(
          `INSERT INTO placements (
            id, preset_id, gear_id, mode, parent_placement_id, label,
            pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            pl.id,
            preset.id,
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

      const placementsRes = await client.query(
        'SELECT * FROM placements WHERE preset_id = $1 ORDER BY created_at ASC',
        [preset.id]
      );
      return { ...preset, placements: placementsRes.rows };
    });

    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

// PUT /api/presets/:id (save preset metadata + optionally replace placements)
presetsRouter.put('/:id', async (req, res, next) => {
  try {
    const parsed = presetSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preset payload', details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const presetId = req.params.id;

    const saved = await withTransaction(async (client) => {
      const presetRes = await client.query(
        `UPDATE loadout_presets SET
          name = $2,
          description = $3,
          vehicle_id = $4,
          cargo_w_cm = $5,
          cargo_d_cm = $6,
          cargo_h_cm = $7,
          site_type = $8,
          location_type = $9,
          weather = $10,
          time_of_day = $11,
          snow_depth_cm = $12,
          site_car = $13
        WHERE id = $1
        RETURNING *`,
        [
          presetId,
          data.name,
          data.description,
          data.vehicle_id ?? null,
          data.cargo_w_cm,
          data.cargo_d_cm,
          data.cargo_h_cm,
          data.site_type,
          data.location_type,
          data.weather,
          data.time_of_day,
          data.snow_depth_cm,
          JSON.stringify(data.site_car ?? {}),
        ]
      );

      if (presetRes.rows.length === 0) {
        return null;
      }

      if (data.placements !== undefined) {
        await client.query('DELETE FROM placements WHERE preset_id = $1', [presetId]);
        const ordered = sortPlacementsTopologically(data.placements);
        const validIds = new Set(ordered.map((p) => p.id));

        for (const pl of ordered) {
          const safeParent =
            pl.parent_placement_id && validIds.has(pl.parent_placement_id)
              ? pl.parent_placement_id
              : null;
          await client.query(
            `INSERT INTO placements (
              id, preset_id, gear_id, mode, parent_placement_id, label,
              pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [
              pl.id,
              presetId,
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
      }

      const placementsRes = await client.query(
        'SELECT * FROM placements WHERE preset_id = $1 ORDER BY created_at ASC',
        [presetId]
      );
      return { ...presetRes.rows[0], placements: placementsRes.rows };
    });

    if (!saved) {
      res.status(404).json({ error: 'Preset not found' });
      return;
    }
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/presets/:id
presetsRouter.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM loadout_presets WHERE id = $1', [
      req.params.id,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: 'Preset not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
