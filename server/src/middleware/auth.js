// Autenticación con JWT y control de acceso por rol.
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/helpers.js';

const SECRET = () => process.env.JWT_SECRET || 'galaxias-tji-dev-secret';

export function firmarToken(usuario) {
  return jwt.sign({ id: usuario.id, nombre: usuario.nombre, usuario: usuario.usuario, rol: usuario.rol }, SECRET(), {
    expiresIn: process.env.JWT_EXPIRES || '12h',
  });
}

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
  if (!token) return next(new AppError('Sesión no iniciada', 401));
  try {
    req.user = jwt.verify(token, SECRET());
    next();
  } catch {
    next(new AppError('Sesión expirada, vuelva a ingresar', 401));
  }
}

/** Permite el acceso solo a los roles indicados. */
export const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.rol) ? next() : next(new AppError('No tiene permisos para esta acción', 403));
