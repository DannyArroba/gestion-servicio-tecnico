import { useState } from 'react';
import { Wrench, Printer, Pencil, DollarSign, PackageCheck, Mail, MessageCircle, RefreshCw } from 'lucide-react';
import { api } from '../../api/http';
import { useConfig } from '../../api/config';
import { useToast } from '../../context/ToastContext';
import { Modal, Badge, Field, Button, PrintArea } from '../../components/ui';
import { money, fechaHora, fecha, ESTADOS_REPARACION, FORMAS_PAGO } from '../../utils/format';
import DocumentoView from '../documentos/DocumentoView';

/** Comprobante de recepción que se entrega al cliente. */
function OrdenImpresa({ rep, cfg }) {
  return (
    <div className="ticket">
      <h4>{cfg.nombre_comercial}</h4>
      <div className="c">Servicio técnico de celulares</div>
      {cfg.telefono && <div className="c">Tel: {cfg.telefono}</div>}
      {cfg.dir_matriz && <div className="c">{cfg.dir_matriz}</div>}
      <div className="line" />
      <div className="c big">ORDEN DE SERVICIO {rep.codigo}</div>
      <div>Ingreso: {fechaHora(rep.fecha_ingreso)}</div>
      {rep.fecha_estimada && <div>Entrega estimada: {fecha(rep.fecha_estimada)}</div>}
      <div className="line" />
      <div>Cliente: {rep.cliente}</div>
      <div>CI: {rep.identificacion}</div>
      {rep.cliente_telefono && <div>Tel: {rep.cliente_telefono}</div>}
      <div className="line" />
      <div>Equipo: {rep.tipo_equipo} {rep.marca} {rep.modelo}</div>
      {rep.imei && <div>IMEI/Serie: {rep.imei}</div>}
      {rep.color && <div>Color: {rep.color}</div>}
      {rep.estado_fisico && <div>Estado: {rep.estado_fisico}</div>}
      {rep.accesorios && <div>Accesorios: {rep.accesorios}</div>}
      {rep.sim_memoria && <div>SIM/Memoria: {rep.sim_memoria}</div>}
      <div>Falla: {rep.falla}</div>
      <div className="line" />
      <table><tbody>
        <tr><td>Valor</td><td style={{ textAlign: 'right' }}>{money(rep.costo_final ?? rep.costo_estimado)}</td></tr>
        <tr><td>Abonado</td><td style={{ textAlign: 'right' }}>{money(rep.abonado)}</td></tr>
        <tr className="big"><td>SALDO</td><td style={{ textAlign: 'right' }}>{money(rep.saldo)}</td></tr>
      </tbody></table>
      <div className="line" />
      <div style={{ fontSize: 10 }}>Garantía: {rep.garantia_dias} días sobre la reparación realizada. {cfg.condiciones_reparacion}</div>
      <br /><br />
      <div className="c">_________________________</div>
      <div className="c">Firma del cliente</div>
    </div>
  );
}

