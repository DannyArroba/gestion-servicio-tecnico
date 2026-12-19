// Reportes y datos del dashboard.
import { Router } from 'express';
import { db } from '../../db/connection.js';
import { round2, today, cajaAbierta } from '../../utils/helpers.js';

const r = Router();
const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);

r.get('/dashboard', (_req, res) => {
  const hoy = today();
  const mes = hoy.slice(0, 7);
  const ventasHoy = one("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM ventas WHERE estado='EMITIDA' AND reparacion_id IS NULL AND date(fecha)=date(?)", hoy);
  const ventasMes = one("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM ventas WHERE estado='EMITIDA' AND reparacion_id IS NULL AND strftime('%Y-%m',fecha)=?", mes);
  const recargasHoy = one("SELECT COUNT(*) n, COALESCE(SUM(monto),0) t FROM recargas WHERE estado='REALIZADA' AND date(fecha)=date(?)", hoy);
  const repCobradoHoy = one("SELECT COALESCE(SUM(monto),0) t FROM caja_movimientos WHERE origen='REPARACION' AND tipo='INGRESO' AND date(fecha)=date(?)", hoy);

  const ultimos7 = all(
    `WITH RECURSIVE d(dia) AS (SELECT date(?, '-6 day') UNION ALL SELECT date(dia, '+1 day') FROM d WHERE dia < date(?))
     SELECT d.dia,
       (SELECT COALESCE(SUM(total),0) FROM ventas v WHERE v.estado='EMITIDA' AND v.reparacion_id IS NULL AND date(v.fecha)=d.dia) AS ventas,
       (SELECT COALESCE(SUM(monto),0) FROM caja_movimientos m WHERE m.origen='REPARACION' AND m.tipo='INGRESO' AND date(m.fecha)=d.dia) AS reparaciones,
       (SELECT COALESCE(SUM(monto),0) FROM recargas x WHERE x.estado='REALIZADA' AND date(x.fecha)=d.dia) AS recargas
     FROM d`,
    hoy,
    hoy
  );

  res.json({
    ventas_hoy: { cantidad: ventasHoy.n, total: round2(ventasHoy.t) },
    ventas_mes: { cantidad: ventasMes.n, total: round2(ventasMes.t) },
    recargas_hoy: { cantidad: recargasHoy.n, total: round2(recargasHoy.t) },
    reparaciones_cobrado_hoy: round2(repCobradoHoy.t),
    reparaciones_activas: one("SELECT COUNT(*) n FROM reparaciones WHERE estado NOT IN ('ENTREGADO','CANCELADO')").n,
    reparaciones_listas: one("SELECT COUNT(*) n FROM reparaciones WHERE estado = 'LISTO'").n,
    reparaciones_por_estado: all("SELECT estado, COUNT(*) total FROM reparaciones WHERE estado NOT IN ('ENTREGADO','CANCELADO') GROUP BY estado"),
    stock_bajo: all("SELECT id, codigo, nombre, stock, stock_min FROM productos WHERE activo=1 AND tipo='PRODUCTO' AND stock <= stock_min ORDER BY stock LIMIT 8"),
    stock_bajo_total: one("SELECT COUNT(*) n FROM productos WHERE activo=1 AND tipo='PRODUCTO' AND stock <= stock_min").n,
    productos_total: one('SELECT COUNT(*) n FROM productos WHERE activo=1').n,
    clientes_total: one("SELECT COUNT(*) n FROM clientes WHERE tipo_identificacion <> '07'").n,
    ultimas_ventas: all(
      `SELECT v.id, v.tipo_documento, v.numero, v.total, v.fecha, v.estado, c.nombre cliente FROM ventas v JOIN clientes c ON c.id=v.cliente_id ORDER BY v.id DESC LIMIT 6`
    ),
    ultimos_7_dias: ultimos7,
    caja: cajaAbierta() || null,
  });
});

