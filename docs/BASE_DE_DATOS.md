# Base de datos

Motor: **SQLite** — archivo `server/data/galaxias.db`. Se crea automáticamente al iniciar el servidor.
El esquema completo y comentado está en [`server/src/db/schema.sql`](../server/src/db/schema.sql).

Para abrirla y consultarla puede usar la extensión de VS Code **SQLite Viewer** o el programa **DB Browser for SQLite**.

## Diagrama de relaciones

```
usuarios ─┬─< ventas >── clientes ──< reparaciones >── usuarios (técnico)
          │     │                          │
          │     └─< venta_items >── productos ──< inventario_movimientos (kardex)
          │                           │   │
          │                  categorias   marcas
          │
          ├─< cajas ──< caja_movimientos   (ventas, recargas, abonos, gastos)
          └─< recargas
reparaciones ──< reparacion_historial
config (clave/valor) · correos_log
```

## Tablas

| Tabla | Descripción | Claves / restricciones |
|---|---|---|
| `usuarios` | Personas que usan el sistema | `usuario` único; rol ADMIN / VENDEDOR / TECNICO |
| `config` | Datos del negocio, SRI, secuenciales, SMTP | clave primaria `clave` |
| `categorias`, `marcas` | Catálogos | `nombre` único |
| `productos` | Productos, repuestos, accesorios, servicios | **`codigo` y `codigo_barras` únicos** (sin distinguir mayúsculas) |
| `inventario_movimientos` | Kardex: cada entrada/salida de stock | FK a `productos` |
| `clientes` | Clientes con tipo de identificación SRI | `identificacion` única |
| `ventas` | Facturas, notas de venta, notas de entrega | único `(tipo_documento, numero)`; `clave_acceso`, `xml`, `estado_sri` |
| `venta_items` | Detalle de cada documento | FK a `ventas`, `productos` |
| `cajas` | Aperturas y cierres de caja | estado ABIERTA / CERRADA |
| `caja_movimientos` | Ingresos y egresos | origen VENTA / RECARGA / REPARACION / MANUAL / ANULACION |
| `reparaciones` | Órdenes de servicio técnico | `codigo` único (RE000001) |
| `reparacion_historial` | Cambios de estado y notas | FK a `reparaciones` |
| `recargas` | Recargas de saldo | FK a `cajas` |
| `correos_log` | Registro de correos enviados | — |

## Numeración

Los secuenciales se guardan en `config`:

| Clave | Formato del número |
|---|---|
| `sec_factura` | `001-001-000000001` (establecimiento-punto-secuencial) |
| `sec_nota_venta` | `001-001-000000001` |
| `sec_nota_entrega` | `NE-0000001` |
| `sec_reparacion` | `RE000001` |
| `sec_producto` | `PRO000001` (código automático) |

Si ya venía emitiendo facturas en otro sistema, configure el **último secuencial usado** en
Configuración → Facturación SRI para continuar la numeración.

## Migrar datos del sistema anterior (EasyFact)

1. Exporte los productos de EasyFact a Excel/CSV.
2. Las columnas equivalentes son: Código → `codigo`, Código de barras → `codigo_barras`, Descripción → `nombre`,
   Costo con IVA → `costo`, PVP con IVA → `precio`, PX MAYOR → `precio_mayor`, Stock → `stock`, Stock Min → `stock_min`.
3. Se puede escribir un script de importación en `server/src/db/` siguiendo el ejemplo de `seed-demo.js`.
