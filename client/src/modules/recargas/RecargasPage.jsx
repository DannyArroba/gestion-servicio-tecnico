import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, Send, Ban, Wallet } from 'lucide-react';
import { api, qs } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, Field, Button, Loader, Empty, Badge, StatCard, useFetch } from '../../components/ui';
import { money, fechaHora, hoyISO, OPERADORAS, FORMAS_PAGO } from '../../utils/format';

const MONTOS = [1, 2, 3, 5, 10, 15, 20, 30];

export default function RecargasPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ operadora: 'CLARO', numero: '', monto: '', comision: '', forma_pago: 'EFECTIVO' });
  const [desde, setDesde] = useState(hoyISO());
  const [hasta, setHasta] = useState(hoyISO());
  const [loading, setLoading] = useState(false);
  const { data, loading: cargando, reload } = useFetch(() => api.get(`/recargas${qs({ desde, hasta })}`), [desde, hasta]);
  const caja = useFetch(() => api.get('/caja/actual'), []);

  const registrar = async () => {
    setLoading(true);
    try {
      await api.post('/recargas', f);
      toast.success(`Recarga ${OPERADORAS[f.operadora].label} de ${money(f.monto)} registrada`);
      setF({ ...f, numero: '', monto: '', comision: '' });
      reload();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };
  const anular = async (r) => {
    if (!confirm(`¿Anular la recarga de ${money(r.monto)} al ${r.numero}?`)) return;
    try {
      await api.post(`/recargas/${r.id}/anular`);
      toast.success('Recarga anulada');
      reload();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <PageHeader icon={Smartphone} title="Recargas" subtitle="Registro de recargas de saldo celular" />
      {caja.data === null && <div className="alert warn mb"><Wallet size={18} /> <span>La caja está cerrada. <Link to="/caja"><b>Abra la caja</b></Link> para registrar recargas.</span></div>}

      <div className="grid grid-3">
        <Card title="Nueva recarga" icon={Send}>
          <div className="stack" style={{ gap: 14 }}>
            <Field label="Operadora">
              <div className="chip-list">
                {Object.entries(OPERADORAS).map(([k, v]) => (
                  <button key={k} className={`chip ${f.operadora === k ? 'active' : ''}`} style={f.operadora === k ? { background: v.color, borderColor: v.color } : null} onClick={() => setF({ ...f, operadora: k })}>{v.label}</button>
                ))}
              </div>
            </Field>
            <Field label="Número celular"><input className="input mono" inputMode="numeric" maxLength={10} value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value.replace(/\D/g, '') })} placeholder="09XXXXXXXX" /></Field>
            <Field label="Monto ($)">
              <div className="chip-list mb">
                {MONTOS.map((m) => <button key={m} className={`chip ${Number(f.monto) === m ? 'active' : ''}`} onClick={() => setF({ ...f, monto: m })}>${m}</button>)}
              </div>
              <input className="input" type="number" step="0.01" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} placeholder="Otro monto" />
            </Field>
            <div className="grid grid-2">
              <Field label="Comisión ganada ($)" hint="Opcional"><input className="input" type="number" step="0.01" value={f.comision} onChange={(e) => setF({ ...f, comision: e.target.value })} /></Field>
              <Field label="Pago">
                <select className="select" value={f.forma_pago} onChange={(e) => setF({ ...f, forma_pago: e.target.value })}>
                  {Object.entries(FORMAS_PAGO).filter(([k]) => k !== 'CREDITO').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
            </div>
            <Button className="btn-success btn-lg btn-block" icon={Send} loading={loading} onClick={registrar}>Registrar recarga</Button>
          </div>
        </Card>

        <div className="span-2 stack" style={{ gap: 16 }}>
          <div className="stats" style={{ marginBottom: 0 }}>
            <StatCard icon={Smartphone} label="Total recargado" value={money(data?.total)} sub={`${data?.recargas.filter((r) => r.estado === 'REALIZADA').length || 0} recargas`} tone="tone-green" />
            <StatCard icon={Wallet} label="Comisiones" value={money(data?.comision)} tone="tone-purple" />
          </div>
          {data?.por_operadora?.length > 0 && (
            <div className="row">{data.por_operadora.map((o) => <Badge key={o.operadora} tone="tone-gray"><span className="dot" style={{ color: OPERADORAS[o.operadora].color }} /> {OPERADORAS[o.operadora].label}: {money(o.total)}</Badge>)}</div>
          )}
          <Card bodyClass="table-wrap" title="Historial" right={<><input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /><input type="date" className="input" value={hasta} onChange={(e) => setHasta(e.target.value)} /></>}>
            {cargando ? <Loader /> : !data?.recargas.length ? <Empty icon={Smartphone} text="Sin recargas en este rango" /> : (
              <table className="table">
                <thead><tr><th>Fecha</th><th>Operadora</th><th>Número</th><th className="right">Monto</th><th>Estado</th><th /></tr></thead>
                <tbody>
                  {data.recargas.map((r) => (
                    <tr key={r.id}>
                      <td className="small">{fechaHora(r.fecha)}<div className="muted">{r.usuario}</div></td>
                      <td><Badge tone="tone-gray"><span className="dot" style={{ color: OPERADORAS[r.operadora]?.color }} /> {OPERADORAS[r.operadora]?.label}</Badge></td>
                      <td className="mono">{r.numero}</td>
                      <td className="right bold">{money(r.monto)}</td>
                      <td><Badge tone={r.estado === 'ANULADA' ? 'tone-red' : 'tone-green'}>{r.estado}</Badge></td>
                      <td className="actions-cell">{can('ADMIN') && r.estado === 'REALIZADA' && <button className="btn btn-ghost btn-icon" title="Anular" onClick={() => anular(r)}><Ban size={16} color="var(--danger)" /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
