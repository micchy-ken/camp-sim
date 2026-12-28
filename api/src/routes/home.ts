import { Router } from 'express';
import { pool } from '../db.js';
import { homeItemInputSchema, homeShelfInputSchema } from '../types.js';

export const homeRouter = Router();

// GET /api/home
homeRouter.get('/', async (_req, res, next) => {
  try {
    const [shelvesRes, itemsRes] = await Promise.all([
      pool.query('SELECT * FROM home_shelves ORDER BY created_at ASC'),
      pool.query('SELECT * FROM home_items ORDER BY created_at ASC'),
    ]);
    res.json({
      shelves: shelvesRes.rows,
      items: itemsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/home/shelves
homeRouter.post('/shelves', async (req, res, next) => {
  try {
    const parsed = homeShelfInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shelf payload', details: parsed.error.flatten() });
      return;
    }
    const s = parsed.data;
    const { rows } = await pool.query(
      `INSERT INTO home_shelves (
        name, pos_x, pos_z, rot_y, width_cm, depth_cm, height_cm, tiers, style
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *`,
      [s.name, s.pos_x, s.pos_z, s.rot_y, s.width_cm, s.depth_cm, s.height_cm, s.tiers, s.style]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/home/shelves/:id
homeRouter.put('/shelves/:id', async (req, res, next) => {
  try {
    const parsed = homeShelfInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shelf payload', details: parsed.error.flatten() });
      return;
    }
    const s = parsed.data;
    const { rows } = await pool.query(
      `UPDATE home_shelves SET
        name = $2,
        pos_x = $3,
        pos_z = $4,
        rot_y = $5,
        width_cm = $6,
        depth_cm = $7,
        height_cm = $8,
        tiers = $9,
        style = $10
      WHERE id = $1
      RETURNING *`,
      [
        req.params.id,
        s.name,
        s.pos_x,
        s.pos_z,
        s.rot_y,
        s.width_cm,
        s.depth_cm,
        s.height_cm,
        s.tiers,
        s.style,
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Shelf not found' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/home/shelves/:id
homeRouter.delete('/shelves/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM home_shelves WHERE id = $1', [
      req.params.id,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: 'Shelf not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// POST /api/home/items
homeRouter.post('/items', async (req, res, next) => {
  try {
    const parsed = homeItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid home item payload', details: parsed.error.flatten() });
      return;
    }
    const it = parsed.data;
    const { rows } = await pool.query(
      `INSERT INTO home_items (
        gear_id, shelf_id, parent_home_item_id, tier_index, label, display_state,
        pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config, memory
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        it.gear_id,
        it.shelf_id ?? null,
        it.parent_home_item_id ?? null,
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
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/home/items/:id
homeRouter.put('/items/:id', async (req, res, next) => {
  try {
    const parsed = homeItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid home item payload', details: parsed.error.flatten() });
      return;
    }
    const it = parsed.data;
    const { rows } = await pool.query(
      `UPDATE home_items SET
        gear_id = $2,
        shelf_id = $3,
        parent_home_item_id = $4,
        tier_index = $5,
        label = $6,
        display_state = $7,
        pos_x = $8,
        pos_y = $9,
        pos_z = $10,
        rot_y = $11,
        color_override = $12,
        is_lit = $13,
        config = $14,
        memory = $15
      WHERE id = $1
      RETURNING *`,
      [
        req.params.id,
        it.gear_id,
        it.shelf_id ?? null,
        it.parent_home_item_id ?? null,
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
    if (rows.length === 0) {
      res.status(404).json({ error: 'Home item not found' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/home/items/:id
homeRouter.delete('/items/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM home_items WHERE id = $1', [
      req.params.id,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: 'Home item not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
