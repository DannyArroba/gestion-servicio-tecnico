import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { BarChart3, DollarSign, Receipt, TrendingUp, Wrench, Smartphone, Download, Percent, ArrowUpCircle } from 'lucide-react';
import { api, qs } from '../../api/http';
import { PageHeader, Card, Loader, Empty, StatCard, useFetch } from '../../components/ui';
import { money, fecha, inicioMesISO, hoyISO, TIPO_DOC, FORMAS_PAGO } from '../../utils/format';

const COLORS = ['#2563eb', '#7c3aed', '#16a34a', '#d97706', '#dc2626', '#0891b2', '#db2777', '#4f46e5'];

/** Exporta una tabla a CSV (se abre en Excel). */
function exportarCSV(nombre, filas) {
  if (!filas?.length) return;
  const cols = Object.keys(filas[0]);
  const csv = [cols.join(';'), ...filas.map((f) => cols.map((c) => `"${String(f[c] ?? '').replace(/"/g, '""')}"`).join(';'))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nombre}.csv`;
  a.click();
}

export default function ReportesPage() {
  const [desde, setDesde] = useState(inicioMesISO());
  const [hasta, setHasta] = useState(hoyISO());
  const { data: d, loading } = useFetch(() => api.get(`/reportes/ventas${qs({ desde, hasta })}`), [desde, hasta]);

  const rangos = {
    Hoy: [hoyISO(), hoyISO()],
    'Este mes': [inicioMesISO(), hoyISO()],
    'Este año': [hoyISO().slice(0, 4) + '-01-01', hoyISO()],
  };

  return (
    <>
      <PageHeader icon={BarChart3} title="Reportes" subtitle="Ventas, facturación, reparaciones y recargas">
        <div className="seg">{Object.entries(rangos).map(([k, [a, b]]) => <button key={k} className={desde === a && hasta === b ? 'active' : ''} onClick={() => { setDesde(a); setHasta(b); }}>{k}</button>)}</div>
        <input type="date" className="input" style={{ width: 150 }} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <input type="date" className="input" style={{ width: 150 }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </PageHeader>

      {loading || !d ? <Loader /> : (
        <>
          <div className="stats">
            <StatCard icon={DollarSign} label="Total vendido (documentos)" value={money(d.totales.total)} sub={`${d.totales.documentos} documentos`} />
            <StatCard icon={Percent} label="IVA generado" value={money(d.totales.iva)} sub={`Base: ${money(d.totales.subtotal)}`} tone="tone-purple" />
            <StatCard icon={TrendingUp} label="Utilidad estimada" value={money(d.totales.utilidad_estimada)} sub={`Costo productos: ${money(d.totales.costo)}`} tone="tone-green" />
            <StatCard icon={ArrowUpCircle} label="Gastos (egresos de caja)" value={money(d.egresos_caja)} tone="tone-red" />
          </div>
          <div className="stats">
            <StatCard icon={Wrench} label="Reparaciones cobradas" value={money(d.reparaciones.cobrado)} sub={`${d.reparaciones.recibidas} recibidas · ${d.reparaciones.entregadas} entregadas`} tone="tone-purple" />
            <StatCard icon={Smartphone} label="Recargas" value={money(d.recargas.total)} sub={`${d.recargas.cantidad} recargas · comisión ${money(d.recargas.comision)}`} tone="tone-green" />
            {d.por_tipo.map((t) => <StatCard key={t.tipo_documento} icon={Receipt} label={TIPO_DOC[t.tipo_documento].label + 's'} value={money(t.total)} sub={`${t.documentos} emitidas`} tone="tone-orange" />)}
          </div>

          <div className="grid grid-3">
            <Card title="Ventas por día" icon={BarChart3} className="span-2" right={<button className="btn btn-ghost btn-sm" onClick={() => exportarCSV(`ventas-por-dia_${desde}_${hasta}`, d.por_dia)}><Download size={14} /> CSV</button>}>
              {!d.por_dia.length ? <Empty text="Sin ventas en el rango" /> : (
                <div style={{ height: 280 }}>
                  <ResponsiveContainer>
                    <BarChart data={d.por_dia.map((x) => ({ ...x, dia: fecha(x.dia) }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.1} />
                      <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} />
                      <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} width={55} />
                      <Tooltip formatter={(v) => money(v)} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }} />
                      <Bar dataKey="total" name="Ventas" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card title="Por forma de pago" icon={DollarSign}>
              {!d.por_forma_pago.length ? <Empty text="Sin datos" /> : (
                <div style={{ height: 280 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={d.por_forma_pago.map((x) => ({ name: FORMAS_PAGO[x.forma_pago], value: x.total }))} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                        {d.por_forma_pago.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Productos más vendidos" icon={TrendingUp} className="span-2" bodyClass="table-wrap" right={<button className="btn btn-ghost btn-sm" onClick={() => exportarCSV(`top-productos_${desde}_${hasta}`, d.top_productos)}><Download size={14} /> CSV</button>}>
              {!d.top_productos.length ? <Empty text="Sin ventas" /> : (
                <table className="table">
                  <thead><tr><th>Código</th><th>Producto</th><th className="right">Cantidad</th><th className="right">Total</th></tr></thead>
                  <tbody>{d.top_productos.map((p) => <tr key={p.codigo + p.descripcion}><td className="mono small">{p.codigo}</td><td>{p.descripcion}</td><td className="right">{p.cantidad}</td><td className="right bold">{money(p.total)}</td></tr>)}</tbody>
                </table>
              )}
            </Card>
            <div className="stack" style={{ gap: 16 }}>
              <Card title="Por categoría" icon={BarChart3}>
                {!d.por_categoria.length ? <Empty text="Sin datos" /> : (
                  <div className="stack">{d.por_categoria.map((c, i) => (
                    <div key={c.categoria}>
                      <div className="row between small"><span>{c.categoria}</span><b>{money(c.total)}</b></div>
                      <div style={{ height: 6, background: 'var(--surface-3)', borderRadius: 6, marginTop: 4 }}>
                        <div style={{ height: 6, borderRadius: 6, width: `${(c.total / d.por_categoria[0].total) * 100}%`, background: COLORS[i % COLORS.length] }} />
                      </div>
                    </div>
                  ))}</div>
                )}
              </Card>
              <Card title="Por vendedor" icon={DollarSign}>
                {!d.por_vendedor.length ? <Empty text="Sin datos" /> : d.por_vendedor.map((v) => (
                  <div key={v.vendedor} className="row between small" style={{ padding: '4px 0' }}><span>{v.vendedor} <span className="muted">({v.documentos})</span></span><b>{money(v.total)}</b></div>
                ))}
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}
