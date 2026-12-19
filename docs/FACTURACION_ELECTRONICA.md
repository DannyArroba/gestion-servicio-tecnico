# Facturación electrónica (SRI Ecuador)

## Estado actual

| Paso | Estado |
|---|---|
| Numeración `001-001-000000001` por establecimiento y punto de emisión | ✅ Hecho |
| **Clave de acceso** de 49 dígitos con dígito verificador módulo 11 | ✅ Hecho |
| **XML de factura** versión 1.1.0 (infoTributaria, infoFactura, detalles, pagos, infoAdicional) | ✅ Hecho |
| Cálculo de IVA 15% / 0%, códigos de porcentaje y formas de pago (tabla 24) | ✅ Hecho |
| RIDE (representación impresa) en ticket y A4, envío por correo con el XML adjunto | ✅ Hecho |
| Cliente SOAP para **recepción** y **autorización** del SRI (pruebas y producción) | ✅ Hecho (`enviarAlSri`, `consultarAutorizacion`) |
| **Firma electrónica XAdES-BES** con el certificado `.p12` | ⏳ Pendiente: requiere su certificado |

Mientras no se conecte la firma, cada factura queda con `estado_sri = PENDIENTE_FIRMA`.
Las **notas de venta** (RIMPE Negocio Popular) y **notas de entrega** no requieren autorización electrónica.

## Archivos

- `server/src/services/sri.service.js` → clave de acceso, XML, web services.
- `server/src/services/ventas.service.js` → genera clave y XML al emitir cada factura.

## Para emitir en producción

1. **Obtener la firma electrónica** (.p12) de una entidad autorizada (Banco Central, Security Data, ANF, Uanataca, etc.).
2. **Solicitar en el SRI** (SRI en línea → Facturación electrónica) el paso a ambiente de pruebas.
3. En **Configuración → Empresa** ingrese RUC, razón social y dirección exactamente como en el RUC.
4. En **Configuración → Facturación SRI** verifique establecimiento, punto de emisión y ambiente `1 - Pruebas`.
5. **Implementar `firmarXml(xml, cfg)`** en `sri.service.js`. Opciones:
   - Usar una librería de Node para XAdES-BES compatible con el SRI (por ejemplo, paquetes de la comunidad
     ecuatoriana basados en `node-forge`). Verifique la librería con facturas de prueba antes de usarla en producción.
   - O usar un servicio/API de facturación electrónica de un proveedor autorizado, enviando el XML generado.
6. Después de firmar: llamar `enviarAlSri(xmlFirmado, cfg.ambiente)`; si la respuesta es `RECIBIDA`,
   llamar `consultarAutorizacion(claveAcceso, cfg.ambiente)` y guardar `estado_sri = 'AUTORIZADO'`
   y el número/fecha de autorización en la tabla `ventas`.
7. Realizar las facturas de prueba que pide el SRI y luego cambiar el ambiente a `2 - Producción`.

Esquema sugerido para conectar en `ventas.service.js` (después de crear la factura):

```js
import { firmarXml, enviarAlSri, consultarAutorizacion } from './sri.service.js';

export async function procesarFacturaSri(ventaId) {
  const v = db.prepare('SELECT * FROM ventas WHERE id = ?').get(ventaId);
  const cfg = getConfig();
  const firmado = await firmarXml(v.xml, cfg);
  if (!firmado) return; // sin firma configurada
  const recepcion = await enviarAlSri(firmado, cfg.ambiente);
  if (recepcion.estado !== 'RECIBIDA') {
    db.prepare("UPDATE ventas SET estado_sri = 'DEVUELTA' WHERE id = ?").run(ventaId);
    return recepcion.mensajes;
  }
  const aut = await consultarAutorizacion(v.clave_acceso, cfg.ambiente);
  db.prepare('UPDATE ventas SET estado_sri = ?, xml = ? WHERE id = ?').run(aut.estado, firmado, ventaId);
}
```

## Notas normativas

- Facturas a **CONSUMIDOR FINAL** (9999999999999) no pueden superar **$50** → el sistema lo bloquea.
- Una factura autorizada **no se anula borrándola**: se anula en el portal del SRI o con una **nota de crédito**.
  La anulación del sistema devuelve stock y dinero de caja, pero recuerde gestionar la anulación en el SRI.
- Verifique siempre las tarifas vigentes de IVA (actualmente 15%) en Configuración.
