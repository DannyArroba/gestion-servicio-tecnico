// Inventario: productos, repuestos, accesorios, forros y servicios.
import { Router } from 'express';
import { db, tx } from '../../db/connection.js';
import { requireRole } from '../../middleware/auth.js';
import { AppError, nextSeq, nowLocal, pad, round2 } from '../../utils/helpers.js';

const r = Router();

const SELECT = `SELECT p.*, c.nombre AS categoria, m.nombre AS marca
  FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN marcas m ON m.id = p.marca_id`;

/**
 * Regla de negocio: un código (o código de barras) nunca puede repetirse,
 * ni siquiera cruzado (el código de un producto = código de barras de otro).
 */
function verificarCodigos(codigo, barras, excluirId = 0) {
  const choca = db.prepare(
    `SELECT id, codigo, nombre FROM productos
     WHERE id <> ? AND (codigo = ? COLLATE NOCASE OR codigo_barras = ? COLLATE NOCASE)`
  );
  for (const valor of [codigo, barras].filter(Boolean)) {
    const p = choca.get(excluirId, valor, valor);
    if (p) throw new AppError(`El código "${valor}" ya está registrado en: ${p.nombre} (${p.codigo})`, 409);
  }
  if (codigo && barras && codigo.toUpperCase() === barras.toUpperCase()) return; // mismo valor permitido en el mismo producto
}

function limpiar(body) {
  const b = body || {};
  const datos = {
    codigo: String(b.codigo || '').trim().toUpperCase(),
    codigo_barras: String(b.codigo_barras || '').trim() || null,
    nombre: String(b.nombre || '').trim(),
    descripcion: b.descripcion?.trim() || null,
    categoria_id: b.categoria_id || null,
    marca_id: b.marca_id || null,
    modelo_compatible: b.modelo_compatible?.trim() || null,
    tipo: b.tipo === 'SERVICIO' ? 'SERVICIO' : 'PRODUCTO',
    costo: round2(b.costo || 0),
    precio: round2(b.precio || 0),
    precio_mayor: round2(b.precio_mayor || 0),
    aplica_iva: b.aplica_iva === false || b.aplica_iva === 0 ? 0 : 1,
    stock_min: Math.max(0, parseInt(b.stock_min ?? 1, 10) || 0),
    ubicacion: b.ubicacion?.trim() || null,
  };
  if (!datos.nombre) throw new AppError('El nombre del producto es obligatorio');
  if (datos.precio <= 0) throw new AppError('El precio de venta debe ser mayor a 0');
  if (datos.costo < 0) throw new AppError('El costo no puede ser negativo');
  return datos;
}

// ---------- Consultas ----------
r.get('/', (req, res) => {
  const { q = '', categoria_id, estado = 'activos', stock } = req.query;
  const where = [];
  const params = [];
  if (estado === 'activos') where.push('p.activo = 1');
  if (estado === 'inactivos') where.push('p.activo = 0');
  if (q) {
    where.push('(p.codigo LIKE ? OR p.codigo_barras LIKE ? OR p.nombre LIKE ? OR p.modelo_compatible LIKE ? OR m.nombre LIKE ?)');
    params.push(...Array(5).fill(`%${q}%`));
  }
  if (categoria_id) {
    where.push('p.categoria_id = ?');
    params.push(categoria_id);
  }
  if (stock === 'bajo') where.push("p.tipo = 'PRODUCTO' AND p.stock <= p.stock_min");
  if (stock === 'agotado') where.push("p.tipo = 'PRODUCTO' AND p.stock <= 0");
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.nombre LIMIT 500`;
  res.json(db.prepare(sql).all(...params));
});

/** Verifica si un código está libre (para avisar en el formulario mientras se escribe). */
r.get('/verificar-codigo', (req, res) => {
  const valor = String(req.query.codigo || '').trim();
  if (!valor) return res.json({ disponible: true });
  const p = db
    .prepare('SELECT id, codigo, nombre FROM productos WHERE id <> ? AND (codigo = ? COLLATE NOCASE OR codigo_barras = ? COLLATE NOCASE)')
    .get(Number(req.query.excluir || 0), valor, valor);
  res.json(p ? { disponible: false, producto: p } : { disponible: true });
});

/** Búsqueda exacta por código o código de barras (lector de códigos en el POS). */
r.get('/codigo/:codigo', (req, res) => {
  const p = db
    .prepare(`${SELECT} WHERE p.activo = 1 AND (p.codigo = ? COLLATE NOCASE OR p.codigo_barras = ? COLLATE NOCASE)`)
    .get(req.params.codigo, req.params.codigo);
  if (!p) throw new AppError('Producto no encontrado', 404);
  res.json(p);
});

r.get('/:id', (req, res) => {
  const p = db.prepare(`${SELECT} WHERE p.id = ?`).get(req.params.id);
  if (!p) throw new AppError('Producto no encontrado', 404);
  res.json(p);
});

r.get('/:id/kardex', (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT k.*, u.nombre AS usuario FROM inventario_movimientos k LEFT JOIN usuarios u ON u.id = k.usuario_id
         WHERE k.producto_id = ? ORDER BY k.id DESC LIMIT 300`
      )
      .all(req.params.id)
  );
});

