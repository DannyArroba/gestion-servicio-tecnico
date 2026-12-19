// Lógica central de ventas: usada por el Punto de Venta y por la entrega de reparaciones.
import { db, tx } from '../db/connection.js';
import { CONSUMIDOR_FINAL } from '../db/init.js';
import {
  AppError, getConfig, nextSeq, nowLocal, pad, round2, requireCaja, registrarMovimientoCaja, FORMAS_PAGO,
} from '../utils/helpers.js';
import { generarClaveAcceso, generarXmlFactura } from './sri.service.js';

export const TIPOS_DOCUMENTO = {
  FACTURA: { seq: 'sec_factura', nombre: 'Factura' },
  NOTA_VENTA: { seq: 'sec_nota_venta', nombre: 'Nota de venta' },
  NOTA_ENTREGA: { seq: 'sec_nota_entrega', nombre: 'Nota de entrega' },
};

/**
 * Crea un documento de venta completo dentro de una transacción:
 * valida stock, descuenta inventario (kardex), genera numeración,
 * clave de acceso + XML (si es factura) y registra el cobro en caja.
 *
 * @param {object} data { tipo_documento, cliente_id, items[], forma_pago, observacion, cobrado, reparacion_id }
 * @param {object} user usuario autenticado
 * @param {object} opts { registrarCaja: boolean } - false cuando el cobro ya se hizo en otro lado
 */
