// Servicio técnico: recepción de equipos, seguimiento, abonos y entrega.
import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { db, tx, SERVER_ROOT } from '../../db/connection.js';
import { AppError, nextSeq, nowLocal, pad, round2, requireCaja, registrarMovimientoCaja, FORMAS_PAGO, getConfig } from '../../utils/helpers.js';
import { crearVenta } from '../../services/ventas.service.js';
import { enviarCorreo, plantilla } from '../../services/mail.service.js';

const r = Router();
export const ESTADOS = ['RECIBIDO', 'DIAGNOSTICO', 'EN_REPARACION', 'ESPERA_REPUESTO', 'LISTO', 'ENTREGADO', 'CANCELADO'];

const uploadDir = path.join(SERVER_ROOT, 'uploads', 'reparaciones');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(/^image\/(jpeg|png|webp)$/.test(file.mimetype) ? null : new AppError('Solo imágenes JPG, PNG o WEBP'), true),
});

const SELECT = `SELECT r.*, c.nombre AS cliente, c.identificacion, c.telefono AS cliente_telefono, c.email AS cliente_email,
  t.nombre AS tecnico, ROUND(COALESCE(r.costo_final, r.costo_estimado) - r.abonado, 2) AS saldo
  FROM reparaciones r JOIN clientes c ON c.id = r.cliente_id LEFT JOIN usuarios t ON t.id = r.tecnico_id`;

function obtener(id) {
  const rep = db.prepare(`${SELECT} WHERE r.id = ?`).get(id);
  if (!rep) throw new AppError('Orden no encontrada', 404);
  rep.historial = db
    .prepare('SELECT h.*, u.nombre AS usuario FROM reparacion_historial h LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE reparacion_id = ? ORDER BY h.id DESC')
    .all(id);
  rep.pagos = db
    .prepare("SELECT * FROM caja_movimientos WHERE origen = 'REPARACION' AND referencia_id = ? ORDER BY id")
    .all(id);
  return rep;
}

const historial = (id, estado, nota, userId) =>
  db.prepare('INSERT INTO reparacion_historial (reparacion_id, estado, nota, usuario_id, fecha) VALUES (?, ?, ?, ?, ?)').run(id, estado, nota || null, userId, nowLocal());

function cobrar(rep, monto, formaPago, concepto, userId) {
  if (!FORMAS_PAGO.includes(formaPago) || formaPago === 'CREDITO') throw new AppError('Forma de pago inválida');
  const caja = requireCaja();
  registrarMovimientoCaja({ caja_id: caja.id, tipo: 'INGRESO', origen: 'REPARACION', concepto, monto, forma_pago: formaPago, referencia_id: rep.id, usuario_id: userId });
  db.prepare('UPDATE reparaciones SET abonado = ROUND(abonado + ?, 2) WHERE id = ?').run(round2(monto), rep.id);
}

const CAMPOS = ['tipo_equipo', 'marca', 'modelo', 'imei', 'color', 'clave_patron', 'estado_fisico', 'bateria', 'accesorios', 'sim_memoria', 'falla', 'diagnostico', 'observaciones', 'fecha_estimada'];

function limpiar(b = {}) {
  const d = {};
  for (const k of CAMPOS) d[k] = typeof b[k] === 'string' ? b[k].trim() || null : b[k] ?? null;
  d.tipo_equipo = d.tipo_equipo || 'CELULAR';
  d.costo_estimado = round2(b.costo_estimado || 0);
  d.garantia_dias = parseInt(b.garantia_dias ?? 30, 10) || 0;
  d.tecnico_id = b.tecnico_id || null;
  if (!d.marca || !d.modelo) throw new AppError('Marca y modelo del equipo son obligatorios');
  if (!d.falla) throw new AppError('Describa la falla reportada por el cliente');
  if (d.costo_estimado < 0) throw new AppError('Costo inválido');
  return d;
}