r.get('/ventas', (req, res) => {
  const desde = req.query.desde || today().slice(0, 8) + '01';
  const hasta = req.query.hasta || today();
  const rango = "v.estado='EMITIDA' AND date(v.fecha) BETWEEN date(?) AND date(?)";
  const totales = one(
    `SELECT COUNT(*) documentos, COALESCE(SUM(total),0) total, COALESCE(SUM(subtotal_iva+subtotal_0),0) subtotal,
            COALESCE(SUM(iva),0) iva, COALESCE(SUM(descuento),0) descuento FROM ventas v WHERE ${rango}`,
    desde, hasta
  );
  const costo = one(
    `SELECT COALESCE(SUM(i.cantidad * p.costo),0) costo FROM venta_items i JOIN ventas v ON v.id=i.venta_id
     JOIN productos p ON p.id=i.producto_id WHERE ${rango}`,
    desde, hasta
  ).costo;
  res.json({
    desde, hasta,
    totales: { documentos: totales.documentos, total: round2(totales.total), subtotal: round2(totales.subtotal), iva: round2(totales.iva), descuento: round2(totales.descuento), costo: round2(costo), utilidad_estimada: round2(totales.total - costo) },
    por_dia: all(`SELECT date(fecha) dia, COUNT(*) documentos, ROUND(SUM(total),2) total FROM ventas v WHERE ${rango} GROUP BY date(fecha) ORDER BY dia`, desde, hasta),
    por_tipo: all(`SELECT tipo_documento, COUNT(*) documentos, ROUND(SUM(total),2) total FROM ventas v WHERE ${rango} GROUP BY tipo_documento`, desde, hasta),
    por_forma_pago: all(`SELECT forma_pago, COUNT(*) documentos, ROUND(SUM(total),2) total FROM ventas v WHERE ${rango} GROUP BY forma_pago`, desde, hasta),
    por_vendedor: all(`SELECT u.nombre vendedor, COUNT(*) documentos, ROUND(SUM(v.total),2) total FROM ventas v JOIN usuarios u ON u.id=v.usuario_id WHERE ${rango} GROUP BY u.id ORDER BY total DESC`, desde, hasta),
    top_productos: all(
      `SELECT i.codigo, i.descripcion, SUM(i.cantidad) cantidad, ROUND(SUM(i.total),2) total FROM venta_items i JOIN ventas v ON v.id=i.venta_id
       WHERE ${rango} GROUP BY i.codigo, i.descripcion ORDER BY cantidad DESC LIMIT 15`,
      desde, hasta
    ),
    por_categoria: all(
      `SELECT COALESCE(c.nombre,'Servicios / otros') categoria, ROUND(SUM(i.total),2) total FROM venta_items i JOIN ventas v ON v.id=i.venta_id
       LEFT JOIN productos p ON p.id=i.producto_id LEFT JOIN categorias c ON c.id=p.categoria_id WHERE ${rango} GROUP BY categoria ORDER BY total DESC`,
      desde, hasta
    ),
    reparaciones: {
      recibidas: one('SELECT COUNT(*) n FROM reparaciones WHERE date(fecha_ingreso) BETWEEN date(?) AND date(?)', desde, hasta).n,
      entregadas: one("SELECT COUNT(*) n FROM reparaciones WHERE estado='ENTREGADO' AND date(fecha_entrega) BETWEEN date(?) AND date(?)", desde, hasta).n,
      cobrado: round2(one("SELECT COALESCE(SUM(monto),0) t FROM caja_movimientos WHERE origen='REPARACION' AND tipo='INGRESO' AND date(fecha) BETWEEN date(?) AND date(?)", desde, hasta).t),
    },
    recargas: one("SELECT COUNT(*) cantidad, ROUND(COALESCE(SUM(monto),0),2) total, ROUND(COALESCE(SUM(comision),0),2) comision FROM recargas WHERE estado='REALIZADA' AND date(fecha) BETWEEN date(?) AND date(?)", desde, hasta),
    egresos_caja: round2(one("SELECT COALESCE(SUM(monto),0) t FROM caja_movimientos WHERE tipo='EGRESO' AND origen='MANUAL' AND date(fecha) BETWEEN date(?) AND date(?)", desde, hasta).t),
  });
});

r.get('/inventario', (_req, res) => {
  res.json({
    valorizacion: one(
      "SELECT COUNT(*) productos, COALESCE(SUM(stock),0) unidades, ROUND(COALESCE(SUM(stock*costo),0),2) valor_costo, ROUND(COALESCE(SUM(stock*precio),0),2) valor_venta FROM productos WHERE activo=1 AND tipo='PRODUCTO'"
    ),
    por_categoria: all(
      `SELECT COALESCE(c.nombre,'Sin categoría') categoria, COUNT(*) productos, SUM(p.stock) unidades, ROUND(SUM(p.stock*p.costo),2) valor_costo
       FROM productos p LEFT JOIN categorias c ON c.id=p.categoria_id WHERE p.activo=1 AND p.tipo='PRODUCTO' GROUP BY categoria ORDER BY valor_costo DESC`
    ),
    stock_bajo: all("SELECT codigo, nombre, stock, stock_min FROM productos WHERE activo=1 AND tipo='PRODUCTO' AND stock <= stock_min ORDER BY stock"),
  });
});

export default r;
