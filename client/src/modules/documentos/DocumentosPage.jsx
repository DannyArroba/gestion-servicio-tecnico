import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Plus, Mail, CheckCircle2 } from 'lucide-react';
import { api, qs } from '../../api/http';
import { PageHeader, Card, SearchInput, Loader, Empty, Badge, useFetch, useDebounce } from '../../components/ui';
import { money, fechaHora, TIPO_DOC, FORMAS_PAGO, inicioMesISO, hoyISO } from '../../utils/format';
import DocumentoView from './DocumentoView';

/**
 * Listado de documentos de venta. Se reutiliza para Notas de Entrega
 * pasando tipoFijo="NOTA_ENTREGA".
 */
export default function DocumentosPage({ tipoFijo, titulo = 'Facturas y Notas de Venta', subtitulo = 'Historial de comprobantes emitidos', icon = FileText }) {
  const [tipo, setTipo] = useState(tipoFijo || '');
  const [q, setQ] = useState('');
  const [desde, setDesde] = useState(inicioMesISO());
  const [hasta, setHasta] = useState(hoyISO());
  const [ver, setVer] = useState(null);
  const dq = useDebounce(q);
  const { data, loading, reload } = useFetch(() => api.get(`/ventas${qs({ tipo: tipoFijo || tipo, q: dq, desde, hasta })}`), [tipo, dq, desde, hasta, tipoFijo]);

  const abrir = async (id) => setVer(await api.get(`/ventas/${id}`));
  const total = (data || []).filter((v) => v.estado === 'EMITIDA').reduce((s, v) => s + v.total, 0);

  return (
    <>
      <PageHeader icon={icon} title={titulo} subtitle={subtitulo}>
        <Link to={`/ventas${tipoFijo ? `?tipo=${tipoFijo}` : ''}`} className="btn btn-primary"><Plus size={16} /> {tipoFijo === 'NOTA_ENTREGA' ? 'Nueva nota de entrega' : 'Nueva venta'}</Link>
      </PageHeader>
      <Card bodyClass="">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <SearchInput value={q} onChange={setQ} placeholder="Buscar por número, cliente o identificación..." />
          {!tipoFijo && (
            <div className="seg">
              <button className={tipo === '' ? 'active' : ''} onClick={() => setTipo('')}>Todos</button>
              <button className={tipo === 'FACTURA' ? 'active' : ''} onClick={() => setTipo('FACTURA')}>Facturas</button>
              <button className={tipo === 'NOTA_VENTA' ? 'active' : ''} onClick={() => setTipo('NOTA_VENTA')}>Notas de venta</button>
            </div>
          )}
          <input type="date" className="input" style={{ width: 150 }} value={desde} onChange={(e) => setDesde(e.target.value)} />
          <input type="date" className="input" style={{ width: 150 }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <div className="table-wrap">
          {loading ? <Loader /> : !data?.length ? <Empty text="No hay documentos en este rango" /> : (
            <table className="table">
              <thead><tr><th>Documento</th><th>Fecha</th><th>Cliente</th><th>Pago</th><th>Estado</th><th className="right">Total</th></tr></thead>
              <tbody>
                {data.map((v) => (
                  <tr key={v.id} className="clickable" onClick={() => abrir(v.id)}>
                    <td><Badge tone={TIPO_DOC[v.tipo_documento].tone}>{TIPO_DOC[v.tipo_documento].label}</Badge><div className="mono small" style={{ marginTop: 4 }}>{v.numero}</div></td>
                    <td className="small nowrap">{fechaHora(v.fecha)}</td>
                    <td><b className="small">{v.cliente}</b><div className="small muted">{v.identificacion}</div></td>
                    <td className="small">{FORMAS_PAGO[v.forma_pago]}{!v.cobrado && <div><Badge tone="tone-orange">Por cobrar</Badge></div>}</td>
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        <Badge tone={v.estado === 'ANULADA' ? 'tone-red' : 'tone-green'}>{v.estado}</Badge>
                        {v.tipo_documento === 'FACTURA' && v.estado === 'EMITIDA' && <Badge tone="tone-orange">{v.estado_sri.replace('_', ' ')}</Badge>}
                        {v.email_enviado ? <span title="Enviado por correo"><Mail size={14} color="var(--success)" /></span> : null}
                      </div>
                    </td>
                    <td className="right bold">{v.estado === 'ANULADA' ? <s className="muted">{money(v.total)}</s> : money(v.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!!data?.length && (
          <div className="card-footer"><span className="muted"><CheckCircle2 size={14} /> {data.length} documentos · Total emitido:</span><b>{money(total)}</b></div>
        )}
      </Card>
      {ver && <DocumentoView venta={ver} onClose={() => setVer(null)} onChange={(v) => { reload(); if (v) setVer(v); }} />}
    </>
  );
}