export function crearVenta(data, user, opts = {}) {
  const cfg = getConfig();
  const ivaPct = Number(cfg.iva_porcentaje || 15) / 100;
  const tipo = data.tipo_documento;
  if (!TIPOS_DOCUMENTO[tipo]) throw new AppError('Tipo de documento inválido');
  if (!Array.isArray(data.items) || data.items.length === 0) throw new AppError('Agregue al menos un producto');
  const formaPago = data.forma_pago || 'EFECTIVO';
  if (!FORMAS_PAGO.includes(formaPago)) throw new AppError('Forma de pago inválida');
  if (tipo === 'FACTURA' && !/^\d{13}$/.test(cfg.ruc || '')) {
    throw new AppError('Configure el RUC de la empresa (Configuración → Empresa) antes de emitir facturas');
  }

  const cobrado = formaPago !== 'CREDITO' && data.cobrado !== false;
  const registrarCaja = opts.registrarCaja !== false && cobrado;

  return tx(() => {
    const cliente = data.cliente_id
      ? db.prepare('SELECT * FROM clientes WHERE id = ?').get(data.cliente_id)
      : db.prepare('SELECT * FROM clientes WHERE identificacion = ?').get(CONSUMIDOR_FINAL);
    if (!cliente) throw new AppError('Cliente no encontrado');
    if (formaPago === 'CREDITO' && cliente.identificacion === CONSUMIDOR_FINAL) {
      throw new AppError('Las ventas a crédito requieren un cliente registrado');
    }

    const caja = registrarCaja ? requireCaja() : null;

    // --- Construir líneas ---
    const getProd = db.prepare('SELECT * FROM productos WHERE id = ?');
    const lineas = data.items.map((it) => {
      const prod = it.producto_id ? getProd.get(it.producto_id) : null;
      if (it.producto_id && (!prod || !prod.activo)) throw new AppError('Uno de los productos no existe o está inactivo');
      const cantidad = Number(it.cantidad);
      if (!(cantidad > 0)) throw new AppError('Cantidad inválida');
      if (prod?.tipo === 'PRODUCTO' && !Number.isInteger(cantidad)) throw new AppError(`La cantidad de ${prod.nombre} debe ser entera`);
      const precio = round2(it.precio ?? prod?.precio ?? 0);
      if (precio < 0) throw new AppError('Precio inválido');
      const descuento = round2(it.descuento || 0);
      const aplicaIva = prod ? !!prod.aplica_iva : it.aplica_iva !== false;
      const total = round2(cantidad * precio - descuento);
      if (total < 0) throw new AppError('El descuento no puede superar el valor del producto');
      const base = aplicaIva ? round2(total / (1 + ivaPct)) : total;
      const descripcion = String(it.descripcion || prod?.nombre || '').trim();
      if (!descripcion) throw new AppError('Cada línea necesita una descripción');
      return {
        prod, producto_id: prod?.id ?? null, codigo: prod?.codigo || it.codigo || 'SERV',
        descripcion, cantidad, precio, descuento, aplica_iva: aplicaIva ? 1 : 0, base, total, imei: it.imei || null,
      };
    });

    // --- Validar stock (sumando si el mismo producto aparece varias veces) ---
    const porProducto = new Map();
    for (const l of lineas) {
      if (l.prod?.tipo === 'PRODUCTO') porProducto.set(l.prod.id, (porProducto.get(l.prod.id) || 0) + l.cantidad);
    }
    for (const [id, cant] of porProducto) {
      const p = getProd.get(id);
      if (p.stock < cant) throw new AppError(`Stock insuficiente para "${p.nombre}" (disponible: ${p.stock}, solicitado: ${cant})`);
    }

    // --- Totales ---
    const subtotalIva = round2(lineas.filter((l) => l.aplica_iva).reduce((s, l) => s + l.base, 0));
    const subtotal0 = round2(lineas.filter((l) => !l.aplica_iva).reduce((s, l) => s + l.base, 0));
    const descuento = round2(lineas.reduce((s, l) => s + l.descuento, 0));
    const iva = round2(subtotalIva * ivaPct);
    const total = round2(subtotalIva + subtotal0 + iva);

    if (tipo === 'FACTURA' && cliente.identificacion === CONSUMIDOR_FINAL && total > 50) {
      throw new AppError('Según el SRI, una factura a CONSUMIDOR FINAL no puede superar $50. Seleccione o registre al cliente.');
    }

    // --- Numeración ---
    const secuencial = nextSeq(TIPOS_DOCUMENTO[tipo].seq);
    const numero = tipo === 'NOTA_ENTREGA' ? `NE-${pad(secuencial, 7)}` : `${pad(cfg.estab, 3)}-${pad(cfg.pto_emi, 3)}-${pad(secuencial, 9)}`;
    const fecha = nowLocal();

    const ventaId = db
      .prepare(
        `INSERT INTO ventas (tipo_documento, secuencial, numero, cliente_id, usuario_id, caja_id, reparacion_id, fecha,
          subtotal_iva, subtotal_0, descuento, iva, total, forma_pago, cobrado, estado_sri, observacion)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        tipo, secuencial, numero, cliente.id, user.id, caja?.id ?? null, data.reparacion_id ?? null, fecha,
        subtotalIva, subtotal0, descuento, iva, total, formaPago, cobrado ? 1 : 0,
        tipo === 'FACTURA' ? 'PENDIENTE_FIRMA' : 'NO_APLICA', data.observacion || null
      ).lastInsertRowid;

    // --- Ítems + inventario ---
    const insItem = db.prepare(
      `INSERT INTO venta_items (venta_id, producto_id, codigo, descripcion, cantidad, precio, descuento, aplica_iva, base, total, imei)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    );
    const updStock = db.prepare("UPDATE productos SET stock = stock - ?, actualizado = datetime('now','localtime') WHERE id = ?");
    const insKardex = db.prepare(
      `INSERT INTO inventario_movimientos (producto_id, tipo, cantidad, stock_resultante, referencia, usuario_id, fecha)
       VALUES (?, 'VENTA', ?, (SELECT stock FROM productos WHERE id = ?), ?, ?, ?)`
    );
    for (const l of lineas) {
      insItem.run(ventaId, l.producto_id, l.codigo, l.descripcion, l.cantidad, l.precio, l.descuento, l.aplica_iva, l.base, l.total, l.imei);
      if (l.prod?.tipo === 'PRODUCTO') {
        updStock.run(l.cantidad, l.prod.id);
        insKardex.run(l.prod.id, -l.cantidad, l.prod.id, `${TIPOS_DOCUMENTO[tipo].nombre} ${numero}`, user.id, fecha);
      }
    }

    // --- Factura electrónica: clave de acceso + XML ---
    if (tipo === 'FACTURA') {
      const clave = generarClaveAcceso({
        fecha, codDoc: '01', ruc: cfg.ruc, ambiente: cfg.ambiente, estab: cfg.estab, ptoEmi: cfg.pto_emi, secuencial,
      });
      const venta = { ...db.prepare('SELECT * FROM ventas WHERE id = ?').get(ventaId), clave_acceso: clave };
      const xml = generarXmlFactura({ venta, items: lineas, cliente, cfg });
      db.prepare('UPDATE ventas SET clave_acceso = ?, xml = ? WHERE id = ?').run(clave, xml, ventaId);
    }

    // --- Caja ---
    if (registrarCaja) {
      registrarMovimientoCaja({
        caja_id: caja.id, tipo: 'INGRESO', origen: 'VENTA', concepto: `${TIPOS_DOCUMENTO[tipo].nombre} ${numero}`,
        monto: total, forma_pago: formaPago, referencia_id: ventaId, usuario_id: user.id,
      });
    }

    return ventaId;
  });
}

