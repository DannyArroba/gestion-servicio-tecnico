import { useState } from 'react';
import { Wallet, LockOpen, Lock, ArrowDownCircle, ArrowUpCircle, History, Printer, DollarSign, Banknote } from 'lucide-react';
import { api } from '../../api/http';
import { useConfig } from '../../api/config';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, Field, Button, Loader, Empty, Badge, StatCard, Modal, PrintArea, useFetch } from '../../components/ui';
import { money, fechaHora, FORMAS_PAGO } from '../../utils/format';

const ORIGEN = { VENTA: 'Venta', RECARGA: 'Recarga', REPARACION: 'Reparación', MANUAL: 'Manual', ANULACION: 'Anulación' };

function CierreImpreso({ c, cfg }) {
  return (
    <div className="ticket">
      <h4>{cfg.nombre_comercial}</h4>
      <div className="c big">CIERRE DE CAJA #{c.id}</div>
      <div>Apertura: {fechaHora(c.fecha_apertura)}</div>
      <div>Cierre: {fechaHora(c.fecha_cierre)}</div>
      <div className="line" />
      <table><tbody>
        <tr><td>Monto apertura</td><td style={{ textAlign: 'right' }}>{money(c.monto_apertura)}</td></tr>
        {Object.entries(c.por_origen).map(([k, v]) => <tr key={k}><td>{k.replace('_', ' ')}</td><td style={{ textAlign: 'right' }}>{money(v)}</td></tr>)}
        <tr><td>Total ingresos</td><td style={{ textAlign: 'right' }}>{money(c.ingresos)}</td></tr>
        <tr><td>Total egresos</td><td style={{ textAlign: 'right' }}>{money(c.egresos)}</td></tr>
      </tbody></table>
      <div className="line" />
      <table><tbody>
        {Object.entries(c.por_forma_pago).map(([k, v]) => <tr key={k}><td>{FORMAS_PAGO[k]}</td><td style={{ textAlign: 'right' }}>{money(v)}</td></tr>)}
      </tbody></table>
      <div className="line" />
      <table><tbody>
        <tr><td>Efectivo esperado</td><td style={{ textAlign: 'right' }}>{money(c.efectivo_esperado)}</td></tr>
        <tr><td>Efectivo contado</td><td style={{ textAlign: 'right' }}>{money(c.monto_fisico)}</td></tr>
        <tr className="big"><td>DIFERENCIA</td><td style={{ textAlign: 'right' }}>{money(c.diferencia)}</td></tr>
      </tbody></table>
      {c.observacion && <div>Obs: {c.observacion}</div>}
      <br /><div className="c">_________________</div><div className="c">Firma responsable</div>
    </div>
  );
}

