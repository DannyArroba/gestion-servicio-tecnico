// =====================================================================
//  Facturación electrónica - SRI Ecuador (esquema offline, factura v1.1.0)
//
//  Este servicio hace:
//   1. Genera la CLAVE DE ACCESO de 49 dígitos (con dígito verificador módulo 11).
//   2. Genera el XML de la factura según la ficha técnica del SRI.
//   3. Envía y consulta autorización en los web services del SRI.
//
//  Lo que falta para emitir en producción: FIRMAR el XML (XAdES-BES) con el
//  certificado de firma electrónica (.p12) del contribuyente. Ver
//  docs/FACTURACION_ELECTRONICA.md para conectar la firma.
// =====================================================================
import { pad, round2 } from '../utils/helpers.js';

export const SRI_URLS = {
  1: {
    recepcion: 'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline',
    autorizacion: 'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline',
  },
  2: {
    recepcion: 'https://cel.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline',
    autorizacion: 'https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline',
  },
};

// Tabla 24 SRI - Formas de pago
export const FORMA_PAGO_SRI = {
  EFECTIVO: '01',
  TRANSFERENCIA: '20',
  DEUNA: '20',
  TARJETA_DEBITO: '16',
  TARJETA_CREDITO: '19',
  CREDITO: '20',
};

// Tabla 17 SRI - Código de porcentaje de IVA
export function codigoPorcentajeIva(pct) {
  return { 0: '0', 12: '2', 14: '3', 15: '4', 5: '5', 13: '10' }[Number(pct)] ?? '4';
}

