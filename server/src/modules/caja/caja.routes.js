// Caja: apertura, ingresos/egresos manuales y cierre con cuadre de efectivo.
import { Router } from 'express';
import { db, tx } from '../../db/connection.js';
import { AppError, cajaAbierta, nowLocal, registrarMovimientoCaja, requireCaja, round2, FORMAS_PAGO } from '../../utils/helpers.js';

const r = Router();

/** Calcula los totales de una caja. */
function resumen(caja) {
  const movs = db
    .prepare(
      `SELECT m.*, u.nombre AS usuario FROM caja_movimientos m LEFT JOIN usuarios u ON u.id = m.usuario_id
       WHERE m.caja_id = ? ORDER BY m.id DESC`
    )
    .all(caja.id);
  const sum = (f) => round2(movs.filter(f).reduce((s, m) => s + m.monto, 0));
  const porFormaPago = {};
  for (const fp of FORMAS_PAGO) {
    const ing = sum((m) => m.forma_pago === fp && m.tipo === 'INGRESO');
    const egr = sum((m) => m.forma_pago === fp && m.tipo === 'EGRESO');
    if (ing || egr) porFormaPago[fp] = round2(ing - egr);
  }
  const porOrigen = {};
  for (const m of movs) {
    const k = `${m.tipo}_${m.origen}`;
    porOrigen[k] = round2((porOrigen[k] || 0) + m.monto);
  }
  const ingresos = sum((m) => m.tipo === 'INGRESO');
  const egresos = sum((m) => m.tipo === 'EGRESO');
  const efectivoEsperado = round2(
    caja.monto_apertura + sum((m) => m.tipo === 'INGRESO' && m.forma_pago === 'EFECTIVO') - sum((m) => m.tipo === 'EGRESO' && m.forma_pago === 'EFECTIVO')
  );
  return { ...caja, movimientos: movs, ingresos, egresos, saldo: round2(caja.monto_apertura + ingresos - egresos), efectivo_esperado: efectivoEsperado, por_forma_pago: porFormaPago, por_origen: porOrigen };
}

r.get('/actual', (_req, res) => {
  const caja = cajaAbierta();
  res.json(caja ? resumen(caja) : null);
});

r.get('/historial', (_req, res) => {
  res.json(
    db
      .prepare(
        `SELECT c.*, u.nombre AS usuario, uc.nombre AS usuario_cierre FROM cajas c
         JOIN usuarios u ON u.id = c.usuario_id LEFT JOIN usuarios uc ON uc.id = c.usuario_cierre_id
         ORDER BY c.id DESC LIMIT 100`
      )
      .all()
  );
});

r.get('/:id', (req, res) => {
  const caja = db.prepare('SELECT * FROM cajas WHERE id = ?').get(req.params.id);
  if (!caja) throw new AppError('Caja no encontrada', 404);
  res.json(resumen(caja));
});

r.post('/abrir', (req, res) => {
  const monto = round2(req.body?.monto_apertura || 0);
  if (monto < 0) throw new AppError('Monto inválido');
  const id = tx(() => {
    if (cajaAbierta()) throw new AppError('Ya existe una caja abierta');
    return db.prepare('INSERT INTO cajas (usuario_id, monto_apertura, fecha_apertura) VALUES (?, ?, ?)').run(req.user.id, monto, nowLocal()).lastInsertRowid;
  });
  res.status(201).json(resumen(db.prepare('SELECT * FROM cajas WHERE id = ?').get(id)));
});

/** Ingreso o egreso manual (ej. pago a proveedor, gasto de almuerzo, retiro). */
r.post('/movimiento', (req, res) => {
  const { tipo, concepto, monto, forma_pago = 'EFECTIVO' } = req.body || {};
  if (!['INGRESO', 'EGRESO'].includes(tipo)) throw new AppError('Tipo inválido');
  if (!concepto?.trim()) throw new AppError('Indique el concepto');
  if (!(Number(monto) > 0)) throw new AppError('Monto inválido');
  const caja = requireCaja();
  registrarMovimientoCaja({ caja_id: caja.id, tipo, origen: 'MANUAL', concepto: concepto.trim(), monto, forma_pago, usuario_id: req.user.id });
  res.json(resumen(caja));
});

r.post('/cerrar', (req, res) => {
  const fisico = round2(req.body?.monto_fisico ?? -1);
  if (fisico < 0) throw new AppError('Ingrese el efectivo contado físicamente');
  const cerrada = tx(() => {
    const caja = requireCaja();
    const s = resumen(caja);
    db.prepare(
      `UPDATE cajas SET estado='CERRADA', fecha_cierre=?, usuario_cierre_id=?, total_ingresos=?, total_egresos=?,
        efectivo_esperado=?, monto_fisico=?, diferencia=?, observacion=? WHERE id=?`
    ).run(nowLocal(), req.user.id, s.ingresos, s.egresos, s.efectivo_esperado, fisico, round2(fisico - s.efectivo_esperado), req.body?.observacion || null, caja.id);
    return db.prepare('SELECT * FROM cajas WHERE id = ?').get(caja.id);
  });
  res.json(resumen(cerrada));
});

export default r;
