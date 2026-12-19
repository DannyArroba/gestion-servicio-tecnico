import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, PackagePlus, Pencil, ArrowDownUp, History, Trash2, AlertTriangle, Boxes, DollarSign, Tags } from 'lucide-react';
import { api } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, SearchInput, Loader, Empty, Modal, Badge, Field, Button, StatCard, useFetch, useDebounce } from '../../components/ui';
import { money, fechaHora } from '../../utils/format';
import ProductoForm from './ProductoForm';

export default function InventarioPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState('');
  const [stock, setStock] = useState(params.get('stock') || '');
  const dq = useDebounce(q);
  const { data, loading, reload } = useFetch(
    () => api.get(`/productos?q=${encodeURIComponent(dq)}&categoria_id=${categoria}&stock=${stock}`),
    [dq, categoria, stock]
  );
  const cats = useFetch(() => api.get('/catalogos/categorias'), []);
  const marcas = useFetch(() => api.get('/catalogos/marcas'), []);
  const resumen = useFetch(() => api.get('/reportes/inventario'), []);

  const [form, setForm] = useState({ open: false, producto: null });
  const [mov, setMov] = useState(null);
  const [kardex, setKardex] = useState(null);
  const [catalogo, setCatalogo] = useState(null);
  const editable = can('ADMIN', 'VENDEDOR');

  const desactivar = async (p) => {
    if (!confirm(`¿Desactivar "${p.nombre}"? Ya no aparecerá en ventas (el historial se conserva).`)) return;
    try {
      await api.del(`/productos/${p.id}`);
      toast.success('Producto desactivado');
      reload();
    } catch (e) {
      toast.error(e);
    }
  };

  const verKardex = async (p) => setKardex({ producto: p, movimientos: await api.get(`/productos/${p.id}/kardex`) });
  const v = resumen.data?.valorizacion;

  return (
    <>
      <PageHeader icon={Package} title="Inventario" subtitle="Productos, repuestos, accesorios, forros y servicios">
        {editable && <button className="btn btn-outline" onClick={() => setCatalogo('categorias')}><Tags size={16} /> Categorías y marcas</button>}
        {editable && <button className="btn btn-primary" onClick={() => setForm({ open: true, producto: null })}><PackagePlus size={16} /> Nuevo producto</button>}
      </PageHeader>

      {v && (
        <div className="stats">
          <StatCard icon={Boxes} label="Productos en stock" value={v.productos} sub={`${v.unidades} unidades`} />
          <StatCard icon={DollarSign} label="Inventario a costo" value={money(v.valor_costo)} tone="tone-purple" />
          <StatCard icon={DollarSign} label="Inventario a precio de venta" value={money(v.valor_venta)} tone="tone-green" />
          <StatCard icon={AlertTriangle} label="Con stock bajo" value={resumen.data.stock_bajo.length} tone="tone-orange" />
        </div>
      )}

      <Card bodyClass="">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <SearchInput value={q} onChange={setQ} placeholder="Buscar por código, código de barras, nombre, modelo o marca..." autoFocus />
          <select className="select" style={{ width: 200 }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas las categorías</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <div className="seg">
            <button className={stock === '' ? 'active' : ''} onClick={() => setStock('')}>Todos</button>
            <button className={stock === 'bajo' ? 'active' : ''} onClick={() => setStock('bajo')}>Stock bajo</button>
            <button className={stock === 'agotado' ? 'active' : ''} onClick={() => setStock('agotado')}>Agotados</button>
          </div>
        </div>
        <div className="table-wrap">
          {loading ? <Loader /> : !data?.length ? <Empty icon={Package} text="No hay productos con ese filtro" /> : (
            <table className="table">
              <thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th className="right">Costo</th><th className="right">PVP</th><th className="right">Stock</th><th /></tr></thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="mono small">{p.codigo}{p.codigo_barras && <div className="muted">{p.codigo_barras}</div>}</td>
                    <td><b>{p.nombre}</b><div className="small muted">{[p.marca, p.modelo_compatible].filter(Boolean).join(' · ')}</div></td>
                    <td className="small">{p.categoria || '—'}</td>
                    <td className="right small muted">{money(p.costo)}</td>
                    <td className="right bold">{money(p.precio)}{!p.aplica_iva && <div className="small muted">IVA 0%</div>}</td>
                    <td className="right">
                      {p.tipo === 'SERVICIO' ? <Badge tone="tone-purple">Servicio</Badge> : (
                        <Badge tone={p.stock <= 0 ? 'tone-red' : p.stock <= p.stock_min ? 'tone-orange' : 'tone-green'}>{p.stock}</Badge>
                      )}
                    </td>
                    <td className="actions-cell">
                      {editable && p.tipo === 'PRODUCTO' && <button className="btn btn-ghost btn-icon" title="Movimiento de inventario" onClick={() => setMov(p)}><ArrowDownUp size={16} /></button>}
                      {p.tipo === 'PRODUCTO' && <button className="btn btn-ghost btn-icon" title="Kardex" onClick={() => verKardex(p)}><History size={16} /></button>}
                      {editable && <button className="btn btn-ghost btn-icon" title="Editar" onClick={() => setForm({ open: true, producto: p })}><Pencil size={16} /></button>}
                      {can('ADMIN') && <button className="btn btn-ghost btn-icon" title="Desactivar" onClick={() => desactivar(p)}><Trash2 size={16} color="var(--danger)" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <ProductoForm
        open={form.open}
        producto={form.producto}
        onClose={() => setForm({ open: false, producto: null })}
        onSaved={() => { reload(); resumen.reload(); }}
        categorias={cats.data || []}
        marcas={marcas.data || []}
        onCatalogo={setCatalogo}
      />
      <MovimientoModal producto={mov} onClose={() => setMov(null)} onSaved={() => { reload(); resumen.reload(); }} />
      <Modal open={!!kardex} onClose={() => setKardex(null)} title={`Kardex · ${kardex?.producto.nombre || ''}`} icon={History} size="lg">
        {kardex && (kardex.movimientos.length === 0 ? <Empty text="Sin movimientos" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Referencia</th><th className="right">Cantidad</th><th className="right">Saldo</th><th>Usuario</th></tr></thead>
              <tbody>
                {kardex.movimientos.map((m) => (
                  <tr key={m.id}>
                    <td className="small nowrap">{fechaHora(m.fecha)}</td>
                    <td><Badge tone={m.cantidad >= 0 ? 'tone-green' : 'tone-red'}>{m.tipo}</Badge></td>
                    <td className="small">{m.referencia}{m.nota && <div className="muted">{m.nota}</div>}</td>
                    <td className={`right bold ${m.cantidad >= 0 ? 'success-text' : 'danger-text'}`}>{m.cantidad > 0 ? '+' : ''}{m.cantidad}</td>
                    <td className="right">{m.stock_resultante}</td>
                    <td className="small muted">{m.usuario || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Modal>
      <CatalogosModal tabla={catalogo} onClose={() => setCatalogo(null)} onChange={() => { cats.reload(); marcas.reload(); }} setTabla={setCatalogo} />
    </>
  );
}

function MovimientoModal({ producto, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ tipo: 'ENTRADA', cantidad: '', costo_unitario: '', nota: '' });
  const [loading, setLoading] = useState(false);
  if (!producto) return null;
  const nuevo = f.tipo === 'ENTRADA' ? producto.stock + Number(f.cantidad || 0) : f.tipo === 'SALIDA' ? producto.stock - Number(f.cantidad || 0) : Number(f.cantidad || 0);
  const guardar = async () => {
    setLoading(true);
    try {
      await api.post(`/productos/${producto.id}/movimiento`, f);
      toast.success('Inventario actualizado');
      setF({ tipo: 'ENTRADA', cantidad: '', costo_unitario: '', nota: '' });
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Movimiento de inventario" icon={ArrowDownUp}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={loading} onClick={guardar}>Registrar</Button></>}>
      <div className="stack">
        <div><b>{producto.nombre}</b><div className="muted small">{producto.codigo} · Stock actual: <b>{producto.stock}</b></div></div>
        <div className="seg">
          {[['ENTRADA', 'Entrada (compra)'], ['SALIDA', 'Salida (daño/uso)'], ['AJUSTE', 'Ajuste (conteo)']].map(([k, l]) => (
            <button key={k} className={f.tipo === k ? 'active' : ''} onClick={() => setF({ ...f, tipo: k })}>{l}</button>
          ))}
        </div>
        <div className="grid grid-2">
          <Field label={f.tipo === 'AJUSTE' ? 'Stock real contado' : 'Cantidad'}><input className="input" type="number" min="0" value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} autoFocus /></Field>
          {f.tipo === 'ENTRADA' && <Field label="Costo unitario ($)" hint="Actualiza el costo"><input className="input" type="number" step="0.01" value={f.costo_unitario} onChange={(e) => setF({ ...f, costo_unitario: e.target.value })} /></Field>}
        </div>
        <Field label="Nota / proveedor"><input className="input" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} /></Field>
        {f.cantidad !== '' && <div className={`alert ${nuevo < 0 ? 'error' : 'info'} small`}>Stock resultante: <b>{nuevo}</b></div>}
      </div>
    </Modal>
  );
}

function CatalogosModal({ tabla, onClose, onChange, setTabla }) {
  const toast = useToast();
  const { can } = useAuth();
  const [nombre, setNombre] = useState('');
  const { data, reload } = useFetch(() => (tabla ? api.get(`/catalogos/${tabla}`) : Promise.resolve([])), [tabla]);
  if (!tabla) return null;
  const agregar = async () => {
    try {
      await api.post(`/catalogos/${tabla}`, { nombre });
      setNombre('');
      reload();
      onChange();
      toast.success('Agregado');
    } catch (e) {
      toast.error(e);
    }
  };
  const borrar = async (c) => {
    if (!confirm(`¿Eliminar "${c.nombre}"?`)) return;
    try {
      await api.del(`/catalogos/${tabla}/${c.id}`);
      reload();
      onChange();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Modal open onClose={onClose} title="Categorías y marcas" icon={Tags}>
      <div className="seg mb">
        <button className={tabla === 'categorias' ? 'active' : ''} onClick={() => setTabla('categorias')}>Categorías</button>
        <button className={tabla === 'marcas' ? 'active' : ''} onClick={() => setTabla('marcas')}>Marcas</button>
      </div>
      <div className="row mb" style={{ flexWrap: 'nowrap' }}>
        <input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={`Nueva ${tabla === 'marcas' ? 'marca' : 'categoría'}`} onKeyDown={(e) => e.key === 'Enter' && agregar()} />
        <button className="btn btn-primary" onClick={agregar}>Agregar</button>
      </div>
      <div className="chip-list">
        {data?.map((c) => (
          <span key={c.id} className="chip">
            {c.nombre} <span className="muted small">({c.productos})</span>
            {can('ADMIN') && c.productos === 0 && <button className="btn btn-ghost btn-sm" style={{ padding: '0 4px' }} onClick={() => borrar(c)}>×</button>}
          </span>
        ))}
      </div>
    </Modal>
  );
}
