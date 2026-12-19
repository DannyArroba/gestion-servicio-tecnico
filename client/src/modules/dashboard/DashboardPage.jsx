import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { DollarSign, Wrench, Smartphone, AlertTriangle, ShoppingCart, Package, Users, Wallet, CheckCircle2, LayoutDashboard } from 'lucide-react';
import { api } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { Card, StatCard, Loader, PageHeader, Badge, Empty } from '../../components/ui';
import { money, fechaHora, TIPO_DOC, ESTADOS_REPARACION } from '../../utils/format';
import { useFetch } from '../../components/ui';
import AlertasResumen from './AlertasResumen';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: d, loading } = useFetch(() => api.get('/reportes/dashboard'), []);
  if (loading || !d) return <Loader />;

  const chart = d.ultimos_7_dias.map((x) => ({
    dia: DIAS[new Date(x.dia + 'T12:00').getDay()],
    Ventas: x.ventas,
    Reparaciones: x.reparaciones,
    Recargas: x.recargas,
  }));

  return (
    <>
      <PageHeader icon={LayoutDashboard} title={`Hola, ${user.nombre.split(' ')[0]} 👋`} subtitle="Resumen del día en Galaxias T.J.I">
        {user.rol !== 'TECNICO' && <Link to="/ventas" className="btn btn-primary"><ShoppingCart size={16} /> Nueva venta</Link>}
        <Link to="/reparaciones?nueva=1" className="btn btn-soft"><Wrench size={16} /> Recibir equipo</Link>
      </PageHeader>

      {!d.caja && user.rol !== 'TECNICO' && (
        <div className="alert warn mb">
          <Wallet size={18} /> <span>La caja está cerrada. <Link to="/caja"><b>Abrir caja</b></Link> para empezar a registrar ventas y cobros.</span>
        </div>
      )}

      <AlertasResumen />

      <div className="stats">
        <StatCard icon={DollarSign} label="Ventas de hoy" value={money(d.ventas_hoy.total)} sub={`${d.ventas_hoy.cantidad} documentos`} tone="tone-blue" />
        <StatCard icon={Wrench} label="Cobrado en reparaciones hoy" value={money(d.reparaciones_cobrado_hoy)} sub={`${d.reparaciones_activas} equipos en taller`} tone="tone-purple" />
        <StatCard icon={Smartphone} label="Recargas de hoy" value={money(d.recargas_hoy.total)} sub={`${d.recargas_hoy.cantidad} recargas`} tone="tone-green" />
        <StatCard icon={ShoppingCart} label="Ventas del mes" value={money(d.ventas_mes.total)} sub={`${d.ventas_mes.cantidad} documentos`} tone="tone-orange" />
      </div>

      <div className="grid grid-3">
        <Card title="Ingresos últimos 7 días" icon={DollarSign} className="span-2">
          <div style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.1} />
                <XAxis dataKey="dia" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} width={50} />
                <Tooltip formatter={(v) => money(v)} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)' }} />
                <Legend />
                <Bar dataKey="Ventas" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Reparaciones" stackId="a" fill="#7c3aed" />
                <Bar dataKey="Recargas" stackId="a" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Taller" icon={Wrench} right={<Link to="/reparaciones" className="small">Ver todo</Link>}>
          {d.reparaciones_por_estado.length === 0 ? (
            <Empty icon={CheckCircle2} text="No hay equipos pendientes" />
          ) : (
            <div className="stack">
              {d.reparaciones_por_estado.map((e) => (
                <div key={e.estado} className="row between">
                  <Badge tone={ESTADOS_REPARACION[e.estado].tone} dot>{ESTADOS_REPARACION[e.estado].label}</Badge>
                  <b>{e.total}</b>
                </div>
              ))}
              {d.reparaciones_listas > 0 && (
                <div className="alert ok small"><CheckCircle2 size={16} /> {d.reparaciones_listas} equipo(s) listos para entregar</div>
              )}
            </div>
          )}
        </Card>

        <Card title="Últimas ventas" icon={ShoppingCart} className="span-2" bodyClass="table-wrap">
          {d.ultimas_ventas.length === 0 ? (
            <Empty text="Aún no hay ventas" />
          ) : (
            <table className="table">
              <thead><tr><th>Documento</th><th>Cliente</th><th>Fecha</th><th className="right">Total</th></tr></thead>
              <tbody>
                {d.ultimas_ventas.map((v) => (
                  <tr key={v.id}>
                    <td><Badge tone={TIPO_DOC[v.tipo_documento].tone}>{TIPO_DOC[v.tipo_documento].label}</Badge> <span className="mono small">{v.numero}</span></td>
                    <td>{v.cliente}</td>
                    <td className="muted small">{fechaHora(v.fecha)}</td>
                    <td className="right bold">{v.estado === 'ANULADA' ? <s className="muted">{money(v.total)}</s> : money(v.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Stock bajo" icon={AlertTriangle} right={<Link to="/inventario?stock=bajo" className="small">{d.stock_bajo_total} productos</Link>}>
          {d.stock_bajo.length === 0 ? (
            <Empty icon={Package} text="Todo el inventario está bien abastecido" />
          ) : (
            <div className="stack">
              {d.stock_bajo.map((p) => (
                <div key={p.id} className="row between" style={{ flexWrap: 'nowrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="small bold" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nombre}</div>
                    <div className="small muted mono">{p.codigo}</div>
                  </div>
                  <Badge tone={p.stock <= 0 ? 'tone-red' : 'tone-orange'}>{p.stock} / mín {p.stock_min}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="stats mt">
        <StatCard icon={Package} label="Productos activos" value={d.productos_total} tone="tone-gray" />
        <StatCard icon={Users} label="Clientes registrados" value={d.clientes_total} tone="tone-gray" />
        <StatCard icon={Wallet} label="Caja" value={d.caja ? 'Abierta' : 'Cerrada'} sub={d.caja ? `Desde ${fechaHora(d.caja.fecha_apertura)}` : ''} tone={d.caja ? 'tone-green' : 'tone-red'} />
      </div>
    </>
  );
}
