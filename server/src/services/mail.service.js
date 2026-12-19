// Envío de correos (comprobantes, órdenes de reparación, noticias) vía SMTP.
// La configuración SMTP se guarda desde el módulo Configuración.
import nodemailer from 'nodemailer';
import { db } from '../db/connection.js';
import { AppError, getConfig } from '../utils/helpers.js';

function transporter(cfg) {
  if (!cfg.smtp_host || !cfg.smtp_user) {
    throw new AppError('El correo no está configurado. Vaya a Configuración → Correo (SMTP).');
  }
  return nodemailer.createTransport({
    host: cfg.smtp_host,
    port: Number(cfg.smtp_port || 587),
    secure: cfg.smtp_secure === '1',
    auth: { user: cfg.smtp_user, pass: cfg.smtp_pass },
  });
}

export async function enviarCorreo({ to, subject, html, attachments = [], tipo = 'GENERAL' }) {
  const cfg = getConfig();
  const t = transporter(cfg);
  const from = cfg.smtp_from || `"${cfg.nombre_comercial}" <${cfg.smtp_user}>`;
  try {
    await t.sendMail({ from, to, subject, html, attachments });
    db.prepare('INSERT INTO correos_log (destino, asunto, tipo, ok) VALUES (?, ?, ?, 1)').run(to, subject, tipo);
  } catch (e) {
    db.prepare('INSERT INTO correos_log (destino, asunto, tipo, ok, error) VALUES (?, ?, ?, 0, ?)').run(to, subject, tipo, e.message);
    throw new AppError(`No se pudo enviar el correo: ${e.message}`);
  }
}

export async function probarSmtp() {
  const t = transporter(getConfig());
  await t.verify().catch((e) => {
    throw new AppError(`Conexión SMTP fallida: ${e.message}`);
  });
}

/** Plantilla HTML base con la marca del negocio. */
export function plantilla(titulo, contenido) {
  const cfg = getConfig();
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:620px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
  <div style="background:#0f1f3d;color:#fff;padding:18px 24px">
    <div style="font-size:20px;font-weight:700">${cfg.nombre_comercial}</div>
    <div style="font-size:12px;opacity:.8">Servicio técnico de celulares · Repuestos · Accesorios · Recargas</div>
  </div>
  <div style="padding:24px;color:#111827">
    <h2 style="margin:0 0 12px;font-size:18px;color:#1d4ed8">${titulo}</h2>
    ${contenido}
  </div>
  <div style="background:#f3f4f6;padding:12px 24px;font-size:12px;color:#6b7280">
    ${cfg.razon_social}${cfg.ruc ? ' · RUC ' + cfg.ruc : ''}${cfg.telefono ? ' · Tel. ' + cfg.telefono : ''}${cfg.dir_matriz ? '<br>' + cfg.dir_matriz : ''}
  </div>
</div>`;
}
