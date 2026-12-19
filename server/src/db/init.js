// Datos mínimos que el sistema necesita para funcionar la primera vez.
import bcrypt from 'bcryptjs';
import { db, migrate } from './connection.js';

export const CONSUMIDOR_FINAL = '9999999999999';

const CONFIG_DEFAULT = {
  // Empresa
  razon_social: 'CEDEÑO CEDEÑO NEXAR HERLANDO',
  nombre_comercial: 'GALAXIAS T.J.I',
  ruc: '',
  dir_matriz: '',
  dir_establecimiento: '',
  telefono: '',
  email: '',
  obligado_contabilidad: 'NO',
  regimen: 'RIMPE - Negocio Popular',
  contribuyente_especial: '',
  // Facturación electrónica SRI
  ambiente: '1', // 1 = Pruebas, 2 = Producción
  estab: '001',
  pto_emi: '001',
  iva_porcentaje: '15',
  sec_factura: '0',
  sec_nota_venta: '0',
  sec_nota_entrega: '0',
  sec_reparacion: '0',
  sec_producto: '0',
  // Correo (SMTP)
  smtp_host: '',
  smtp_port: '587',
  smtp_secure: '0',
  smtp_user: '',
  smtp_pass: '',
  smtp_from: '',
  // Tickets
  mensaje_ticket: '¡Gracias por su compra! Galaxias T.J.I - Servicio técnico de celulares',
  condiciones_reparacion:
    'Equipos no retirados en 60 días pasan a bodega. La garantía cubre únicamente la reparación realizada. No nos responsabilizamos por pérdida de información.',
};

const CATEGORIAS = ['Repuestos', 'Pantallas', 'Baterías', 'Forros / Cases', 'Micas / Vidrios', 'Cargadores', 'Cables', 'Audífonos', 'Accesorios', 'Celulares', 'Memorias', 'Servicios'];
const MARCAS = ['Samsung', 'Apple', 'Xiaomi', 'Motorola', 'Huawei', 'Honor', 'Oppo', 'Realme', 'Tecno', 'Infinix', 'ZTE', 'Nokia', 'Genérico'];

export function initDatabase() {
  migrate();

  const insertCfg = db.prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)');
  for (const [k, v] of Object.entries(CONFIG_DEFAULT)) insertCfg.run(k, v);

  const insCat = db.prepare('INSERT OR IGNORE INTO categorias (nombre) VALUES (?)');
  CATEGORIAS.forEach((c) => insCat.run(c));
  const insMarca = db.prepare('INSERT OR IGNORE INTO marcas (nombre) VALUES (?)');
  MARCAS.forEach((m) => insMarca.run(m));

  db.prepare(
    `INSERT OR IGNORE INTO clientes (tipo_identificacion, identificacion, nombre, acepta_correos)
     VALUES ('07', ?, 'CONSUMIDOR FINAL', 0)`
  ).run(CONSUMIDOR_FINAL);

  const hayUsuarios = db.prepare('SELECT COUNT(*) AS n FROM usuarios').get().n;
  if (!hayUsuarios) {
    db.prepare('INSERT INTO usuarios (nombre, usuario, password_hash, rol) VALUES (?, ?, ?, ?)').run(
      'Administrador',
      'admin',
      bcrypt.hashSync('admin123', 10),
      'ADMIN'
    );
    console.log('👤 Usuario inicial creado → usuario: admin  |  contraseña: admin123  (cámbiala en Usuarios)');
  }
}
