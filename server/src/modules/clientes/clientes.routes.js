// Clientes: datos de contacto, historial y envío de correos.
import { Router } from 'express';
import { db } from '../../db/connection.js';
import { CONSUMIDOR_FINAL } from '../../db/init.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError, esEmail, validarIdentificacion } from '../../utils/helpers.js';
import { enviarCorreo, plantilla } from '../../services/mail.service.js';

const r = Router();

function limpiar(b = {}) {
  const d = {
    tipo_identificacion: b.tipo_identificacion || '05',
    identificacion: String(b.identificacion || '').trim().toUpperCase(),
    nombre: String(b.nombre || '').trim().toUpperCase(),
    telefono: b.telefono?.trim() || null,
    email: b.email?.trim().toLowerCase() || null,
    direccion: b.direccion?.trim() || null,
    acepta_correos: b.acepta_correos === false ? 0 : 1,
    notas: b.notas?.trim() || null,
  };
  if (!d.nombre) throw new AppError('El nombre del cliente es obligatorio');
  const ok = validarIdentificacion(d.tipo_identificacion, d.identificacion);
  if (ok !== true) throw new AppError(ok);
  if (!esEmail(d.email)) throw new AppError('Correo electrónico inválido');
  return d;
}

r.get('/', (req, res) => {
  const q = `%${req.query.q || ''}%`;
  res.json(
    db
      .prepare(
        `SELECT c.*,
          (SELECT COUNT(*) FROM ventas v WHERE v.cliente_id = c.id AND v.estado = 'EMITIDA') AS compras,
          (SELECT COALESCE(SUM(total),0) FROM ventas v WHERE v.cliente_id = c.id AND v.estado = 'EMITIDA') AS total_compras,
          (SELECT COUNT(*) FROM reparaciones r WHERE r.cliente_id = c.id) AS reparaciones
         FROM clientes c
         WHERE c.nombre LIKE ? OR c.identificacion LIKE ? OR c.telefono LIKE ? OR c.email LIKE ?
         ORDER BY c.identificacion = '${CONSUMIDOR_FINAL}' DESC, c.nombre LIMIT 300`
      )
      .all(q, q, q, q)
  );
});

r.get('/identificacion/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM clientes WHERE identificacion = ?').get(req.params.id.trim());
  if (!c) throw new AppError('Cliente no encontrado', 404);
  res.json(c);
});

r.get('/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM clientes WHERE id = ?').get(req.params.id);
  if (!c) throw new AppError('Cliente no encontrado', 404);
  c.ventas = db.prepare('SELECT id, tipo_documento, numero, fecha, total, estado FROM ventas WHERE cliente_id = ? ORDER BY id DESC LIMIT 50').all(c.id);
  c.reparaciones = db.prepare('SELECT id, codigo, marca, modelo, estado, fecha_ingreso FROM reparaciones WHERE cliente_id = ? ORDER BY id DESC LIMIT 50').all(c.id);
  res.json(c);
});

r.post('/', (req, res) => {
  const d = limpiar(req.body);
  const id = db
    .prepare(
      `INSERT INTO clientes (tipo_identificacion, identificacion, nombre, telefono, email, direccion, acepta_correos, notas)
       VALUES (@tipo_identificacion, @identificacion, @nombre, @telefono, @email, @direccion, @acepta_correos, @notas)`
    )
    .run(d).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM clientes WHERE id = ?').get(id));
});

r.put('/:id', (req, res) => {
  const actual = db.prepare('SELECT * FROM clientes WHERE id = ?').get(req.params.id);
  if (!actual) throw new AppError('Cliente no encontrado', 404);
  if (actual.identificacion === CONSUMIDOR_FINAL) throw new AppError('El cliente Consumidor Final no se puede modificar');
  const d = limpiar(req.body);
  db.prepare(
    `UPDATE clientes SET tipo_identificacion=@tipo_identificacion, identificacion=@identificacion, nombre=@nombre,
      telefono=@telefono, email=@email, direccion=@direccion, acepta_correos=@acepta_correos, notas=@notas WHERE id=@id`
  ).run({ ...d, id: actual.id });
  res.json(db.prepare('SELECT * FROM clientes WHERE id = ?').get(actual.id));
});

/** Envío masivo (promociones / noticias) a clientes que aceptan correos. */
r.post('/correo-masivo', requireRole('ADMIN'), async (req, res) => {
  const { asunto, mensaje, cliente_ids } = req.body || {};
  if (!asunto?.trim() || !mensaje?.trim()) throw new AppError('Asunto y mensaje son obligatorios');
  let destinatarios = db.prepare("SELECT id, nombre, email FROM clientes WHERE acepta_correos = 1 AND email IS NOT NULL AND email <> ''").all();
  if (Array.isArray(cliente_ids) && cliente_ids.length) destinatarios = destinatarios.filter((c) => cliente_ids.includes(c.id));
  if (!destinatarios.length) throw new AppError('No hay clientes con correo que acepten recibir mensajes');
  const html = (nombre) => plantilla(asunto, `<p>Hola <b>${nombre}</b>,</p><div style="white-space:pre-line">${mensaje.replace(/</g, '&lt;')}</div>`);
  let enviados = 0;
  const errores = [];
  for (const c of destinatarios) {
    try {
      await enviarCorreo({ to: c.email, subject: asunto, html: html(c.nombre), tipo: 'NOTICIA' });
      enviados++;
    } catch (e) {
      errores.push(`${c.email}: ${e.message}`);
      if (enviados === 0 && errores.length === 1 && /configurado/.test(e.message)) throw e;
    }
  }
  res.json({ enviados, total: destinatarios.length, errores });
});

export default r;
