// Alertas del local: inventario, taller y caja.
// Se calculan en vivo a partir de los datos; no se guardan en la base.
// Cada alerta tiene un id estable para que la interfaz sepa cuáles ya se leyeron.
import { Router } from 'express';
import { db } from '../../db/connection.js';
import { today, cajaAbierta } from '../../utils/helpers.js';

const r = Router();
const all = (sql, ...p) => db.prepare(sql).all(...p);

const DIAS_SIN_RETIRAR = 7; // equipo listo y el cliente no lo retira
const HORAS_SIN_REVISAR = 24; // equipo recibido y nadie lo ha diagnosticado

const diasDesde = (fecha) => Math.floor((Date.now() - new Date(String(fecha).replace(' ', 'T')).getTime()) / 86400000);
const equipo = (x) => `${x.marca} ${x.modelo}`.trim();

r.get('/', (req, res) => {
  const rol = req.user.rol;
  const hoy = today();
  const items = [];

  // ---------- Inventario ----------
  const productos = all(
    `SELECT id, codigo, nombre, stock, stock_min, actualizado FROM productos
     WHERE activo = 1 AND tipo = 'PRODUCTO' AND stock <= stock_min ORDER BY stock ASC, nombre`
  );
  for (const p of productos) {
    const agotado = p.stock <= 0;
    items.push({
      id: `${agotado ? 'agotado' : 'stock'}-${p.id}`,
      categoria: 'inventario',
      nivel: agotado ? 'danger' : 'warning',
      titulo: agotado ? 'Producto agotado' : 'Stock bajo',
      mensaje: agotado
        ? `${p.nombre} (${p.codigo}) no tiene unidades. Reponer antes de que lo pidan.`
        : `${p.nombre} (${p.codigo}): quedan ${p.stock}, el mínimo es ${p.stock_min}.`,
      link: `/inventario?stock=${agotado ? 'agotado' : 'bajo'}`,
      fecha: p.actualizado,
    });
  }

  // ---------- Taller ----------
  const reps = all(
    `SELECT r.id, r.codigo, r.marca, r.modelo, r.estado, r.fecha_ingreso, r.fecha_estimada, r.tecnico_id,
            c.nombre cliente, c.telefono,
            (SELECT MAX(h.fecha) FROM reparacion_historial h WHERE h.reparacion_id = r.id AND h.estado = r.estado) AS desde
     FROM reparaciones r JOIN clientes c ON c.id = r.cliente_id
     WHERE r.estado NOT IN ('ENTREGADO','CANCELADO')`
  );
  for (const x of reps) {
    // El técnico solo ve los equipos suyos o los que no tienen técnico asignado
    if (rol === 'TECNICO' && x.tecnico_id && x.tecnico_id !== req.user.id) continue;
    const link = `/reparaciones?ver=${x.id}`;
    const desde = x.desde || x.fecha_ingreso;

    if (x.estado === 'LISTO') {
      const d = diasDesde(desde);
      if (d >= DIAS_SIN_RETIRAR) {
        items.push({
          id: `sin-retirar-${x.id}`, categoria: 'taller', nivel: 'warning', titulo: 'Equipo sin retirar',
          mensaje: `${x.codigo} · ${equipo(x)} de ${x.cliente} lleva ${d} días listo. Vuelva a llamar al cliente${x.telefono ? ` (${x.telefono})` : ''}.`,
          link, fecha: desde,
        });
      } else {
        items.push({
          id: `listo-${x.id}`, categoria: 'taller', nivel: 'success', titulo: 'Listo para entregar',
          mensaje: `${x.codigo} · ${equipo(x)} de ${x.cliente}. Avise al cliente que puede retirarlo.`,
          link, fecha: desde,
        });
      }
      continue;
    }

    if (x.fecha_estimada && x.fecha_estimada.slice(0, 10) < hoy) {
      items.push({
        id: `atrasada-${x.id}`, categoria: 'taller', nivel: 'danger', titulo: 'Reparación atrasada',
        mensaje: `${x.codigo} · ${equipo(x)} de ${x.cliente}: se prometió para el ${x.fecha_estimada.slice(0, 10)}.`,
        link, fecha: x.fecha_estimada,
      });
    }

    if (x.estado === 'ESPERA_REPUESTO') {
      items.push({
        id: `repuesto-${x.id}`, categoria: 'taller', nivel: 'info', titulo: 'Esperando repuesto',
        mensaje: `${x.codigo} · ${equipo(x)} de ${x.cliente} lleva ${diasDesde(desde)} día(s) esperando repuesto.`,
        link, fecha: desde,
      });
    }

    if (x.estado === 'RECIBIDO' && diasDesde(x.fecha_ingreso) * 24 >= HORAS_SIN_REVISAR) {
      items.push({
        id: `sin-revisar-${x.id}`, categoria: 'taller', nivel: 'warning', titulo: 'Equipo sin diagnosticar',
        mensaje: `${x.codigo} · ${equipo(x)} de ${x.cliente} fue recibido hace ${diasDesde(x.fecha_ingreso)} día(s) y aún no se revisa.`,
        link, fecha: x.fecha_ingreso,
      });
    }
  }

  // ---------- Caja (solo quien cobra) ----------
  const caja = cajaAbierta() || null;
  if (rol !== 'TECNICO') {
    if (!caja) {
      items.push({
        id: `caja-cerrada-${hoy}`, categoria: 'caja', nivel: 'warning', titulo: 'Caja cerrada',
        mensaje: 'Abra la caja para poder registrar ventas, recargas y cobros de reparaciones.',
        link: '/caja', fecha: `${hoy} 00:00:00`,
      });
    } else if (caja.fecha_apertura.slice(0, 10) < hoy) {
      items.push({
        id: `caja-vieja-${caja.id}`, categoria: 'caja', nivel: 'danger', titulo: 'Caja sin cerrar',
        mensaje: `La caja sigue abierta desde el ${caja.fecha_apertura.slice(0, 10)}. Haga el cierre y cuadre el efectivo.`,
        link: '/caja', fecha: caja.fecha_apertura,
      });
    }
  }

  const orden = { danger: 0, warning: 1, success: 2, info: 3 };
  items.sort((a, b) => orden[a.nivel] - orden[b.nivel] || String(b.fecha).localeCompare(String(a.fecha)));

  // Números para los contadores del menú lateral
  const cuenta = (fn) => items.filter(fn).length;
  res.json({
    items,
    caja: caja ? { abierta: true, desde: caja.fecha_apertura } : { abierta: false },
    contadores: {
      '/inventario': cuenta((i) => i.categoria === 'inventario'),
      '/reparaciones': cuenta((i) => i.categoria === 'taller' && i.nivel !== 'info'),
      '/caja': cuenta((i) => i.categoria === 'caja'),
    },
  });
});

export default r;