// ---------- Consultas ----------
r.get('/', (req, res) => {
  const { estado, q = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (estado === 'ACTIVAS') where.push("r.estado NOT IN ('ENTREGADO','CANCELADO')");
  else if (estado) { where.push('r.estado = ?'); params.push(estado); }
  if (q) {
    where.push('(r.codigo LIKE ? OR c.nombre LIKE ? OR c.identificacion LIKE ? OR r.imei LIKE ? OR r.modelo LIKE ? OR c.telefono LIKE ?)');
    params.push(...Array(6).fill(`%${q}%`));
  }
  res.json(db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY r.id DESC LIMIT 500`).all(...params));
});

r.get('/resumen', (_req, res) => {
  res.json(db.prepare('SELECT estado, COUNT(*) AS total FROM reparaciones GROUP BY estado').all());
});

r.get('/:id', (req, res) => res.json(obtener(req.params.id)));

// ---------- Recepción ----------
r.post('/', (req, res) => {
  const d = limpiar(req.body);
  const abono = round2(req.body.abono || 0);
  if (!req.body.cliente_id) throw new AppError('Seleccione o registre el cliente');
  if (abono > d.costo_estimado && d.costo_estimado > 0) throw new AppError('El abono no puede superar el costo estimado');
  const id = tx(() => {
    const codigo = `RE${pad(nextSeq('sec_reparacion'), 6)}`;
    const nuevo = db
      .prepare(
        `INSERT INTO reparaciones (codigo, cliente_id, usuario_id, fecha_ingreso, ${CAMPOS.join(', ')}, costo_estimado, garantia_dias, tecnico_id)
         VALUES (@codigo, @cliente_id, @usuario_id, @fecha_ingreso, ${CAMPOS.map((c) => '@' + c).join(', ')}, @costo_estimado, @garantia_dias, @tecnico_id)`
      )
      .run({ ...d, codigo, cliente_id: req.body.cliente_id, usuario_id: req.user.id, fecha_ingreso: nowLocal() }).lastInsertRowid;
    historial(nuevo, 'RECIBIDO', 'Equipo recibido en el local', req.user.id);
    if (abono > 0) cobrar({ id: nuevo }, abono, req.body.forma_pago || 'EFECTIVO', `Abono reparación ${codigo}`, req.user.id);
    return nuevo;
  });
  res.status(201).json(obtener(id));
});

r.put('/:id', (req, res) => {
  const rep = obtener(req.params.id);
  if (['ENTREGADO', 'CANCELADO'].includes(rep.estado)) throw new AppError('La orden ya está cerrada');
  const d = limpiar({ ...rep, ...req.body });
  db.prepare(`UPDATE reparaciones SET ${CAMPOS.map((c) => `${c}=@${c}`).join(', ')}, costo_estimado=@costo_estimado, garantia_dias=@garantia_dias, tecnico_id=@tecnico_id, costo_final=@costo_final WHERE id=@id`).run({
    ...d,
    costo_final: req.body.costo_final === '' || req.body.costo_final == null ? rep.costo_final : round2(req.body.costo_final),
    id: rep.id,
  });
  res.json(obtener(rep.id));
});

r.post('/:id/estado', (req, res) => {
  const { estado, nota } = req.body || {};
  if (!ESTADOS.includes(estado) || estado === 'ENTREGADO') throw new AppError('Estado inválido (para entregar use la opción Entregar)');
  const rep = obtener(req.params.id);
  if (['ENTREGADO', 'CANCELADO'].includes(rep.estado)) throw new AppError('La orden ya está cerrada');
  tx(() => {
    db.prepare('UPDATE reparaciones SET estado = ? WHERE id = ?').run(estado, rep.id);
    historial(rep.id, estado, nota, req.user.id);
  });
  res.json(obtener(rep.id));
});

r.post('/:id/abono', (req, res) => {
  const monto = round2(req.body?.monto || 0);
  if (!(monto > 0)) throw new AppError('Monto inválido');
  const rep = obtener(req.params.id);
  if (['ENTREGADO', 'CANCELADO'].includes(rep.estado)) throw new AppError('La orden ya está cerrada');
  tx(() => {
    cobrar(rep, monto, req.body.forma_pago || 'EFECTIVO', `Abono reparación ${rep.codigo}`, req.user.id);
    historial(rep.id, rep.estado, `Abono de $${monto.toFixed(2)}`, req.user.id);
  });
  res.json(obtener(rep.id));
});

/**
 * Entrega del equipo: fija el costo final, cobra el saldo pendiente
 * y opcionalmente emite factura / nota de venta por el servicio.
 */
r.post('/:id/entregar', (req, res) => {
  const rep = obtener(req.params.id);
  if (['ENTREGADO', 'CANCELADO'].includes(rep.estado)) throw new AppError('La orden ya está cerrada');
  const costoFinal = round2(req.body?.costo_final ?? rep.costo_final ?? rep.costo_estimado);
  if (costoFinal < rep.abonado) throw new AppError(`El costo final no puede ser menor a lo ya abonado ($${rep.abonado.toFixed(2)})`);
  const formaPago = req.body?.forma_pago || 'EFECTIVO';
  const documento = req.body?.documento; // 'FACTURA' | 'NOTA_VENTA' | null
  const ventaId = tx(() => {
    db.prepare('UPDATE reparaciones SET costo_final = ? WHERE id = ?').run(costoFinal, rep.id);
    const saldo = round2(costoFinal - rep.abonado);
    if (saldo > 0) cobrar(rep, saldo, formaPago, `Saldo reparación ${rep.codigo}`, req.user.id);
    let vId = null;
    if (documento && costoFinal > 0) {
      vId = crearVenta(
        {
          tipo_documento: documento, cliente_id: rep.cliente_id, forma_pago: formaPago, reparacion_id: rep.id,
          observacion: `Orden de servicio ${rep.codigo}`,
          items: [{ codigo: rep.codigo, descripcion: `Servicio técnico ${rep.marca} ${rep.modelo} - ${rep.diagnostico || rep.falla}`.slice(0, 280), cantidad: 1, precio: costoFinal, aplica_iva: true }],
        },
        req.user,
        { registrarCaja: false } // el cobro ya quedó registrado como abonos/saldo de reparación
      );
    }
    db.prepare("UPDATE reparaciones SET estado = 'ENTREGADO', fecha_entrega = ? WHERE id = ?").run(nowLocal(), rep.id);
    historial(rep.id, 'ENTREGADO', `Entregado al cliente. Total $${costoFinal.toFixed(2)}`, req.user.id);
    return vId;
  });
  res.json({ ...obtener(rep.id), venta_id: ventaId });
});

r.post('/:id/foto', upload.single('foto'), (req, res) => {
  if (!req.file) throw new AppError('No se recibió ninguna imagen');
  const rep = obtener(req.params.id);
  db.prepare('UPDATE reparaciones SET foto = ? WHERE id = ?').run(`/uploads/reparaciones/${req.file.filename}`, rep.id);
  res.json(obtener(rep.id));
});

/** Notifica al cliente por correo el estado de su equipo. */
r.post('/:id/notificar', async (req, res) => {
  const rep = obtener(req.params.id);
  if (!rep.cliente_email) throw new AppError('El cliente no tiene correo registrado');
  const cfg = getConfig();
  const html = plantilla(
    `Orden de servicio ${rep.codigo}`,
    `<p>Hola <b>${rep.cliente}</b>,</p>
     <p>Le informamos el estado de su equipo <b>${rep.marca} ${rep.modelo}</b>: <b style="color:#1d4ed8">${rep.estado.replace('_', ' ')}</b>.</p>
     ${rep.diagnostico ? `<p><b>Diagnóstico:</b> ${rep.diagnostico}</p>` : ''}
     <p><b>Valor:</b> $${Number(rep.costo_final ?? rep.costo_estimado).toFixed(2)} · <b>Abonado:</b> $${rep.abonado.toFixed(2)} · <b>Saldo:</b> $${Number(rep.saldo).toFixed(2)}</p>
     <p style="font-size:12px;color:#6b7280">${cfg.condiciones_reparacion || ''}</p>`
  );
  await enviarCorreo({ to: rep.cliente_email, subject: `Su equipo ${rep.marca} ${rep.modelo} - ${rep.estado.replace('_', ' ')}`, html, tipo: 'REPARACION' });
  res.json({ ok: true });
});

export default r;
