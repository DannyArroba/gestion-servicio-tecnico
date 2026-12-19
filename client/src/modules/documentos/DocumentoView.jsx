import { useState } from 'react';
import { Printer, Mail, FileCode2, Ban, FileText, Receipt } from 'lucide-react';
import { api } from '../../api/http';
import { useConfig } from '../../api/config';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal, PrintArea, Badge, Button, Field } from '../../components/ui';
import { money, fechaHora, TIPO_DOC, FORMAS_PAGO } from '../../utils/format';

/** Ticket térmico (80mm) o formato A4 de un documento de venta. */
export function DocumentoImpreso({ venta: v, cfg, formato = 'ticket' }) {
  const tipo = TIPO_DOC[v.tipo_documento].label.toUpperCase();
  const ivaPct = cfg.iva_porcentaje || 15;
  if (formato === 'a4') {
    return (
      <div className="doc-a4">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, borderBottom: '2px solid #000', paddingBottom: 10 }}>
          <div>
            <h2 style={{ fontSize: 22 }}>{cfg.nombre_comercial}</h2>
            <div>{cfg.razon_social}</div>
            {cfg.ruc && <div>RUC: {cfg.ruc}</div>}
            <div>{cfg.dir_matriz}</div>
            {cfg.telefono && <div>Tel: {cfg.telefono}</div>}
            <div>{cfg.regimen}</div>
            <div>Obligado a llevar contabilidad: {cfg.obligado_contabilidad}</div>
          </div>
          <div style={{ border: '1px solid #000', padding: 10, minWidth: 260 }}>
            <b style={{ fontSize: 16 }}>{tipo}</b>
            <div>N° {v.numero}</div>
            {v.clave_acceso && (<><div style={{ marginTop: 6 }}>CLAVE DE ACCESO:</div><div className="mono" style={{ fontSize: 10, wordBreak: 'break-all' }}>{v.clave_acceso}</div>
              <div>Ambiente: {cfg.ambiente === '2' ? 'PRODUCCIÓN' : 'PRUEBAS'} · Emisión: NORMAL</div></>)}
            <div>Fecha: {fechaHora(v.fecha)}</div>
          </div>
        </div>
        <div style={{ margin: '10px 0' }}>
          <b>Cliente:</b> {v.cliente.nombre} · <b>Identificación:</b> {v.cliente.identificacion}
          {v.cliente.direccion && <> · <b>Dirección:</b> {v.cliente.direccion}</>}
          {v.cliente.telefono && <> · <b>Tel:</b> {v.cliente.telefono}</>}
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }} border="1" cellPadding="5">
          <thead><tr><th>Código</th><th>Descripción</th><th>Cant.</th><th>P. Unit.</th><th>Desc.</th><th>Total</th></tr></thead>
          <tbody>
            {v.items.map((i) => (
              <tr key={i.id}><td>{i.codigo}</td><td>{i.descripcion}{i.imei ? ` (IMEI ${i.imei})` : ''}</td><td align="center">{i.cantidad}</td><td align="right">{money(i.precio)}</td><td align="right">{money(i.descuento)}</td><td align="right">{money(i.total)}</td></tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, gap: 20 }}>
          <div>Forma de pago: {FORMAS_PAGO[v.forma_pago]}{v.observacion && <div>Obs: {v.observacion}</div>}</div>
          <table cellPadding="3" style={{ minWidth: 240 }}>
            <tbody>
              <tr><td>Subtotal {ivaPct}%</td><td align="right">{money(v.subtotal_iva)}</td></tr>
              <tr><td>Subtotal 0%</td><td align="right">{money(v.subtotal_0)}</td></tr>
              <tr><td>Descuento</td><td align="right">{money(v.descuento)}</td></tr>
              <tr><td>IVA {ivaPct}%</td><td align="right">{money(v.iva)}</td></tr>
              <tr><td><b>TOTAL</b></td><td align="right"><b>{money(v.total)}</b></td></tr>
            </tbody>
          </table>
        </div>
        {v.estado === 'ANULADA' && <h2 style={{ textAlign: 'center', color: '#b91c1c' }}>DOCUMENTO ANULADO</h2>}
      </div>
    );
  }
  return (
    <div className="ticket">
      <h4>{cfg.nombre_comercial}</h4>
      <div className="c">{cfg.razon_social}</div>
      {cfg.ruc && <div className="c">RUC: {cfg.ruc}</div>}
      {cfg.dir_matriz && <div className="c">{cfg.dir_matriz}</div>}
      {cfg.telefono && <div className="c">Tel: {cfg.telefono}</div>}
      <div className="line" />
      <div className="c big">{tipo}</div>
      <div className="c">N° {v.numero}</div>
      <div>Fecha: {fechaHora(v.fecha)}</div>
      <div>Cliente: {v.cliente.nombre}</div>
      <div>CI/RUC: {v.cliente.identificacion}</div>
      <div className="line" />
      <table>
        <tbody>
          {v.items.map((i) => (
            <tr key={i.id}><td>{i.cantidad} x {i.descripcion}{i.imei ? ` IMEI:${i.imei}` : ''}</td><td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{money(i.total)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="line" />
      <table>
        <tbody>
          <tr><td>Subtotal</td><td style={{ textAlign: 'right' }}>{money(v.subtotal_iva + v.subtotal_0)}</td></tr>
          {v.descuento > 0 && <tr><td>Descuento</td><td style={{ textAlign: 'right' }}>{money(v.descuento)}</td></tr>}
          <tr><td>IVA {ivaPct}%</td><td style={{ textAlign: 'right' }}>{money(v.iva)}</td></tr>
          <tr className="big"><td>TOTAL</td><td style={{ textAlign: 'right' }}>{money(v.total)}</td></tr>
          <tr><td>Pago</td><td style={{ textAlign: 'right' }}>{FORMAS_PAGO[v.forma_pago]}</td></tr>
        </tbody>
      </table>
      {v.clave_acceso && (<><div className="line" /><div className="small">Clave de acceso:</div><div style={{ wordBreak: 'break-all', fontSize: 10 }}>{v.clave_acceso}</div></>)}
      {v.estado === 'ANULADA' && <div className="c big">*** ANULADO ***</div>}
      <div className="line" />
      <div className="c">{cfg.mensaje_ticket}</div>
      <div className="c">Atendido por: {v.vendedor}</div>
    </div>
  );
}

/** Modal con el documento: imprimir, enviar por correo, descargar XML, anular. */
export default function DocumentoView({ venta, onClose, onChange }) {
  const cfg = useConfig();
  const { can } = useAuth();
  const toast = useToast();
  const [formato, setFormato] = useState('ticket');
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (!venta) return null;

  const imprimir = () => setTimeout(() => window.print(), 50);
  const enviar = async () => {
    setEnviando(true);
    try {
      const r = await api.post(`/ventas/${venta.id}/email`, { email: email || undefined });
      toast.success(`Comprobante enviado a ${r.to}`);
      onChange?.();
    } catch (e) {
      toast.error(e);
    } finally {
      setEnviando(false);
    }
  };
  const anular = async () => {
    const motivo = prompt('Motivo de la anulación:');
    if (motivo === null) return;
    try {
      const v = await api.post(`/ventas/${venta.id}/anular`, { motivo });
      toast.success('Documento anulado. El stock fue devuelto.');
      onChange?.(v);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" icon={venta.tipo_documento === 'FACTURA' ? Receipt : FileText}
      title={`${TIPO_DOC[venta.tipo_documento].label} ${venta.numero}`}
      footer={
        <>
          {can('ADMIN') && venta.estado === 'EMITIDA' && <button className="btn btn-outline" onClick={anular}><Ban size={16} color="var(--danger)" /> Anular</button>}
          {venta.xml && <button className="btn btn-outline" onClick={() => api.download(`/ventas/${venta.id}/xml`, `${venta.clave_acceso}.xml`).catch(toast.error)}><FileCode2 size={16} /> XML</button>}
          <button className="btn btn-primary" onClick={imprimir}><Printer size={16} /> Imprimir</button>
        </>
      }>
      <div className="row between mb">
        <div className="row">
          <Badge tone={venta.estado === 'ANULADA' ? 'tone-red' : 'tone-green'} dot>{venta.estado}</Badge>
          {venta.tipo_documento === 'FACTURA' && <Badge tone={venta.estado_sri === 'AUTORIZADO' ? 'tone-green' : 'tone-orange'}>SRI: {venta.estado_sri.replace('_', ' ')}</Badge>}
        </div>
        <div className="seg">
          <button className={formato === 'ticket' ? 'active' : ''} onClick={() => setFormato('ticket')}>Ticket 80mm</button>
          <button className={formato === 'a4' ? 'active' : ''} onClick={() => setFormato('a4')}>Hoja A4</button>
        </div>
      </div>
      {venta.tipo_documento === 'FACTURA' && venta.estado_sri === 'PENDIENTE_FIRMA' && (
        <div className="alert warn small mb">El XML y la clave de acceso ya están generados. Falta conectar su firma electrónica (.p12) para enviarla al SRI. Ver docs/FACTURACION_ELECTRONICA.md</div>
      )}
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff', maxHeight: 460, overflowY: 'auto' }}>
        <DocumentoImpreso venta={venta} cfg={cfg} formato={formato} />
      </div>
      <div className="row mt" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field label="Enviar por correo" className="grow">
          <input className="input" placeholder={venta.cliente.email || 'correo@cliente.com'} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button className="btn-soft" icon={Mail} loading={enviando} onClick={enviar}>{venta.email_enviado ? 'Reenviar' : 'Enviar'}</Button>
      </div>
      <PrintArea><DocumentoImpreso venta={venta} cfg={cfg} formato={formato} /></PrintArea>
    </Modal>
  );
}
