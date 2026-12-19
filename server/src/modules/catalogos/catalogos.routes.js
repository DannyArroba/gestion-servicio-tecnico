// Catálogos simples: categorías y marcas.
import { Router } from 'express';
import { db } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError } from '../../utils/helpers.js';

const r = Router();
const TABLAS = { categorias: 'categorias', marcas: 'marcas' };

r.get('/:tabla', (req, res) => {
  const t = TABLAS[req.params.tabla];
  if (!t) throw new AppError('Catálogo inválido', 404);
  res.json(
    db.prepare(`SELECT x.id, x.nombre, (SELECT COUNT(*) FROM productos p WHERE p.${t === 'categorias' ? 'categoria_id' : 'marca_id'} = x.id) AS productos FROM ${t} x ORDER BY x.nombre`).all()
  );
});

r.post('/:tabla', requireRole('ADMIN', 'VENDEDOR'), (req, res) => {
  const t = TABLAS[req.params.tabla];
  if (!t) throw new AppError('Catálogo inválido', 404);
  const nombre = String(req.body?.nombre || '').trim();
  if (!nombre) throw new AppError('El nombre es obligatorio');
  const id = db.prepare(`INSERT INTO ${t} (nombre) VALUES (?)`).run(nombre).lastInsertRowid;
  res.status(201).json({ id, nombre });
});

r.delete('/:tabla/:id', requireRole('ADMIN'), (req, res) => {
  const t = TABLAS[req.params.tabla];
  if (!t) throw new AppError('Catálogo inválido', 404);
  db.prepare(`DELETE FROM ${t} WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

export default r;
