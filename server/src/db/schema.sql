-- =====================================================================
--  GALAXIAS T.J.I  -  Esquema de base de datos (SQLite)
--  Todas las tablas usan CREATE TABLE IF NOT EXISTS: se puede ejecutar
--  en cada arranque sin perder datos.
-- =====================================================================

-- Usuarios del sistema (administrador, vendedor, técnico)
CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  usuario       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  rol           TEXT NOT NULL DEFAULT 'VENDEDOR' CHECK (rol IN ('ADMIN','VENDEDOR','TECNICO')),
  activo        INTEGER NOT NULL DEFAULT 1,
  creado        TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Configuración clave/valor (datos de la empresa, SRI, secuenciales, correo)
CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT
);

-- Catálogos
CREATE TABLE IF NOT EXISTS categorias (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE IF NOT EXISTS marcas (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE COLLATE NOCASE
);

-- Productos, repuestos, accesorios y servicios
-- "codigo" y "codigo_barras" son ÚNICOS (sin distinguir mayúsculas): un mismo
-- código nunca puede registrarse dos veces.
CREATE TABLE IF NOT EXISTS productos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  codigo_barras  TEXT UNIQUE COLLATE NOCASE,
  nombre         TEXT NOT NULL,
  descripcion    TEXT,
  categoria_id   INTEGER REFERENCES categorias(id),
  marca_id       INTEGER REFERENCES marcas(id),
  modelo_compatible TEXT,
  tipo           TEXT NOT NULL DEFAULT 'PRODUCTO' CHECK (tipo IN ('PRODUCTO','SERVICIO')),
  costo          REAL NOT NULL DEFAULT 0,      -- costo de compra (con IVA)
  precio         REAL NOT NULL DEFAULT 0,      -- PVP final (con IVA si aplica)
  precio_mayor   REAL NOT NULL DEFAULT 0,
  aplica_iva     INTEGER NOT NULL DEFAULT 1,
  stock          INTEGER NOT NULL DEFAULT 0,
  stock_min      INTEGER NOT NULL DEFAULT 1,
  ubicacion      TEXT,
  activo         INTEGER NOT NULL DEFAULT 1,
  creado         TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  actualizado    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_productos_nombre ON productos(nombre);

-- Kardex: cada entrada/salida de inventario queda registrada
CREATE TABLE IF NOT EXISTS inventario_movimientos (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id      INTEGER NOT NULL REFERENCES productos(id),
  tipo             TEXT NOT NULL CHECK (tipo IN ('INICIAL','ENTRADA','SALIDA','AJUSTE','VENTA','ANULACION','REPARACION')),
  cantidad         INTEGER NOT NULL,          -- positivo entra, negativo sale
  stock_resultante INTEGER NOT NULL,
  costo_unitario   REAL,
  referencia       TEXT,
  nota             TEXT,
  usuario_id       INTEGER REFERENCES usuarios(id),
  fecha            TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_kardex_producto ON inventario_movimientos(producto_id);

-- Clientes (tipo_identificacion según SRI: 04 RUC, 05 Cédula, 06 Pasaporte, 07 Consumidor final)
CREATE TABLE IF NOT EXISTS clientes (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo_identificacion TEXT NOT NULL DEFAULT '05' CHECK (tipo_identificacion IN ('04','05','06','07')),
  identificacion      TEXT NOT NULL UNIQUE,
  nombre              TEXT NOT NULL,
  telefono            TEXT,
  email               TEXT,
  direccion           TEXT,
  acepta_correos      INTEGER NOT NULL DEFAULT 1,
  notas               TEXT,
  creado              TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_clientes_nombre ON clientes(nombre);

-- Caja (apertura / cierre)
CREATE TABLE IF NOT EXISTS cajas (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id       INTEGER NOT NULL REFERENCES usuarios(id),
  fecha_apertura   TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  monto_apertura   REAL NOT NULL DEFAULT 0,
  fecha_cierre     TEXT,
  usuario_cierre_id INTEGER REFERENCES usuarios(id),
  total_ingresos   REAL,
  total_egresos    REAL,
  efectivo_esperado REAL,
  monto_fisico     REAL,
  diferencia       REAL,
  estado           TEXT NOT NULL DEFAULT 'ABIERTA' CHECK (estado IN ('ABIERTA','CERRADA')),
  observacion      TEXT
);

-- Movimientos de caja (ventas, recargas, abonos de reparaciones, gastos...)
CREATE TABLE IF NOT EXISTS caja_movimientos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  caja_id       INTEGER NOT NULL REFERENCES cajas(id),
  tipo          TEXT NOT NULL CHECK (tipo IN ('INGRESO','EGRESO')),
  origen        TEXT NOT NULL CHECK (origen IN ('VENTA','RECARGA','REPARACION','MANUAL','ANULACION')),
  concepto      TEXT NOT NULL,
  monto         REAL NOT NULL,
  forma_pago    TEXT NOT NULL DEFAULT 'EFECTIVO',
  referencia_id INTEGER,
  usuario_id    INTEGER REFERENCES usuarios(id),
  fecha         TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_caja_mov ON caja_movimientos(caja_id);

-- Documentos de venta: FACTURA, NOTA_VENTA, NOTA_ENTREGA
CREATE TABLE IF NOT EXISTS ventas (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo_documento TEXT NOT NULL CHECK (tipo_documento IN ('FACTURA','NOTA_VENTA','NOTA_ENTREGA')),
  secuencial     INTEGER NOT NULL,
  numero         TEXT NOT NULL,
  cliente_id     INTEGER NOT NULL REFERENCES clientes(id),
  usuario_id     INTEGER NOT NULL REFERENCES usuarios(id),
  caja_id        INTEGER REFERENCES cajas(id),
  reparacion_id  INTEGER REFERENCES reparaciones(id),
  fecha          TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  subtotal_iva   REAL NOT NULL DEFAULT 0,
  subtotal_0     REAL NOT NULL DEFAULT 0,
  descuento      REAL NOT NULL DEFAULT 0,
  iva            REAL NOT NULL DEFAULT 0,
  total          REAL NOT NULL DEFAULT 0,
  forma_pago     TEXT NOT NULL DEFAULT 'EFECTIVO',
  cobrado        INTEGER NOT NULL DEFAULT 1,
  estado         TEXT NOT NULL DEFAULT 'EMITIDA' CHECK (estado IN ('EMITIDA','ANULADA')),
  clave_acceso   TEXT,
  estado_sri     TEXT NOT NULL DEFAULT 'NO_APLICA',
  xml            TEXT,
  observacion    TEXT,
  email_enviado  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (tipo_documento, numero)
);
CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON ventas(fecha);

CREATE TABLE IF NOT EXISTS venta_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  venta_id    INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  producto_id INTEGER REFERENCES productos(id),
  codigo      TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  cantidad    REAL NOT NULL,
  precio      REAL NOT NULL,     -- PVP unitario con IVA
  descuento   REAL NOT NULL DEFAULT 0,
  aplica_iva  INTEGER NOT NULL DEFAULT 1,
  base        REAL NOT NULL,     -- subtotal sin IVA
  total       REAL NOT NULL,     -- subtotal con IVA
  imei        TEXT
);

-- Órdenes de servicio técnico / reparaciones
CREATE TABLE IF NOT EXISTS reparaciones (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo            TEXT NOT NULL UNIQUE,
  cliente_id        INTEGER NOT NULL REFERENCES clientes(id),
  tipo_equipo       TEXT NOT NULL DEFAULT 'CELULAR',
  marca             TEXT NOT NULL,
  modelo            TEXT NOT NULL,
  imei              TEXT,
  color             TEXT,
  clave_patron      TEXT,
  estado_fisico     TEXT,
  bateria           TEXT,
  accesorios        TEXT,
  sim_memoria       TEXT,
  falla             TEXT NOT NULL,
  diagnostico       TEXT,
  garantia_dias     INTEGER NOT NULL DEFAULT 30,
  costo_estimado    REAL NOT NULL DEFAULT 0,
  costo_final       REAL,
  abonado           REAL NOT NULL DEFAULT 0,
  estado            TEXT NOT NULL DEFAULT 'RECIBIDO'
                    CHECK (estado IN ('RECIBIDO','DIAGNOSTICO','EN_REPARACION','ESPERA_REPUESTO','LISTO','ENTREGADO','CANCELADO')),
  tecnico_id        INTEGER REFERENCES usuarios(id),
  usuario_id        INTEGER REFERENCES usuarios(id),
  fecha_ingreso     TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  fecha_estimada    TEXT,
  fecha_entrega     TEXT,
  foto              TEXT,
  observaciones     TEXT
);
CREATE INDEX IF NOT EXISTS idx_reparaciones_estado ON reparaciones(estado);

CREATE TABLE IF NOT EXISTS reparacion_historial (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  reparacion_id INTEGER NOT NULL REFERENCES reparaciones(id) ON DELETE CASCADE,
  estado        TEXT NOT NULL,
  nota          TEXT,
  usuario_id    INTEGER REFERENCES usuarios(id),
  fecha         TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Recargas de saldo celular
CREATE TABLE IF NOT EXISTS recargas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  operadora  TEXT NOT NULL,
  numero     TEXT NOT NULL,
  monto      REAL NOT NULL,
  comision   REAL NOT NULL DEFAULT 0,
  forma_pago TEXT NOT NULL DEFAULT 'EFECTIVO',
  estado     TEXT NOT NULL DEFAULT 'REALIZADA' CHECK (estado IN ('REALIZADA','ANULADA')),
  caja_id    INTEGER REFERENCES cajas(id),
  usuario_id INTEGER REFERENCES usuarios(id),
  fecha      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Registro de correos enviados
CREATE TABLE IF NOT EXISTS correos_log (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  destino   TEXT NOT NULL,
  asunto    TEXT NOT NULL,
  tipo      TEXT NOT NULL,
  ok        INTEGER NOT NULL,
  error     TEXT,
  fecha     TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
