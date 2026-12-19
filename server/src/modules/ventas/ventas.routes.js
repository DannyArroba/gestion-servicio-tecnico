// Ventas: facturas, notas de venta y notas de entrega.
import { Router } from 'express';
import { db } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError, getConfig } from '../../utils/helpers.js';
import { anularVenta, crearVenta, obtenerVenta, TIPOS_DOCUMENTO } from '../../services/ventas.service.js';
import { enviarCorreo, plantilla } from '../../services/mail.service.js';

const r = Router();

r.get('/', (req, res) => {
  const { tipo, desde, hasta, q = '', estado } = req.query;
  const where = ['1=1'];
  const params = [];
  if (tipo) { where.push('v.tipo_documento = ?'); params.push(tipo); }
  if (estado) { where.push('v.estado = ?'); params.push(estado); }
  if (desde) { where.push('date(v.fecha) >= date(?)'); params.push(desde); }
  if (hasta) { where.push('date(v.fecha) <= date(?)'); params.push(hasta); }
  if (q) { where.push('(v.numero LIKE ? OR c.nombre LIKE ? OR c.identificacion LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  res.json(
    db
      .prepare(
        `SELECT v.id, v.tipo_documento, v.numero, v.fecha, v.total, v.forma_pago, v.estado, v.estado_sri, v.cobrado, v.email_enviado,
                c.nombre AS cliente, c.identificacion, c.email AS cliente_email, u.nombre AS vendedor
         FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN usuarios u ON u.id = v.usuario_id
         WHERE ${where.join(' AND ')} ORDER BY v.id DESC LIMIT 500`
      )
      .all(...params)
  );
});

r.get('/:id', (req, res) => res.json(obtenerVenta(req.params.id)));

r.get('/:id/xml', (req, res) => {
  const v = obtenerVenta(req.params.id);
  if (!v.xml) throw new AppError('Este documento no tiene XML (solo las facturas electrónicas)');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${v.clave_acceso}.xml"`);
  res.send(v.xml);
});

r.post('/', (req, res) => {
  const id = crearVenta(req.body, req.user);
  res.status(201).json(obtenerVenta(id));
});

r.post('/:id/anular', requireRole('ADMIN'), (req, res) => {
  anularVenta(req.params.id, req.body?.motivo, req.user);
  res.json(obtenerVenta(req.params.id));
});

/** Envía el comprobante por correo al cliente (o a otro correo indicado). */
r.post('/:id/email', async (req, res) => {
  const v = obtenerVenta(req.params.id);
  const to = (req.body?.email || v.cliente.email || '').trim();
  if (!to) throw new AppError('El cliente no tiene correo registrado');
  const cfg = getConfig();
  const nombreDoc = TIPOS_DOCUMENTO[v.tipo_documento].nombre;
  const filas = v.items
    .map((i) => `<tr><td style="padding:6px;border-bottom:1px solid #eee">${i.cantidad} × ${i.descripcion}</td><td style="padding:6px;border-bottom:1px solid #eee;text-align:right">$${i.total.toFixed(2)}</td></tr>`)
    .join('');
  const html = plantilla(
    `${nombreDoc} N° ${v.numero}`,
    `<p>Estimado(a) <b>${v.cliente.nombre}</b>, adjuntamos el detalle de su ${nombreDoc.toLowerCase()} emitida el ${v.fecha}.</p>
     <table style="width:100%;border-collapse:collapse;font-size:14px">${filas}
       <tr><td style="padding:6px">Subtotal</td><td style="padding:6px;text-align:right">$${(v.subtotal_iva + v.subtotal_0).toFixed(2)}</td></tr>
       <tr><td style="padding:6px">IVA ${cfg.iva_porcentaje}%</td><td style="padding:6px;text-align:right">$${v.iva.toFixed(2)}</td></tr>
       <tr><td style="padding:6px;font-weight:700">TOTAL</td><td style="padding:6px;text-align:right;font-weight:700">$${v.total.toFixed(2)}</td></tr>
     </table>
     ${v.clave_acceso ? `<p style="font-size:12px;color:#6b7280">Clave de acceso: ${v.clave_acceso}</p>` : ''}
     <p>${cfg.mensaje_ticket || ''}</p>`
  );
  const attachments = v.xml ? [{ filename: `${v.clave_acceso}.xml`, content: v.xml }] : [];
  await enviarCorreo({ to, subject: `${nombreDoc} ${v.numero} - ${cfg.nombre_comercial}`, html, attachments, tipo: v.tipo_documento });
  db.prepare('UPDATE ventas SET email_enviado = 1 WHERE id = ?').run(v.id);
  res.json({ ok: true, to });
});

export default r;