export default function CajaPage() {
  const toast = useToast();
  const cfg = useConfig();
  const { data: caja, loading, reload } = useFetch(() => api.get('/caja/actual'), []);
  const historial = useFetch(() => api.get('/caja/historial'), []);
  const [apertura, setApertura] = useState('');
  const [mov, setMov] = useState(null);
  const [cierre, setCierre] = useState(false);
  const [verCaja, setVerCaja] = useState(null);
  const [busy, setBusy] = useState(false);

  const abrir = async () => {
    setBusy(true);
    try {
      await api.post('/caja/abrir', { monto_apertura: apertura || 0 });
      toast.success('Caja abierta');
      reload();
      historial.reload();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loader />;

  return (
    <>
      <PageHeader icon={Wallet} title="Caja" subtitle="Apertura, ingresos, egresos y cierre de caja diario">
        {caja && (
          <>
            <button className="btn btn-outline" onClick={() => setMov('INGRESO')}><ArrowDownCircle size={16} color="var(--success)" /> Ingreso</button>
            <button className="btn btn-outline" onClick={() => setMov('EGRESO')}><ArrowUpCircle size={16} color="var(--danger)" /> Egreso / gasto</button>
            <button className="btn btn-primary" onClick={() => setCierre(true)}><Lock size={16} /> Cerrar caja</button>
          </>
        )}
      </PageHeader>

      {!caja ? (
        <Card title="La caja está cerrada" icon={Lock} className="mb">
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Field label="Monto de apertura (efectivo inicial)" hint="Dinero con el que empieza el día">
              <input className="input" type="number" step="0.01" value={apertura} onChange={(e) => setApertura(e.target.value)} placeholder="0.00" style={{ width: 220 }} />
            </Field>
            <Button icon={LockOpen} loading={busy} onClick={abrir}>Abrir caja</Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="stats">
            <StatCard icon={LockOpen} label="Apertura" value={money(caja.monto_apertura)} sub={fechaHora(caja.fecha_apertura)} tone="tone-gray" />
            <StatCard icon={ArrowDownCircle} label="Ingresos" value={money(caja.ingresos)} tone="tone-green" />
            <StatCard icon={ArrowUpCircle} label="Egresos" value={money(caja.egresos)} tone="tone-red" />
            <StatCard icon={Banknote} label="Efectivo esperado en caja" value={money(caja.efectivo_esperado)} tone="tone-blue" />
          </div>
          <div className="grid grid-3 mb">
            <Card title="Por forma de pago" icon={DollarSign}>
              {Object.keys(caja.por_forma_pago).length === 0 ? <p className="muted small">Sin movimientos</p> : (
                <div className="totals">{Object.entries(caja.por_forma_pago).flatMap(([k, v]) => [<span key={k} className="muted">{FORMAS_PAGO[k]}</span>, <b key={k + 'v'}>{money(v)}</b>])}</div>
              )}
              <div className="divider" />
              <div className="totals">{Object.entries(caja.por_origen).flatMap(([k, v]) => [<span key={k} className="muted small">{k.replace('_', ' ').toLowerCase()}</span>, <span key={k + 'v'} className="small">{money(v)}</span>])}</div>
            </Card>
            <Card title="Movimientos de la caja actual" icon={History} className="span-2" bodyClass="table-wrap">
              {caja.movimientos.length === 0 ? <Empty text="Aún no hay movimientos" /> : (
                <table className="table">
                  <thead><tr><th>Hora</th><th>Concepto</th><th>Origen</th><th>Pago</th><th className="right">Monto</th></tr></thead>
                  <tbody>
                    {caja.movimientos.map((m) => (
                      <tr key={m.id}>
                        <td className="small nowrap">{fechaHora(m.fecha)}</td>
                        <td className="small">{m.concepto}<div className="muted">{m.usuario}</div></td>
                        <td><Badge tone="tone-gray">{ORIGEN[m.origen]}</Badge></td>
                        <td className="small">{FORMAS_PAGO[m.forma_pago]}</td>
                        <td className={`right bold ${m.tipo === 'INGRESO' ? 'success-text' : 'danger-text'}`}>{m.tipo === 'INGRESO' ? '+' : '-'}{money(m.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}

      <Card title="Historial de cajas" icon={History} bodyClass="table-wrap">
        {!historial.data?.length ? <Empty text="Sin historial" /> : (
          <table className="table">
            <thead><tr><th>#</th><th>Apertura</th><th>Cierre</th><th className="right">Ingresos</th><th className="right">Egresos</th><th className="right">Esperado</th><th className="right">Contado</th><th className="right">Diferencia</th></tr></thead>
            <tbody>
              {historial.data.map((c) => (
                <tr key={c.id} className="clickable" onClick={async () => setVerCaja(await api.get(`/caja/${c.id}`))}>
                  <td>{c.id}</td>
                  <td className="small">{fechaHora(c.fecha_apertura)}<div className="muted">{c.usuario}</div></td>
                  <td className="small">{c.estado === 'ABIERTA' ? <Badge tone="tone-green">Abierta</Badge> : <>{fechaHora(c.fecha_cierre)}<div className="muted">{c.usuario_cierre}</div></>}</td>
                  <td className="right">{c.total_ingresos != null ? money(c.total_ingresos) : '—'}</td>
                  <td className="right">{c.total_egresos != null ? money(c.total_egresos) : '—'}</td>
                  <td className="right">{c.efectivo_esperado != null ? money(c.efectivo_esperado) : '—'}</td>
                  <td className="right">{c.monto_fisico != null ? money(c.monto_fisico) : '—'}</td>
                  <td className={`right bold ${c.diferencia < 0 ? 'danger-text' : c.diferencia > 0 ? 'success-text' : ''}`}>{c.diferencia != null ? money(c.diferencia) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <MovimientoModal tipo={mov} onClose={() => setMov(null)} onSaved={reload} />
      {cierre && caja && <CierreModal caja={caja} onClose={() => setCierre(false)} onClosed={async (c) => { setCierre(false); reload(); historial.reload(); setVerCaja(c); }} />}
      {verCaja && (
        <Modal open onClose={() => setVerCaja(null)} title={`Caja #${verCaja.id}`} icon={Wallet}
          footer={verCaja.estado === 'CERRADA' && <button className="btn btn-primary" onClick={() => setTimeout(() => window.print(), 50)}><Printer size={16} /> Imprimir cierre</button>}>
          {verCaja.estado === 'CERRADA' ? <CierreImpreso c={verCaja} cfg={cfg} /> : <p>Esta caja sigue abierta.</p>}
          {verCaja.estado === 'CERRADA' && <PrintArea><CierreImpreso c={verCaja} cfg={cfg} /></PrintArea>}
        </Modal>
      )}
    </>
  );
}

function MovimientoModal({ tipo, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ concepto: '', monto: '', forma_pago: 'EFECTIVO' });
  const [busy, setBusy] = useState(false);
  if (!tipo) return null;
  const guardar = async () => {
    setBusy(true);
    try {
      await api.post('/caja/movimiento', { ...f, tipo });
      toast.success(tipo === 'INGRESO' ? 'Ingreso registrado' : 'Egreso registrado');
      setF({ concepto: '', monto: '', forma_pago: 'EFECTIVO' });
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={tipo === 'INGRESO' ? 'Registrar ingreso' : 'Registrar egreso / gasto'} icon={tipo === 'INGRESO' ? ArrowDownCircle : ArrowUpCircle}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={busy} onClick={guardar}>Guardar</Button></>}>
      <div className="stack">
        <Field label="Concepto"><input className="input" value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} placeholder={tipo === 'EGRESO' ? 'Ej. Pago proveedor de micas, almuerzo, pasajes' : 'Ej. Cobro de deuda'} autoFocus /></Field>
        <div className="grid grid-2">
          <Field label="Monto ($)"><input className="input" type="number" step="0.01" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} /></Field>
          <Field label="Forma de pago">
            <select className="select" value={f.forma_pago} onChange={(e) => setF({ ...f, forma_pago: e.target.value })}>
              {Object.entries(FORMAS_PAGO).filter(([k]) => k !== 'CREDITO').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function CierreModal({ caja, onClose, onClosed }) {
  const toast = useToast();
  const [fisico, setFisico] = useState('');
  const [obs, setObs] = useState('');
  const [busy, setBusy] = useState(false);
  const diferencia = fisico === '' ? null : Math.round((Number(fisico) - caja.efectivo_esperado) * 100) / 100;
  const cerrar = async () => {
    setBusy(true);
    try {
      const c = await api.post('/caja/cerrar', { monto_fisico: fisico, observacion: obs });
      toast.success('Caja cerrada');
      onClosed(c);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Cierre de caja" icon={Lock}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button icon={Lock} loading={busy} onClick={cerrar}>Cerrar caja</Button></>}>
      <div className="stack">
        <div className="totals">
          <span className="muted">Monto apertura</span><span>{money(caja.monto_apertura)}</span>
          <span className="muted">Ingresos totales</span><span>{money(caja.ingresos)}</span>
          <span className="muted">Egresos totales</span><span>{money(caja.egresos)}</span>
          <span className="bold">Efectivo esperado</span><b>{money(caja.efectivo_esperado)}</b>
        </div>
        <Field label="Efectivo contado físicamente ($)" hint="Cuente billetes y monedas de la caja"><input className="input" type="number" step="0.01" value={fisico} onChange={(e) => setFisico(e.target.value)} autoFocus /></Field>
        {diferencia !== null && (
          <div className={`alert ${diferencia === 0 ? 'ok' : diferencia < 0 ? 'error' : 'warn'}`}>
            {diferencia === 0 ? 'La caja cuadra perfectamente ✔' : diferencia < 0 ? `Faltante de ${money(-diferencia)}` : `Sobrante de ${money(diferencia)}`}
          </div>
        )}
        <Field label="Observación"><input className="input" value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
