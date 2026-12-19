# Arquitectura

## Visión general

```
 Navegador (React)  ──HTTP/JSON──►  API Node/Express  ──►  SQLite (server/data/galaxias.db)
   client/src                         server/src
```

- En **desarrollo** (`npm run dev`) Vite sirve la interfaz en `:5173` y redirige `/api` y `/uploads` al servidor en `:4000`.
- En **producción** (`npm run build && npm start`) el servidor Node entrega también la interfaz compilada (`client/dist`) en `:4000`.

## Backend (`server/src`)

| Carpeta | Contenido |
|---|---|
| `index.js` | Crea la app Express, monta los módulos, sirve archivos estáticos |
| `db/schema.sql` | Definición de todas las tablas (idempotente) |
| `db/connection.js` | Conexión `better-sqlite3`, `migrate()`, `tx()` para transacciones |
| `db/init.js` | Datos mínimos: configuración, categorías, marcas, consumidor final, usuario admin |
| `db/seed-demo.js` | Datos de ejemplo (`npm run seed`) |
| `middleware/auth.js` | JWT: `requireAuth`, `requireRole('ADMIN', ...)` |
| `middleware/errors.js` | Traduce errores (ej. código duplicado) a mensajes claros |
| `services/ventas.service.js` | **Núcleo de ventas**: valida stock, kardex, numeración, IVA, XML, caja |
| `services/sri.service.js` | Clave de acceso (módulo 11), XML factura v1.1.0, web services SRI |
| `services/mail.service.js` | Envío de correos con Nodemailer y plantilla HTML |
| `utils/helpers.js` | `AppError`, redondeo, configuración, secuenciales, validación de cédula/RUC, caja |
| `modules/<nombre>/<nombre>.routes.js` | Rutas de cada módulo |

### Reglas de negocio importantes

- **Códigos únicos de producto**: `codigo` y `codigo_barras` son `UNIQUE COLLATE NOCASE` en la base de datos
  y además se valida que un código no coincida con el código de barras de otro producto (`verificarCodigos`).
  La interfaz avisa en vivo mientras se escribe (`GET /api/productos/verificar-codigo`).
- **Todo cobro pasa por caja**: ventas, recargas y abonos de reparaciones requieren una caja abierta y crean un `caja_movimientos`.
- **Transacciones**: una venta (documento + ítems + stock + kardex + caja) se guarda completa o no se guarda.
- **Precios con IVA**: el PVP se guarda con IVA incluido; la base imponible se calcula como `total / (1 + IVA)`.
- **Facturas a consumidor final** no pueden superar $50 (normativa SRI).
- **Anulaciones** devuelven el stock y registran un egreso en caja.
- **Productos** no se borran, se desactivan (para conservar el historial).

## Frontend (`client/src`)

| Carpeta | Contenido |
|---|---|
| `main.jsx` | Router y proveedores (sesión, notificaciones) |
| `modules/registry.js` | **Registro de módulos**: menú lateral + rutas + permisos por rol |
| `modules/<nombre>/` | Páginas y componentes de cada módulo |
| `components/Layout.jsx` | Menú lateral, barra superior, pie |
| `components/ui.jsx` | Modal, Card, Field, Badge, StatCard, PrintArea, `useFetch`, `useDebounce` |
| `api/http.js` | Cliente HTTP con token |
| `styles/global.css` | Estilos (variables de color, responsivo, impresión) |

### Cómo agregar un módulo nuevo

1. Backend: crear `server/src/modules/garantias/garantias.routes.js` exportando un `Router`, y montarlo en `index.js`:
   `app.use('/api/garantias', garantiasRoutes);`
2. Si necesita tablas, agregarlas a `db/schema.sql` con `CREATE TABLE IF NOT EXISTS` (se crean al reiniciar).
3. Frontend: crear `client/src/modules/garantias/GarantiasPage.jsx`.
4. Registrar en `client/src/modules/registry.js`:
   ```js
   { path: '/garantias', label: 'Garantías', icon: ShieldCheck, section: 'Taller', roles: ['ADMIN','TECNICO'],
     component: lazy(() => import('./garantias/GarantiasPage')) },
   ```
   El menú y la ruta aparecen automáticamente.

## API (resumen)

Todas las rutas (excepto login) requieren `Authorization: Bearer <token>`.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Iniciar sesión |
| GET | `/api/productos?q=&categoria_id=&stock=bajo` | Listar productos |
| GET | `/api/productos/codigo/:codigo` | Buscar por código o código de barras |
| GET | `/api/productos/verificar-codigo?codigo=` | ¿El código está libre? |
| POST/PUT | `/api/productos[/:id]` | Crear / editar |
| POST | `/api/productos/:id/movimiento` | Entrada, salida o ajuste de stock |
| GET | `/api/productos/:id/kardex` | Movimientos del producto |
| GET/POST | `/api/catalogos/categorias` · `/marcas` | Catálogos |
| GET/POST/PUT | `/api/clientes` | Clientes |
| POST | `/api/clientes/correo-masivo` | Correo a todos los clientes |
| GET/POST | `/api/ventas` | Documentos de venta |
| POST | `/api/ventas/:id/anular` · `/email` | Anular / enviar por correo |
| GET | `/api/ventas/:id/xml` | XML de factura electrónica |
| GET | `/api/caja/actual` · `/historial` | Estado de caja |
| POST | `/api/caja/abrir` · `/movimiento` · `/cerrar` | Operaciones de caja |
| GET/POST | `/api/reparaciones` | Órdenes de servicio |
| POST | `/api/reparaciones/:id/estado` · `/abono` · `/entregar` · `/foto` · `/notificar` | Flujo del taller |
| GET/POST | `/api/recargas` | Recargas |
| GET | `/api/reportes/dashboard` · `/ventas` · `/inventario` | Reportes |
| GET/PUT | `/api/config` | Configuración |
| GET | `/api/config/respaldo` | Descargar respaldo de la BD |

## Seguridad

- Contraseñas guardadas con **bcrypt**.
- Sesiones con **JWT** (cambie `JWT_SECRET` en `server/.env`, copiando `server/.env.example`).
- Permisos por rol en el servidor (`requireRole`) y en la interfaz (registry).
- Las fotos de equipos (`/uploads`) son accesibles sin sesión dentro de la red local.
- La contraseña SMTP se guarda en la base de datos local; proteja el acceso al equipo y a los respaldos.
