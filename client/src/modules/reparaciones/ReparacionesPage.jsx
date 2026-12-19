import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wrench, Plus, Smartphone } from 'lucide-react';
import { api } from '../../api/http';
import { PageHeader, Card, SearchInput, Loader, Empty, Badge, useFetch, useDebounce } from '../../components/ui';
import { money, fechaHora, ESTADOS_REPARACION } from '../../utils/format';
import ReparacionForm from './ReparacionForm';
import ReparacionDetalle from './ReparacionDetalle';

export default function ReparacionesPage() {
  const [params, setParams] = useSearchParams();
  const [estado, setEstado] = useState('ACTIVAS');
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const { data, loading, reload } = useFetch(() => api.get(`/reparaciones?estado=${estado}&q=${encodeURIComponent(dq)}`), [estado, dq]);
  const resumen = useFetch(() => api.get('/reparaciones/resumen'), []);
  const [form, setForm] = useState({ open: false, rep: null });
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    if (params.get('nueva')) {
      setForm({ open: true, rep: null });
      setParams({}, { replace: true });
    }
    // Abierto desde una notificación: muestra directamente la orden
    const ver = params.get('ver');
    if (ver) {
      api.get(`/reparaciones/${ver}`).then(setDetalle).catch(() => {});
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const conteo = (e) => resumen.data?.find((x) => x.estado === e)?.total || 0;
  const refrescar = (rep) => {
    reload();
    resumen.reload();
    if (rep) setDetalle(rep);
  };
  const abrir = async (id) => setDetalle(await api.get(`/reparaciones/${id}`));

  return (
    <>
      <PageHeader icon={Wrench} title="Servicio Técnico" subtitle="Recepción, seguimiento y entrega de equipos">
        <button className="btn btn-primary" onClick={() => setForm({ open: true, rep: null })}><Plus size={16} /> Recibir equipo</button>
      </PageHeader>

      <div className="chip-list mb">
        <button className={`chip ${estado === 'ACTIVAS' ? 'active' : ''}`} onClick={() => setEstado('ACTIVAS')}>En taller</button>
        {Object.entries(ESTADOS_REPARACION).map(([k, v]) => (
          <button key={k} className={`chip ${estado === k ? 'active' : ''}`} onClick={() => setEstado(k)}>{v.label} ({conteo(k)})</button>
        ))}
        <button className={`chip ${estado === '' ? 'active' : ''}`} onClick={() => setEstado('')}>Todas</button>
      </div>

      <Card bodyClass="">
        <div className="card-header"><SearchInput value={q} onChange={setQ} placeholder="Buscar por orden, cliente, cédula, teléfono, IMEI o modelo..." /></div>
        <div className="table-wrap">
          {loading ? <Loader /> : !data?.length ? <Empty icon={Smartphone} text="No hay órdenes en este estado" /> : (
            <table className="table">
              <thead><tr><th>Orden</th><th>Cliente</th><th>Equipo</th><th>Falla</th><th>Estado</th><th className="right">Saldo</th></tr></thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => abrir(r.id)}>
                    <td><b className="mono">{r.codigo}</b><div className="small muted">{fechaHora(r.fecha_ingreso)}</div></td>
                    <td><b className="small">{r.cliente}</b><div className="small muted">{r.cliente_telefono}</div></td>
                    <td className="small">{r.marca} {r.modelo}<div className="muted mono">{r.imei}</div></td>
                    <td className="small" style={{ maxWidth: 260 }}>{r.falla}</td>
                    <td><Badge tone={ESTADOS_REPARACION[r.estado].tone} dot>{ESTADOS_REPARACION[r.estado].label}</Badge>{r.tecnico && <div className="small muted" style={{ marginTop: 4 }}>{r.tecnico}</div>}</td>
                    <td className="right bold">{money(r.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <ReparacionForm open={form.open} reparacion={form.rep} onClose={() => setForm({ open: false, rep: null })} onSaved={(rep) => refrescar(rep)} />
      {detalle && (
        <ReparacionDetalle
          rep={detalle}
          onClose={() => setDetalle(null)}
          onChange={refrescar}
          onEdit={(rep) => { setDetalle(null); setForm({ open: true, rep }); }}
        />
      )}
    </>
  );
}
