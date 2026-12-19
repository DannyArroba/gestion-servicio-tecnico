# 📱 Galaxias T.J.I — Sistema de Gestión

Aplicación web para el local **Galaxias T.J.I**: servicio técnico de celulares, venta de repuestos,
accesorios, forros, recargas y facturación electrónica (SRI Ecuador).

- **Frontend:** React 18 + Vite (modular, diseño responsivo, menú lateral)
- **Backend:** Node.js + Express 5
- **Base de datos:** SQLite (un solo archivo local, sin instalar servidores)

---

## 🚀 Arranque rápido

Requisitos: **Node.js 20 o superior** ([nodejs.org](https://nodejs.org)).

```powershell
# 1. Instalar dependencias (solo la primera vez)
npm run install:all

# 2. (Opcional) Cargar productos y clientes de ejemplo
npm run seed

# 3. Iniciar en modo desarrollo (API + interfaz)
npm run dev
```

Abra **http://localhost:5173** e ingrese con:

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `admin123` | Administrador |
| `carlos` | `tecnico123` | Técnico *(solo si ejecutó `npm run seed`)* |
| `ana` | `venta123` | Vendedora *(solo si ejecutó `npm run seed`)* |

> ⚠️ Cambie la contraseña de `admin` apenas ingrese (ícono 🔑 arriba a la derecha).

### Uso diario en el local (modo producción)

```powershell
npm run build   # compila la interfaz (solo cuando haya cambios)
npm start       # inicia todo en http://localhost:4000
```

Desde otros equipos o celulares de la misma red Wi‑Fi: `http://IP-DE-LA-PC:4000`
(ver la IP con `ipconfig`).

---

## 🧩 Módulos

| Módulo | Qué hace |
|---|---|
| **Dashboard** | Ventas del día/mes, reparaciones en taller, recargas, stock bajo, gráfico de 7 días |
| **Punto de Venta** | Venta rápida con lector de código de barras, factura / nota de venta / nota de entrega, cálculo de IVA y cambio |
| **Facturas y Notas** | Historial de comprobantes, reimpresión (ticket 80mm o A4), envío por correo, XML, anulación |
| **Notas de Entrega** | Documentos internos de entrega de mercadería |
| **Recargas** | Claro, Movistar, CNT, Tuenti… con comisión y registro en caja |
| **Servicio Técnico** | Recepción del equipo (marca, modelo, IMEI, color, clave/patrón, accesorios, foto, falla), estados, abonos, entrega, WhatsApp y correo al cliente, orden impresa |
| **Inventario** | Productos, repuestos, forros y servicios. **Códigos únicos** (no se puede repetir un código ni código de barras), kardex, entradas/salidas/ajustes, stock mínimo |
| **Clientes** | Cédula/RUC validados, teléfono, correo, historial, envío masivo de correos |
| **Caja** | Apertura, ingresos/egresos, cierre con cuadre de efectivo e impresión |
| **Reportes** | Ventas por día, forma de pago, categoría, vendedor, top productos, IVA, utilidad; exportación CSV (Excel) |
| **Usuarios** | Roles: Administrador, Vendedor, Técnico |
| **Configuración** | Datos del negocio, SRI, correo SMTP, textos de tickets, respaldo de la base de datos |
| **Notificaciones** | Campana arriba a la derecha con alertas en vivo: productos agotados o con stock bajo, equipos listos o sin retirar, reparaciones atrasadas, equipos sin diagnosticar, caja cerrada o sin cerrar. Suena una campanita cuando llega una nueva (se puede silenciar) |

**Interfaz:** tema claro u oscuro (botón ☀️/🌙 arriba a la derecha; se recuerda por equipo), sonidos en las acciones y animaciones al cambiar de módulo. Estilos con Tailwind CSS v4 + variables de tema en `client/src/styles/global.css`.

---

## 📚 Documentación

- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) — estructura del código, cómo agregar módulos, API
- [docs/BASE_DE_DATOS.md](docs/BASE_DE_DATOS.md) — tablas y relaciones
- [docs/FACTURACION_ELECTRONICA.md](docs/FACTURACION_ELECTRONICA.md) — SRI: qué está hecho y cómo conectar la firma
- [docs/MANUAL_USUARIO.md](docs/MANUAL_USUARIO.md) — guía de uso para el personal del local

---

## 📁 Estructura

```
galaxias-tji/
├── server/                 ← API Node.js
│   ├── src/
│   │   ├── index.js        ← arranque del servidor
│   │   ├── db/             ← esquema SQL, conexión, datos iniciales
│   │   ├── middleware/     ← sesión (JWT) y manejo de errores
│   │   ├── services/       ← ventas, SRI (clave de acceso + XML), correo
│   │   ├── modules/        ← un módulo por carpeta (rutas de la API)
│   │   └── utils/          ← utilidades y validaciones (cédula, RUC)
│   └── data/galaxias.db    ← BASE DE DATOS (se crea sola)
├── client/                 ← Interfaz React
│   └── src/
│       ├── modules/        ← una carpeta por módulo + registry.js
│       ├── components/     ← Layout y componentes reutilizables
│       ├── context/        ← sesión y notificaciones
│       └── api/            ← cliente HTTP
└── docs/                   ← documentación
```

## 💾 Respaldo

Todos los datos están en `server/data/galaxias.db`. Descargue copias desde
**Configuración → Respaldo** o copie ese archivo con el sistema apagado.
