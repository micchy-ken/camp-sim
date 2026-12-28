import { Router } from 'express';
import { pool } from '../db.js';
import { vehicleInputSchema } from '../types.js';

export const vehiclesRouter = Router();

// GET /api/vehicles
vehiclesRouter.get('/', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM vehicles ORDER BY created_at ASC, name ASC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/vehicles
vehiclesRouter.post('/', async (req, res, next) => {
  try {
    const parsed = vehicleInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vehicle payload', details: parsed.error.flatten() });
      return;
    }
    const v = parsed.data;
    const { rows } = await pool.query(
      `INSERT INTO vehicles (name, cargo_w_cm, cargo_d_cm, cargo_h_cm, notes)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING *`,
      [v.name, v.cargo_w_cm, v.cargo_d_cm, v.cargo_h_cm, v.notes]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/vehicles/:id
vehiclesRouter.put('/:id', async (req, res, next) => {
  try {
    const parsed = vehicleInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vehicle payload', details: parsed.error.flatten() });
      return;
    }
    const v = parsed.data;
    const { rows } = await pool.query(
      `UPDATE vehicles SET
        name = $2,
        cargo_w_cm = $3,
        cargo_d_cm = $4,
        cargo_h_cm = $5,
        notes = $6
       WHERE id = $1
       RETURNING *`,
      [req.params.id, v.name, v.cargo_w_cm, v.cargo_d_cm, v.cargo_h_cm, v.notes]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Vehicle not found' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/vehicles/:id
vehiclesRouter.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM vehicles WHERE id = $1', [
      req.params.id,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: 'Vehicle not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