export default function ReparacionDetalle({ rep, onClose, onChange, onEdit }) {
  const cfg = useConfig();
  const toast = useToast();
  const [accion, setAccion] = useState(null); // 'estado' | 'abono' | 'entregar'
  const [f, setF] = useState({});
  const [loading, setLoading] = useState(false);
  const [venta, setVenta] = useState(null);
  if (!rep) return null;
  const cerrada = ['ENTREGADO', 'CANCELADO'].includes(rep.estado);

  const ejecutar = async () => {
    setLoading(true);
    try {
      const url = { estado: 'estado', abono: 'abono', entregar: 'entregar' }[accion];
      const r = await api.post(`/reparaciones/${rep.id}/${url}`, f);
      toast.success(accion === 'entregar' ? 'Equipo entregado' : 'Orden actualizada');
      setAccion(null);
      onChange(r);
      if (r.venta_id) setVenta(await api.get(`/ventas/${r.venta_id}`));
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };

  const notificar = async () => {
    try {
      await api.post(`/reparaciones/${rep.id}/notificar`);
      toast.success('Cliente notificado por correo');
    } catch (e) {
      toast.error(e);
    }
  };

  const wa = rep.cliente_telefono
    ? `https://wa.me/593${rep.cliente_telefono.replace(/\D/g, '').replace(/^0/, '')}?text=${encodeURIComponent(
        `Hola ${rep.cliente}, le saluda ${cfg.nombre_comercial || 'Galaxias T.J.I'}. Su equipo ${rep.marca} ${rep.modelo} (orden ${rep.codigo}) está: ${ESTADOS_REPARACION[rep.estado].label}. Saldo pendiente: ${money(rep.saldo)}.`
      )}`
    : null;

  return (
    <>
      <Modal open onClose={onClose} size="lg" icon={Wrench} title={`Orden ${rep.codigo} · ${rep.marca} ${rep.modelo}`}
        footer={
          <>
            {wa && <a className="btn btn-outline" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={16} color="#16a34a" /> WhatsApp</a>}
            {rep.cliente_email && <button className="btn btn-outline" onClick={notificar}><Mail size={16} /> Notificar</button>}
            <button className="btn btn-outline" onClick={() => setTimeout(() => window.print(), 50)}><Printer size={16} /> Imprimir orden</button>
            {!cerrada && <button className="btn btn-outline" onClick={() => onEdit(rep)}><Pencil size={16} /> Editar</button>}
          </>
        }>
        <div className="row between mb">
          <Badge tone={ESTADOS_REPARACION[rep.estado].tone} dot>{ESTADOS_REPARACION[rep.estado].label}</Badge>
          {!cerrada && (
            <div className="row">
              <button className="btn btn-soft btn-sm" onClick={() => { setAccion('estado'); setF({ estado: rep.estado, nota: '' }); }}><RefreshCw size={14} /> Cambiar estado</button>
              <button className="btn btn-soft btn-sm" onClick={() => { setAccion('abono'); setF({ monto: '', forma_pago: 'EFECTIVO' }); }}><DollarSign size={14} /> Registrar abono</button>
              <button className="btn btn-success btn-sm" onClick={() => { setAccion('entregar'); setF({ costo_final: rep.costo_final ?? rep.costo_estimado, forma_pago: 'EFECTIVO', documento: '' }); }}><PackageCheck size={14} /> Entregar</button>
            </div>
          )}
        </div>

        {accion && (
          <div className="card mb" style={{ background: 'var(--surface-2)' }}>
            <div className="card-body grid grid-3">
              {accion === 'estado' && (
                <>
                  <Field label="Nuevo estado">
                    <select className="select" value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}>
                      {Object.entries(ESTADOS_REPARACION).filter(([k]) => k !== 'ENTREGADO').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Nota" className="span-2"><input className="input" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. Se cambió el pin de carga" /></Field>
                </>
              )}
              {accion === 'abono' && (
                <>
                  <Field label="Monto ($)"><input className="input" type="number" step="0.01" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} autoFocus /></Field>
                  <Field label="Forma de pago">
                    <select className="select" value={f.forma_pago} onChange={(e) => setF({ ...f, forma_pago: e.target.value })}>
                      {Object.entries(FORMAS_PAGO).filter(([k]) => k !== 'CREDITO').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                </>
              )}
              {accion === 'entregar' && (
                <>
                  <Field label="Costo final ($)" hint={`Abonado: ${money(rep.abonado)} · Cobrar: ${money(Math.max(0, Number(f.costo_final || 0) - rep.abonado))}`}>
                    <input className="input" type="number" step="0.01" value={f.costo_final} onChange={(e) => setF({ ...f, costo_final: e.target.value })} />
                  </Field>
                  <Field label="Forma de pago">
                    <select className="select" value={f.forma_pago} onChange={(e) => setF({ ...f, forma_pago: e.target.value })}>
                      {Object.entries(FORMAS_PAGO).filter(([k]) => k !== 'CREDITO').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Emitir comprobante">
                    <select className="select" value={f.documento} onChange={(e) => setF({ ...f, documento: e.target.value })}>
                      <option value="">No emitir</option>
                      <option value="NOTA_VENTA">Nota de venta</option>
                      <option value="FACTURA">Factura</option>
                    </select>
                  </Field>
                </>
              )}
              <div className="span-all row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" onClick={() => setAccion(null)}>Cancelar</button>
                <Button loading={loading} onClick={ejecutar}>Confirmar</Button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-2">
          <dl className="kv">
            <dt>Cliente</dt><dd>{rep.cliente}<div className="small muted">{rep.identificacion} · {rep.cliente_telefono || 'sin teléfono'}</div></dd>
            <dt>Equipo</dt><dd>{rep.tipo_equipo} {rep.marca} {rep.modelo}</dd>
            <dt>IMEI / Serie</dt><dd className="mono">{rep.imei || '—'}</dd>
            <dt>Color</dt><dd>{rep.color || '—'}</dd>
            <dt>Clave / patrón</dt><dd>{rep.clave_patron || '—'}</dd>
            <dt>Estado físico</dt><dd>{rep.estado_fisico || '—'}</dd>
            <dt>Batería</dt><dd>{rep.bateria || '—'}</dd>
            <dt>Accesorios</dt><dd>{rep.accesorios || '—'}</dd>
            <dt>SIM / memoria</dt><dd>{rep.sim_memoria || '—'}</dd>
            <dt>Técnico</dt><dd>{rep.tecnico || 'Sin asignar'}</dd>
          </dl>
          <div className="stack">
            {rep.foto && <img src={rep.foto} alt="Equipo" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10 }} />}
            <div><div className="small muted">Falla reportada</div><div>{rep.falla}</div></div>
            {rep.diagnostico && <div><div className="small muted">Diagnóstico</div><div>{rep.diagnostico}</div></div>}
            <div className="totals card" style={{ padding: 12 }}>
              <span className="muted">Valor</span><b>{money(rep.costo_final ?? rep.costo_estimado)}</b>
              <span className="muted">Abonado</span><span>{money(rep.abonado)}</span>
              <span className="bold">Saldo</span><span className="grand" style={{ fontSize: 18 }}>{money(rep.saldo)}</span>
            </div>
          </div>
          <div className="span-all">
            <h4 className="mb">Historial</h4>
            <ul className="timeline">
              {rep.historial.map((h) => (
                <li key={h.id}>
                  <b className="small">{ESTADOS_REPARACION[h.estado]?.label || h.estado}</b> <span className="small muted">· {fechaHora(h.fecha)} · {h.usuario}</span>
                  {h.nota && <div className="small">{h.nota}</div>}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {!venta && <PrintArea><OrdenImpresa rep={rep} cfg={cfg} /></PrintArea>}
      </Modal>
      {venta && <DocumentoView venta={venta} onClose={() => setVenta(null)} />}
    </>
  );
}
