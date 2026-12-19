import { useState } from 'react';
import { Users, UserPlus, Mail, Pencil, Eye, Phone, MessageCircle, Send } from 'lucide-react';
import { api } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, SearchInput, Loader, Empty, Modal, Badge, Field, Button, useFetch, useDebounce } from '../../components/ui';
import { money, fecha, TIPOS_ID, TIPO_DOC, ESTADOS_REPARACION } from '../../utils/format';
import ClienteForm from './ClienteForm';

export default function ClientesPage() {
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const { data, loading, reload } = useFetch(() => api.get(`/clientes?q=${encodeURIComponent(dq)}`), [dq]);
  const [form, setForm] = useState({ open: false, cliente: null });
  const [detalle, setDetalle] = useState(null);
  const [masivo, setMasivo] = useState(false);

  const verDetalle = async (id) => setDetalle(await api.get(`/clientes/${id}`));
  const whatsapp = (tel) => `https://wa.me/593${String(tel).replace(/\D/g, '').replace(/^0/, '')}`;

  return (
    <>
      <PageHeader icon={Users} title="Clientes" subtitle="Datos de contacto, historial de compras y reparaciones">
        {can('ADMIN') && <button className="btn btn-outline" onClick={() => setMasivo(true)}><Mail size={16} /> Enviar correo a clientes</button>}
        <button className="btn btn-primary" onClick={() => setForm({ open: true, cliente: null })}><UserPlus size={16} /> Nuevo cliente</button>
      </PageHeader>

      <Card bodyClass="" right={null}>
        <div className="card-header"><SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, cédula, RUC, teléfono o correo..." /></div>
        <div className="table-wrap">
          {loading ? <Loader /> : !data?.length ? <Empty text="No se encontraron clientes" /> : (
            <table className="table">
              <thead><tr><th>Cliente</th><th>Identificación</th><th>Contacto</th><th className="right">Compras</th><th className="right">Reparaciones</th><th /></tr></thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.nombre}</b>{c.tipo_identificacion === '07' && <> <Badge>General</Badge></>}</td>
                    <td><span className="small muted">{TIPOS_ID[c.tipo_identificacion]}</span><br /><span className="mono">{c.identificacion}</span></td>
                    <td className="small">
                      {c.telefono && <div><Phone size={12} /> {c.telefono}</div>}
                      {c.email && <div className="muted"><Mail size={12} /> {c.email}</div>}
                    </td>
                    <td className="right">{c.compras}<div className="small muted">{money(c.total_compras)}</div></td>
                    <td className="right">{c.reparaciones}</td>
                    <td className="actions-cell">
                      {c.telefono && <a className="btn btn-ghost btn-icon" href={whatsapp(c.telefono)} target="_blank" rel="noreferrer" title="WhatsApp"><MessageCircle size={16} color="#16a34a" /></a>}
                      <button className="btn btn-ghost btn-icon" title="Ver historial" onClick={() => verDetalle(c.id)}><Eye size={16} /></button>
                      {c.tipo_identificacion !== '07' && <button className="btn btn-ghost btn-icon" title="Editar" onClick={() => setForm({ open: true, cliente: c })}><Pencil size={16} /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <ClienteForm open={form.open} cliente={form.cliente} onClose={() => setForm({ open: false, cliente: null })} onSaved={reload} />

      <Modal open={!!detalle} onClose={() => setDetalle(null)} title={detalle?.nombre} icon={Users} size="lg">
        {detalle && (
          <div className="grid grid-2">
            <dl className="kv span-all">
              <dt>{TIPOS_ID[detalle.tipo_identificacion]}</dt><dd className="mono">{detalle.identificacion}</dd>
              <dt>Teléfono</dt><dd>{detalle.telefono || '—'}</dd>
              <dt>Correo</dt><dd>{detalle.email || '—'}</dd>
              <dt>Dirección</dt><dd>{detalle.direccion || '—'}</dd>
              <dt>Cliente desde</dt><dd>{fecha(detalle.creado)}</dd>
            </dl>
            <div>
              <h4 className="mb">Compras</h4>
              {detalle.ventas.length === 0 ? <p className="muted small">Sin compras</p> : detalle.ventas.map((v) => (
                <div key={v.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span><Badge tone={TIPO_DOC[v.tipo_documento].tone}>{TIPO_DOC[v.tipo_documento].label}</Badge> {v.numero}</span>
                  <b>{money(v.total)}</b>
                </div>
              ))}
            </div>
            <div>
              <h4 className="mb">Reparaciones</h4>
              {detalle.reparaciones.length === 0 ? <p className="muted small">Sin reparaciones</p> : detalle.reparaciones.map((r) => (
                <div key={r.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span><b>{r.codigo}</b> {r.marca} {r.modelo}</span>
                  <Badge tone={ESTADOS_REPARACION[r.estado].tone}>{ESTADOS_REPARACION[r.estado].label}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <CorreoMasivo open={masivo} onClose={() => setMasivo(false)} />
    </>
  );
}

function CorreoMasivo({ open, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ asunto: '', mensaje: '' });
  const [loading, setLoading] = useState(false);
  const enviar = async () => {
    setLoading(true);
    try {
      const r = await api.post('/clientes/correo-masivo', f);
      toast.success(`Correo enviado a ${r.enviados} de ${r.total} clientes`);
      if (r.errores.length) toast.error(`${r.errores.length} correos fallaron`);
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Enviar correo a clientes" icon={Mail} size="lg"
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={loading} icon={Send} onClick={enviar}>Enviar</Button></>}>
      <div className="stack">
        <div className="alert info small">Se enviará a todos los clientes con correo registrado que aceptan recibir promociones.</div>
        <Field label="Asunto"><input className="input" value={f.asunto} onChange={(e) => setF({ ...f, asunto: e.target.value })} placeholder="Ej. ¡Promoción en forros y micas!" /></Field>
        <Field label="Mensaje"><textarea className="textarea" rows={7} value={f.mensaje} onChange={(e) => setF({ ...f, mensaje: e.target.value })} placeholder="Escribe aquí tu mensaje..." /></Field>
      </div>
    </Modal>
  );
}