// ---------- Escritura ----------
r.post('/', requireRole('ADMIN', 'VENDEDOR'), (req, res) => {
  const datos = limpiar(req.body);
  const stockInicial = datos.tipo === 'PRODUCTO' ? Math.max(0, parseInt(req.body.stock || 0, 10) || 0) : 0;
  const id = tx(() => {
    if (!datos.codigo) datos.codigo = `PRO${pad(nextSeq('sec_producto'), 6)}`;
    verificarCodigos(datos.codigo, datos.codigo_barras);
    const nuevoId = db
      .prepare(
        `INSERT INTO productos (codigo, codigo_barras, nombre, descripcion, categoria_id, marca_id, modelo_compatible, tipo,
          costo, precio, precio_mayor, aplica_iva, stock, stock_min, ubicacion)
         VALUES (@codigo, @codigo_barras, @nombre, @descripcion, @categoria_id, @marca_id, @modelo_compatible, @tipo,
          @costo, @precio, @precio_mayor, @aplica_iva, @stock, @stock_min, @ubicacion)`
      )
      .run({ ...datos, stock: stockInicial }).lastInsertRowid;
    if (stockInicial > 0) {
      db.prepare(
        `INSERT INTO inventario_movimientos (producto_id, tipo, cantidad, stock_resultante, costo_unitario, referencia, usuario_id, fecha)
         VALUES (?, 'INICIAL', ?, ?, ?, 'Stock inicial', ?, ?)`
      ).run(nuevoId, stockInicial, stockInicial, datos.costo, req.user.id, nowLocal());
    }
    return nuevoId;
  });
  res.status(201).json(db.prepare(`${SELECT} WHERE p.id = ?`).get(id));
});

r.put('/:id', requireRole('ADMIN', 'VENDEDOR'), (req, res) => {
  const actual = db.prepare('SELECT * FROM productos WHERE id = ?').get(req.params.id);
  if (!actual) throw new AppError('Producto no encontrado', 404);
  const datos = limpiar({ ...req.body, codigo: req.body.codigo || actual.codigo });
  verificarCodigos(datos.codigo, datos.codigo_barras, actual.id);
  db.prepare(
    `UPDATE productos SET codigo=@codigo, codigo_barras=@codigo_barras, nombre=@nombre, descripcion=@descripcion,
      categoria_id=@categoria_id, marca_id=@marca_id, modelo_compatible=@modelo_compatible, tipo=@tipo, costo=@costo,
      precio=@precio, precio_mayor=@precio_mayor, aplica_iva=@aplica_iva, stock_min=@stock_min, ubicacion=@ubicacion,
      activo=@activo, actualizado=datetime('now','localtime') WHERE id=@id`
  ).run({ ...datos, activo: req.body.activo === false ? 0 : 1, id: actual.id });
  res.json(db.prepare(`${SELECT} WHERE p.id = ?`).get(actual.id));
});

/** Desactiva (no borra, para conservar el historial de ventas). */
r.delete('/:id', requireRole('ADMIN'), (req, res) => {
  db.prepare("UPDATE productos SET activo = 0, actualizado = datetime('now','localtime') WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

/** Entrada (compra), salida (daño, uso interno) o ajuste a un valor exacto de stock. */
r.post('/:id/movimiento', requireRole('ADMIN', 'VENDEDOR'), (req, res) => {
  const { tipo, cantidad, nota, costo_unitario } = req.body || {};
  const cant = parseInt(cantidad, 10);
  if (!['ENTRADA', 'SALIDA', 'AJUSTE'].includes(tipo)) throw new AppError('Tipo de movimiento inválido');
  if (!Number.isInteger(cant) || cant < 0 || (tipo !== 'AJUSTE' && cant === 0)) throw new AppError('Cantidad inválida');
  const producto = tx(() => {
    const p = db.prepare('SELECT * FROM productos WHERE id = ?').get(req.params.id);
    if (!p) throw new AppError('Producto no encontrado', 404);
    if (p.tipo !== 'PRODUCTO') throw new AppError('Los servicios no manejan stock');
    let delta = tipo === 'ENTRADA' ? cant : tipo === 'SALIDA' ? -cant : cant - p.stock;
    if (p.stock + delta < 0) throw new AppError(`No hay suficiente stock (actual: ${p.stock})`);
    const nuevo = p.stock + delta;
    db.prepare("UPDATE productos SET stock = ?, actualizado = datetime('now','localtime') WHERE id = ?").run(nuevo, p.id);
    if (tipo === 'ENTRADA' && Number(costo_unitario) > 0) db.prepare('UPDATE productos SET costo = ? WHERE id = ?').run(round2(costo_unitario), p.id);
    db.prepare(
      `INSERT INTO inventario_movimientos (producto_id, tipo, cantidad, stock_resultante, costo_unitario, referencia, nota, usuario_id, fecha)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(p.id, tipo, delta, nuevo, Number(costo_unitario) || null, tipo === 'ENTRADA' ? 'Ingreso de mercadería' : tipo, nota || null, req.user.id, nowLocal());
    return db.prepare(`${SELECT} WHERE p.id = ?`).get(p.id);
  });
  res.json(producto);
});

export default r;
