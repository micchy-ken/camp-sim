import { Router } from 'express';
import { pool } from '../db.js';
import { gearInputSchema } from '../types.js';

export const gearRouter = Router();

// GET /api/gear
gearRouter.get('/', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM gear_catalog ORDER BY created_at ASC, name ASC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/gear/:id
gearRouter.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM gear_catalog WHERE id = $1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Gear not found' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/gear
gearRouter.post('/', async (req, res, next) => {
  try {
    const parsed = gearInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid gear payload', details: parsed.error.flatten() });
      return;
    }
    const g = parsed.data;
    const { rows } = await pool.query(
      `INSERT INTO gear_catalog (
        name, category, shape_preset, model_path, color,
        packed_w_cm, packed_d_cm, packed_h_cm,
        deployed_w_cm, deployed_d_cm, deployed_h_cm,
        can_contain_loading, can_contain_setup,
        storage_tier,
        is_light_source, light_color, light_intensity,
        owned_qty, home_location, notes
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20
      ) RETURNING *`,
      [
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
        g.can_contain_loading || g.storage_tier === 'large' || g.storage_tier === 'medium',
        g.can_contain_setup || g.storage_tier === 'large' || g.storage_tier === 'medium',
        g.storage_tier,
        g.is_light_source,
        g.light_color,
        g.light_intensity,
        g.owned_qty,
        g.home_location,
        g.notes,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/gear/:id
gearRouter.put('/:id', async (req, res, next) => {
  try {
    const parsed = gearInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid gear payload', details: parsed.error.flatten() });
      return;
    }
    const g = parsed.data;
    const { rows } = await pool.query(
      `UPDATE gear_catalog SET
        name = $2,
        category = $3,
        shape_preset = $4,
        model_path = $5,
        color = $6,
        packed_w_cm = $7,
        packed_d_cm = $8,
        packed_h_cm = $9,
        deployed_w_cm = $10,
        deployed_d_cm = $11,
        deployed_h_cm = $12,
        can_contain_loading = $13,
        can_contain_setup = $14,
        storage_tier = $15,
        is_light_source = $16,
        light_color = $17,
        light_intensity = $18,
        owned_qty = $19,
        home_location = $20,
        notes = $21
      WHERE id = $1
      RETURNING *`,
      [
        req.params.id,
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
        g.can_contain_loading || g.storage_tier === 'large' || g.storage_tier === 'medium',
        g.can_contain_setup || g.storage_tier === 'large' || g.storage_tier === 'medium',
        g.storage_tier,
        g.is_light_source,
        g.light_color,
        g.light_intensity,
        g.owned_qty,
        g.home_location,
        g.notes,
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Gear not found' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/gear/:id
gearRouter.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM gear_catalog WHERE id = $1', [
      req.params.id,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: 'Gear not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
