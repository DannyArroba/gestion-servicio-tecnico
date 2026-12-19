// Configuración del negocio, SRI, correo y respaldo de la base de datos.
import { Router } from 'express';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { db } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError, getConfig, setConfig } from '../../utils/helpers.js';
import { probarSmtp, enviarCorreo, plantilla } from '../../services/mail.service.js';

const r = Router();
const EDITABLES = [
  'razon_social', 'nombre_comercial', 'ruc', 'dir_matriz', 'dir_establecimiento', 'telefono', 'email', 'obligado_contabilidad',
  'regimen', 'contribuyente_especial', 'ambiente', 'estab', 'pto_emi', 'iva_porcentaje',
  'sec_factura', 'sec_nota_venta', 'sec_nota_entrega',
  'smtp_host', 'smtp_port', 'smtp_secure', 'smtp_user', 'smtp_pass', 'smtp_from', 'mensaje_ticket', 'condiciones_reparacion',
];

/** Configuración visible (sin la contraseña SMTP). */
r.get('/', (_req, res) => {
  const cfg = getConfig();
  res.json({ ...cfg, smtp_pass: cfg.smtp_pass ? '********' : '' });
});

r.put('/', requireRole('ADMIN'), (req, res) => {
  const b = req.body || {};
  const valores = {};
  for (const k of EDITABLES) if (b[k] !== undefined) valores[k] = typeof b[k] === 'string' ? b[k].trim() : b[k];
  if (valores.smtp_pass === '********') delete valores.smtp_pass;
  if (valores.ruc && !/^\d{13}$/.test(valores.ruc)) throw new AppError('El RUC debe tener 13 dígitos');
  if (valores.estab && !/^\d{3}$/.test(valores.estab)) throw new AppError('Establecimiento: 3 dígitos (ej. 001)');
  if (valores.pto_emi && !/^\d{3}$/.test(valores.pto_emi)) throw new AppError('Punto de emisión: 3 dígitos (ej. 001)');
  if (valores.ambiente && !['1', '2'].includes(String(valores.ambiente))) throw new AppError('Ambiente inválido');
  for (const s of ['sec_factura', 'sec_nota_venta', 'sec_nota_entrega']) {
    if (valores[s] !== undefined && !/^\d+$/.test(String(valores[s]))) throw new AppError('Los secuenciales deben ser números');
  }
  setConfig(valores);
  const cfg = getConfig();
  res.json({ ...cfg, smtp_pass: cfg.smtp_pass ? '********' : '' });
});

r.post('/probar-correo', requireRole('ADMIN'), async (req, res) => {
  await probarSmtp();
  const to = req.body?.email || getConfig().smtp_user;
  await enviarCorreo({ to, subject: 'Prueba de correo - Galaxias T.J.I', html: plantilla('¡Correo configurado!', '<p>Si lee este mensaje, el envío de correos funciona correctamente.</p>'), tipo: 'PRUEBA' });
  res.json({ ok: true, to });
});

/** Descarga una copia completa de la base de datos. */
r.get('/respaldo', requireRole('ADMIN'), async (_req, res) => {
  const fecha = new Date().toISOString().slice(0, 10);
  const destino = path.join(os.tmpdir(), `galaxias-respaldo-${Date.now()}.db`);
  await db.backup(destino);
  res.download(destino, `galaxias-tji-respaldo-${fecha}.db`, () => fs.rm(destino, { force: true }, () => {}));
});

export default r;
