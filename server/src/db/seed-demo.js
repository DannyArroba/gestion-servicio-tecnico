// Carga productos, clientes y usuarios de ejemplo para probar el sistema.
// Uso:  npm run seed   (desde la carpeta raíz o /server)
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, tx } from './connection.js';
import { initDatabase } from './init.js';
import { nextSeq, pad, setConfig, getConfig } from '../utils/helpers.js';

initDatabase();

const cat = (n) => db.prepare('SELECT id FROM categorias WHERE nombre = ?').get(n)?.id;
const marca = (n) => db.prepare('SELECT id FROM marcas WHERE nombre = ?').get(n)?.id;

// [nombre, categoría, marca, modelo, costo, precio, stock, stock_min, tipo, código de barras]
const PRODUCTOS = [
  ['Mica vidrio templado 9D Samsung A22 5G', 'Micas / Vidrios', 'Samsung', 'A22 5G', 0.5, 2, 8, 3],
  ['Mica vidrio templado 9D Samsung A32', 'Micas / Vidrios', 'Samsung', 'A32', 0.5, 2, 12, 3],
  ['Mica vidrio templado 9D iPhone 13/14', 'Micas / Vidrios', 'Apple', 'iPhone 13 / 14', 0.6, 3, 15, 3],
  ['Mica hidrogel universal', 'Micas / Vidrios', 'Genérico', 'Universal', 0.8, 4, 20, 5],
  ['Forro silicona iPhone 13 negro', 'Forros / Cases', 'Apple', 'iPhone 13', 1.5, 6, 6, 2],
  ['Forro antigolpe transparente Samsung A54', 'Forros / Cases', 'Samsung', 'A54', 1.2, 5, 4, 2],
  ['Forro tipo billetera Xiaomi Redmi Note 12', 'Forros / Cases', 'Xiaomi', 'Redmi Note 12', 2, 8, 2, 2],
  ['Cargador carga rápida 25W USB-C', 'Cargadores', 'Samsung', 'Universal USB-C', 5, 15, 10, 3],
  ['Cargador 20W iPhone tipo C', 'Cargadores', 'Apple', 'iPhone', 6, 18, 5, 2],
  ['Cable USB-C a USB-C 1m', 'Cables', 'Genérico', 'USB-C', 1, 4, 25, 5],
  ['Cable Lightning 1m', 'Cables', 'Genérico', 'iPhone', 1.2, 5, 18, 5],
  ['Audífonos inalámbricos TWS', 'Audífonos', 'Genérico', 'Bluetooth', 6, 15, 7, 2],
  ['Memoria micro SD 64GB', 'Memorias', 'Genérico', 'Universal', 5, 12, 6, 2],
  ['Pantalla Samsung A12 con marco', 'Pantallas', 'Samsung', 'A12', 18, 35, 3, 1],
  ['Pantalla iPhone 11 incell', 'Pantallas', 'Apple', 'iPhone 11', 25, 55, 2, 1],
  ['Batería Samsung A10/A20', 'Baterías', 'Samsung', 'A10 / A20', 7, 18, 4, 2],
  ['Batería iPhone 8', 'Baterías', 'Apple', 'iPhone 8', 9, 25, 1, 2],
  ['Pin de carga Motorola G20', 'Repuestos', 'Motorola', 'G20', 3, 10, 5, 2],
  ['Soporte de celular para auto', 'Accesorios', 'Genérico', 'Universal', 2, 7, 9, 2],
  ['Cambio de pantalla (mano de obra)', 'Servicios', 'Genérico', '', 0, 15, 0, 0, 'SERVICIO'],
  ['Flasheo / actualización de software', 'Servicios', 'Genérico', '', 0, 10, 0, 0, 'SERVICIO'],
  ['Desbloqueo de cuenta / patrón', 'Servicios', 'Genérico', '', 0, 12, 0, 0, 'SERVICIO'],
];

const CLIENTES = [
  ['05', '1710034065', 'JUAN PÉREZ', '0991234567', 'juan.perez@example.com'],
  ['05', '1713175071', 'MARÍA LÓPEZ', '0987654321', 'maria.lopez@example.com'],
  ['04', '1790012345001', 'TECNOCELL S.A.', '022345678', 'compras@tecnocell.example.com'],
];

tx(() => {
  const ins = db.prepare(
    `INSERT OR IGNORE INTO productos (codigo, nombre, categoria_id, marca_id, modelo_compatible, costo, precio, stock, stock_min, tipo)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  const kardex = db.prepare("INSERT INTO inventario_movimientos (producto_id, tipo, cantidad, stock_resultante, referencia) VALUES (?, 'INICIAL', ?, ?, 'Datos de demostración')");
  let creados = 0;
  for (const [nombre, c, m, modelo, costo, precio, stock, min, tipo = 'PRODUCTO'] of PRODUCTOS) {
    if (db.prepare('SELECT 1 FROM productos WHERE nombre = ?').get(nombre)) continue;
    const codigo = `PRO${pad(nextSeq('sec_producto'), 6)}`;
    const id = ins.run(codigo, nombre, cat(c), marca(m), modelo, costo, precio, stock, min, tipo).lastInsertRowid;
    if (stock > 0) kardex.run(id, stock, stock);
    creados++;
  }
  const insC = db.prepare('INSERT OR IGNORE INTO clientes (tipo_identificacion, identificacion, nombre, telefono, email) VALUES (?,?,?,?,?)');
  CLIENTES.forEach((c) => insC.run(...c));

  const insU = db.prepare('INSERT OR IGNORE INTO usuarios (nombre, usuario, password_hash, rol) VALUES (?,?,?,?)');
  insU.run('Carlos Mora', 'carlos', bcrypt.hashSync('tecnico123', 10), 'TECNICO');
  insU.run('Ana Vendedora', 'ana', bcrypt.hashSync('venta123', 10), 'VENDEDOR');

  // RUC de prueba para poder emitir facturas en ambiente de PRUEBAS
  if (!getConfig().ruc) setConfig({ ruc: '1710034065001', dir_matriz: 'Av. Principal y Calle 1, Quito', telefono: '0991234567' });

  console.log(`✅ Datos de demostración cargados (${creados} productos nuevos).`);
  console.log('   Usuarios de prueba: carlos / tecnico123 (técnico), ana / venta123 (vendedora)');
});