/** Devuelve la venta con cliente, ítems y vendedor. */
export function obtenerVenta(id) {
  const venta = db
    .prepare(
      `SELECT v.*, u.nombre AS vendedor FROM ventas v JOIN usuarios u ON u.id = v.usuario_id WHERE v.id = ?`
    )
    .get(id);
  if (!venta) throw new AppError('Documento no encontrado', 404);
  venta.cliente = db.prepare('SELECT * FROM clientes WHERE id = ?').get(venta.cliente_id);
  venta.items = db.prepare('SELECT * FROM venta_items WHERE venta_id = ?').all(id);
  return venta;
}

/** Anula: devuelve stock y, si la caja está abierta, registra el egreso. */
export function anularVenta(id, motivo, user) {
  return tx(() => {
    const venta = obtenerVenta(id);
    if (venta.estado === 'ANULADA') throw new AppError('El documento ya está anulado');
    const fecha = nowLocal();
    for (const it of venta.items) {
      if (!it.producto_id) continue;
      const p = db.prepare('SELECT tipo FROM productos WHERE id = ?').get(it.producto_id);
      if (p?.tipo !== 'PRODUCTO') continue;
      db.prepare('UPDATE productos SET stock = stock + ? WHERE id = ?').run(it.cantidad, it.producto_id);
      db.prepare(
        `INSERT INTO inventario_movimientos (producto_id, tipo, cantidad, stock_resultante, referencia, usuario_id, fecha)
         VALUES (?, 'ANULACION', ?, (SELECT stock FROM productos WHERE id = ?), ?, ?, ?)`
      ).run(it.producto_id, it.cantidad, it.producto_id, `Anulación ${venta.numero}`, user.id, fecha);
    }
    const huboCobro = db.prepare("SELECT 1 FROM caja_movimientos WHERE origen = 'VENTA' AND referencia_id = ?").get(id);
    if (huboCobro) {
      const caja = requireCaja();
      registrarMovimientoCaja({
        caja_id: caja.id, tipo: 'EGRESO', origen: 'ANULACION', concepto: `Anulación ${venta.numero}`,
        monto: venta.total, forma_pago: venta.forma_pago, referencia_id: id, usuario_id: user.id,
      });
    }
    db.prepare("UPDATE ventas SET estado = 'ANULADA', observacion = trim(coalesce(observacion,'') || ' | ANULADA: ' || ?) WHERE id = ?").run(
      motivo || 'sin motivo', id
    );
  });
}