/** Dígito verificador módulo 11 (pesos 2..7 desde la derecha). */
export function modulo11(cadena) {
  let factor = 2;
  let suma = 0;
  for (let i = cadena.length - 1; i >= 0; i--) {
    suma += Number(cadena[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const dv = 11 - (suma % 11);
  if (dv === 11) return 0;
  if (dv === 10) return 1;
  return dv;
}

/**
 * Clave de acceso: fecha(8) + tipoComprobante(2) + ruc(13) + ambiente(1)
 * + serie(6) + secuencial(9) + códigoNumérico(8) + tipoEmisión(1) + dígito(1) = 49
 */
export function generarClaveAcceso({ fecha, codDoc = '01', ruc, ambiente, estab, ptoEmi, secuencial, codigoNumerico }) {
  const [y, m, d] = fecha.slice(0, 10).split('-');
  const codNum = codigoNumerico || pad(Math.floor(Math.random() * 1e8), 8);
  const base = `${d}${m}${y}${codDoc}${pad(ruc || '0', 13)}${ambiente}${pad(estab, 3)}${pad(ptoEmi, 3)}${pad(secuencial, 9)}${codNum}1`;
  return base + modulo11(base);
}

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const n2 = (v) => round2(v).toFixed(2);
const n6 = (v) => (Math.round(Number(v) * 1e6) / 1e6).toFixed(6);

/** Genera el XML (sin firmar) de una factura. */
export function generarXmlFactura({ venta, items, cliente, cfg }) {
  const ivaPct = Number(cfg.iva_porcentaje || 15);
  const codIva = codigoPorcentajeIva(ivaPct);
  const [y, m, d] = venta.fecha.slice(0, 10).split('-');

  const detalles = items
    .map((it) => {
      const precioSinIva = it.aplica_iva ? it.precio / (1 + ivaPct / 100) : it.precio;
      const descSinIva = it.aplica_iva ? it.descuento / (1 + ivaPct / 100) : it.descuento;
      const ivaLinea = it.aplica_iva ? round2(it.base * (ivaPct / 100)) : 0;
      return `    <detalle>
      <codigoPrincipal>${esc(it.codigo)}</codigoPrincipal>
      <descripcion>${esc(it.descripcion)}</descripcion>
      <cantidad>${n6(it.cantidad)}</cantidad>
      <precioUnitario>${n6(precioSinIva)}</precioUnitario>
      <descuento>${n2(descSinIva)}</descuento>
      <precioTotalSinImpuesto>${n2(it.base)}</precioTotalSinImpuesto>
      <impuestos>
        <impuesto>
          <codigo>2</codigo>
          <codigoPorcentaje>${it.aplica_iva ? codIva : '0'}</codigoPorcentaje>
          <tarifa>${it.aplica_iva ? ivaPct : 0}</tarifa>
          <baseImponible>${n2(it.base)}</baseImponible>
          <valor>${n2(ivaLinea)}</valor>
        </impuesto>
      </impuestos>
    </detalle>`;
    })
    .join('\n');

  const impuestos = [];
  if (venta.subtotal_iva > 0)
    impuestos.push(`      <totalImpuesto>
        <codigo>2</codigo>
        <codigoPorcentaje>${codIva}</codigoPorcentaje>
        <baseImponible>${n2(venta.subtotal_iva)}</baseImponible>
        <valor>${n2(venta.iva)}</valor>
      </totalImpuesto>`);
  if (venta.subtotal_0 > 0 || impuestos.length === 0)
    impuestos.push(`      <totalImpuesto>
        <codigo>2</codigo>
        <codigoPorcentaje>0</codigoPorcentaje>
        <baseImponible>${n2(venta.subtotal_0)}</baseImponible>
        <valor>0.00</valor>
      </totalImpuesto>`);

  const adicionales = [
    cliente.email && `    <campoAdicional nombre="Email">${esc(cliente.email)}</campoAdicional>`,
    cliente.telefono && `    <campoAdicional nombre="Telefono">${esc(cliente.telefono)}</campoAdicional>`,
    cliente.direccion && `    <campoAdicional nombre="Direccion">${esc(cliente.direccion)}</campoAdicional>`,
    cfg.regimen && `    <campoAdicional nombre="Regimen">${esc(cfg.regimen)}</campoAdicional>`,
  ].filter(Boolean);

  return `<?xml version="1.0" encoding="UTF-8"?>
<factura id="comprobante" version="1.1.0">
  <infoTributaria>
    <ambiente>${cfg.ambiente}</ambiente>
    <tipoEmision>1</tipoEmision>
    <razonSocial>${esc(cfg.razon_social)}</razonSocial>
    <nombreComercial>${esc(cfg.nombre_comercial)}</nombreComercial>
    <ruc>${esc(cfg.ruc)}</ruc>
    <claveAcceso>${venta.clave_acceso}</claveAcceso>
    <codDoc>01</codDoc>
    <estab>${pad(cfg.estab, 3)}</estab>
    <ptoEmi>${pad(cfg.pto_emi, 3)}</ptoEmi>
    <secuencial>${pad(venta.secuencial, 9)}</secuencial>
    <dirMatriz>${esc(cfg.dir_matriz)}</dirMatriz>
  </infoTributaria>
  <infoFactura>
    <fechaEmision>${d}/${m}/${y}</fechaEmision>
    <dirEstablecimiento>${esc(cfg.dir_establecimiento || cfg.dir_matriz)}</dirEstablecimiento>
${cfg.contribuyente_especial ? `    <contribuyenteEspecial>${esc(cfg.contribuyente_especial)}</contribuyenteEspecial>\n` : ''}    <obligadoContabilidad>${cfg.obligado_contabilidad === 'SI' ? 'SI' : 'NO'}</obligadoContabilidad>
    <tipoIdentificacionComprador>${cliente.tipo_identificacion}</tipoIdentificacionComprador>
    <razonSocialComprador>${esc(cliente.nombre)}</razonSocialComprador>
    <identificacionComprador>${esc(cliente.identificacion)}</identificacionComprador>
    <totalSinImpuestos>${n2(venta.subtotal_iva + venta.subtotal_0)}</totalSinImpuestos>
    <totalDescuento>${n2(venta.descuento)}</totalDescuento>
    <totalConImpuestos>
${impuestos.join('\n')}
    </totalConImpuestos>
    <propina>0.00</propina>
    <importeTotal>${n2(venta.total)}</importeTotal>
    <moneda>DOLAR</moneda>
    <pagos>
      <pago>
        <formaPago>${FORMA_PAGO_SRI[venta.forma_pago] || '01'}</formaPago>
        <total>${n2(venta.total)}</total>
      </pago>
    </pagos>
  </infoFactura>
  <detalles>
${detalles}
  </detalles>
${adicionales.length ? `  <infoAdicional>\n${adicionales.join('\n')}\n  </infoAdicional>\n` : ''}</factura>`;
}

/**
 * PUNTO DE INTEGRACIÓN: firma XAdES-BES.
 * Reemplace esta función por una implementación real que use su archivo .p12
 * (ver docs/FACTURACION_ELECTRONICA.md). Mientras no exista, la factura queda
 * en estado PENDIENTE_FIRMA y NO se envía al SRI.
 */
export async function firmarXml(/* xml, cfg */) {
  return null;
}

/** Envía un XML FIRMADO al web service de recepción del SRI. */
export async function enviarAlSri(xmlFirmado, ambiente) {
  const body = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.recepcion">
  <soapenv:Header/><soapenv:Body><ec:validarComprobante><xml>${Buffer.from(xmlFirmado).toString('base64')}</xml></ec:validarComprobante></soapenv:Body>
</soapenv:Envelope>`;
  const res = await fetch(SRI_URLS[ambiente].recepcion, { method: 'POST', headers: { 'Content-Type': 'text/xml;charset=UTF-8' }, body });
  const text = await res.text();
  const estado = text.match(/<estado>(.*?)<\/estado>/)?.[1] || 'ERROR';
  const mensajes = [...text.matchAll(/<mensaje>(.*?)<\/mensaje>/g)].map((m) => m[1]);
  return { estado, mensajes, raw: text };
}

/** Consulta la autorización de un comprobante por su clave de acceso. */
export async function consultarAutorizacion(claveAcceso, ambiente) {
  const body = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.autorizacion">
  <soapenv:Header/><soapenv:Body><ec:autorizacionComprobante><claveAccesoComprobante>${claveAcceso}</claveAccesoComprobante></ec:autorizacionComprobante></soapenv:Body>
</soapenv:Envelope>`;
  const res = await fetch(SRI_URLS[ambiente].autorizacion, { method: 'POST', headers: { 'Content-Type': 'text/xml;charset=UTF-8' }, body });
  const text = await res.text();
  return {
    estado: text.match(/<estado>(.*?)<\/estado>/)?.[1] || 'SIN_RESPUESTA',
    numeroAutorizacion: text.match(/<numeroAutorizacion>(.*?)<\/numeroAutorizacion>/)?.[1],
    fechaAutorizacion: text.match(/<fechaAutorizacion>(.*?)<\/fechaAutorizacion>/)?.[1],
    mensajes: [...text.matchAll(/<mensaje>(.*?)<\/mensaje>/g)].map((m) => m[1]),
  };
}
