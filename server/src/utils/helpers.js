// Utilidades compartidas por todos los módulos del servidor.
import { db } from '../db/connection.js';

/** Error de negocio con código HTTP (400 por defecto). */
export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const pad = (n, len) => String(n).padStart(len, '0');

/** Fecha/hora local en formato 'YYYY-MM-DD HH:MM:SS' (igual que SQLite localtime). */
export function nowLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)} ${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:${pad(d.getSeconds(), 2)}`;
}
export const today = () => nowLocal().slice(0, 10);

// ---------- Configuración ----------
export function getConfig() {
  const rows = db.prepare('SELECT clave, valor FROM config').all();
  return Object.fromEntries(rows.map((r) => [r.clave, r.valor ?? '']));
}

export function setConfig(values) {
  const stmt = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor');
  for (const [k, v] of Object.entries(values)) stmt.run(k, v == null ? '' : String(v));
}

/** Incrementa y devuelve el siguiente secuencial (usar dentro de una transacción). */
export function nextSeq(clave) {
  const actual = Number(db.prepare('SELECT valor FROM config WHERE clave = ?').get(clave)?.valor || 0);
  const siguiente = actual + 1;
  setConfig({ [clave]: siguiente });
  return siguiente;
}

// ---------- Validaciones Ecuador ----------
export function validarCedula(c) {
  if (!/^\d{10}$/.test(c)) return false;
  const prov = Number(c.slice(0, 2));
  if (!((prov >= 1 && prov <= 24) || prov === 30)) return false;
  if (Number(c[2]) >= 6) return false;
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(c[i]) * (i % 2 === 0 ? 2 : 1);
    if (d > 9) d -= 9;
    suma += d;
  }
  return (10 - (suma % 10)) % 10 === Number(c[9]);
}

export function validarIdentificacion(tipo, id) {
  switch (tipo) {
    case '05':
      return validarCedula(id) || 'Cédula inválida (verifique los 10 dígitos)';
    case '04':
      if (!/^\d{13}$/.test(id) || !id.endsWith('001')) return 'RUC inválido: debe tener 13 dígitos y terminar en 001';
      return true;
    case '06':
      return id.length >= 5 || 'Pasaporte inválido';
    case '07':
      return id === '9999999999999' || 'Consumidor final debe ser 9999999999999';
    default:
      return 'Tipo de identificación inválido';
  }
}

export const esEmail = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Caja abierta actual (o undefined). */
export function cajaAbierta() {
  return db.prepare("SELECT * FROM cajas WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1").get();
}

export function requireCaja() {
  const caja = cajaAbierta();
  if (!caja) throw new AppError('La caja está cerrada. Abra la caja en el módulo Caja para registrar cobros.');
  return caja;
}

export function registrarMovimientoCaja({ caja_id, tipo, origen, concepto, monto, forma_pago = 'EFECTIVO', referencia_id = null, usuario_id }) {
  return db
    .prepare(
      `INSERT INTO caja_movimientos (caja_id, tipo, origen, concepto, monto, forma_pago, referencia_id, usuario_id, fecha)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(caja_id, tipo, origen, concepto, round2(monto), forma_pago, referencia_id, usuario_id, nowLocal());
}

export const FORMAS_PAGO = ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'DEUNA', 'CREDITO'];
