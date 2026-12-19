// Recargas de saldo celular (Claro, Movistar, CNT, Tuenti...).
import { Router } from 'express';
import { db, tx } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError, nowLocal, registrarMovimientoCaja, requireCaja, round2, today, FORMAS_PAGO } from '../../utils/helpers.js';

const r = Router();
export const OPERADORAS = ['CLARO', 'MOVISTAR', 'CNT', 'TUENTI', 'MAXIPLUS', 'OTRA'];

r.get('/', (req, res) => {
  const desde = req.query.desde || today();
  const hasta = req.query.hasta || today();
  const rows = db
    .prepare(
      `SELECT r.*, u.nombre AS usuario FROM recargas r LEFT JOIN usuarios u ON u.id = r.usuario_id
       WHERE date(r.fecha) BETWEEN date(?) AND date(?) ORDER BY r.id DESC`
    )
    .all(desde, hasta);
  const ok = rows.filter((x) => x.estado === 'REALIZADA');
  res.json({
    recargas: rows,
    total: round2(ok.reduce((s, x) => s + x.monto, 0)),
    comision: round2(ok.reduce((s, x) => s + x.comision, 0)),
    por_operadora: OPERADORAS.map((o) => ({ operadora: o, total: round2(ok.filter((x) => x.operadora === o).reduce((s, x) => s + x.monto, 0)) })).filter((x) => x.total > 0),
  });
});

r.post('/', (req, res) => {
  const { operadora, numero, monto, comision = 0, forma_pago = 'EFECTIVO' } = req.body || {};
  if (!OPERADORAS.includes(operadora)) throw new AppError('Seleccione la operadora');
  const num = String(numero || '').replace(/\D/g, '');
  if (!/^09\d{8}$/.test(num)) throw new AppError('Número celular inválido (10 dígitos, empieza con 09)');
  const valor = round2(monto);
  if (!(valor > 0) || valor > 200) throw new AppError('Monto de recarga inválido');
  if (!FORMAS_PAGO.includes(forma_pago) || forma_pago === 'CREDITO') throw new AppError('Forma de pago inválida');
  const id = tx(() => {
    const caja = requireCaja();
    const nuevo = db
      .prepare('INSERT INTO recargas (operadora, numero, monto, comision, forma_pago, caja_id, usuario_id, fecha) VALUES (?,?,?,?,?,?,?,?)')
      .run(operadora, num, valor, round2(comision), forma_pago, caja.id, req.user.id, nowLocal()).lastInsertRowid;
    registrarMovimientoCaja({ caja_id: caja.id, tipo: 'INGRESO', origen: 'RECARGA', concepto: `Recarga ${operadora} ${num}`, monto: valor, forma_pago, referencia_id: nuevo, usuario_id: req.user.id });
    return nuevo;
  });
  res.status(201).json(db.prepare('SELECT * FROM recargas WHERE id = ?').get(id));
});

r.post('/:id/anular', requireRole('ADMIN'), (req, res) => {
  tx(() => {
    const rec = db.prepare('SELECT * FROM recargas WHERE id = ?').get(req.params.id);
    if (!rec) throw new AppError('Recarga no encontrada', 404);
    if (rec.estado === 'ANULADA') throw new AppError('Ya está anulada');
    const caja = requireCaja();
    db.prepare("UPDATE recargas SET estado = 'ANULADA' WHERE id = ?").run(rec.id);
    registrarMovimientoCaja({ caja_id: caja.id, tipo: 'EGRESO', origen: 'ANULACION', concepto: `Anulación recarga ${rec.operadora} ${rec.numero}`, monto: rec.monto, forma_pago: rec.forma_pago, referencia_id: rec.id, usuario_id: req.user.id });
  });
  res.json({ ok: true });
});

export default r;
