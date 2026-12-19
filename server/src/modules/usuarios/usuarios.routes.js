import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError } from '../../utils/helpers.js';

const r = Router();
const ROLES = ['ADMIN', 'VENDEDOR', 'TECNICO'];

// Lista básica (para seleccionar técnico responsable) disponible para todos
r.get('/tecnicos', (_req, res) => {
  res.json(db.prepare("SELECT id, nombre, rol FROM usuarios WHERE activo = 1 ORDER BY nombre").all());
});

r.use(requireRole('ADMIN'));

r.get('/', (_req, res) => {
  res.json(db.prepare('SELECT id, nombre, usuario, rol, activo, creado FROM usuarios ORDER BY nombre').all());
});

r.post('/', (req, res) => {
  const { nombre, usuario, password, rol } = req.body || {};
  if (!nombre?.trim() || !usuario?.trim()) throw new AppError('Nombre y usuario son obligatorios');
  if (String(password || '').length < 6) throw new AppError('La contraseña debe tener al menos 6 caracteres');
  if (!ROLES.includes(rol)) throw new AppError('Rol inválido');
  const id = db
    .prepare('INSERT INTO usuarios (nombre, usuario, password_hash, rol) VALUES (?, ?, ?, ?)')
    .run(nombre.trim(), usuario.trim(), bcrypt.hashSync(password, 10), rol).lastInsertRowid;
  res.status(201).json({ id });
});

r.put('/:id', (req, res) => {
  const { nombre, usuario, password, rol, activo } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.params.id);
  if (!u) throw new AppError('Usuario no encontrado', 404);
  if (rol && !ROLES.includes(rol)) throw new AppError('Rol inválido');
  if (u.id === req.user.id && (activo === false || (rol && rol !== 'ADMIN'))) {
    throw new AppError('No puede desactivarse ni quitarse el rol de administrador a sí mismo');
  }
  db.prepare('UPDATE usuarios SET nombre = ?, usuario = ?, rol = ?, activo = ? WHERE id = ?').run(
    nombre?.trim() || u.nombre, usuario?.trim() || u.usuario, rol || u.rol, activo === undefined ? u.activo : activo ? 1 : 0, u.id
  );
  if (password) {
    if (password.length < 6) throw new AppError('La contraseña debe tener al menos 6 caracteres');
    db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), u.id);
  }
  res.json({ ok: true });
});

export default r;
