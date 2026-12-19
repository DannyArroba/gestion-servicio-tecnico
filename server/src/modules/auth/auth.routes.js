import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../db/connection.js';
import { firmarToken, requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../utils/helpers.js';

const r = Router();

r.post('/login', (req, res) => {
  const { usuario, password } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE usuario = ?').get(String(usuario || '').trim());
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw new AppError('Usuario o contraseña incorrectos', 401);
  if (!u.activo) throw new AppError('Usuario desactivado', 403);
  const user = { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol };
  res.json({ token: firmarToken(user), user });
});

r.get('/me', requireAuth, (req, res) => res.json(req.user));

r.post('/cambiar-password', requireAuth, (req, res) => {
  const { actual, nueva } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(actual || ''), u.password_hash)) throw new AppError('La contraseña actual no es correcta');
  if (String(nueva || '').length < 6) throw new AppError('La nueva contraseña debe tener al menos 6 caracteres');
  db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(nueva, 10), u.id);
  res.json({ ok: true });
});

export default r;
