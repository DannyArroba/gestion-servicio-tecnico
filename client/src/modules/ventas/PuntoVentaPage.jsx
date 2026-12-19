import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShoppingCart, ScanBarcode, Trash2, Minus, Plus, CreditCard, Receipt, FileText, Truck, Wallet, Package, Plus as PlusIcon } from 'lucide-react';
import { api } from '../../api/http';
import { useConfig } from '../../api/config';
import { useToast } from '../../context/ToastContext';
import { Card, SearchInput, Field, Button, Badge, Empty, Modal, useDebounce, useFetch } from '../../components/ui';
import { money, FORMAS_PAGO } from '../../utils/format';
import ClienteSelector from '../clientes/ClienteSelector';
import DocumentoView from '../documentos/DocumentoView';

const TIPOS = [
  { key: 'NOTA_VENTA', label: 'Nota de venta', icon: FileText },
  { key: 'FACTURA', label: 'Factura', icon: Receipt },
  { key: 'NOTA_ENTREGA', label: 'Nota de entrega', icon: Truck },
];

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function PuntoVentaPage() {
  const toast = useToast();
  const cfg = useConfig();
  const [params] = useSearchParams();
  const [tipo, setTipo] = useState(params.get('tipo') || 'NOTA_VENTA');
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 250);
  const [cart, setCart] = useState([]);
  const [cliente, setCliente] = useState(null);
  const [formaPago, setFormaPago] = useState('EFECTIVO');
  const [recibido, setRecibido] = useState('');
  const [observacion, setObservacion] = useState('');
  const [cobrado, setCobrado] = useState(true);
  const [loading, setLoading] = useState(false);
  const [documento, setDocumento] = useState(null);
  const [libre, setLibre] = useState(false);
  const searchRef = useRef();

  const caja = useFetch(() => api.get('/caja/actual'), []);
  const productos = useFetch(() => api.get(`/productos?q=${encodeURIComponent(dq)}`), [dq]);
  const ivaPct = Number(cfg.iva_porcentaje || 15) / 100;

  useEffect(() => {
    if (params.get('tipo')) setTipo(params.get('tipo'));
  }, [params]);

  // ---------- Carrito ----------
  const agregar = (p) => {
    if (p.tipo === 'PRODUCTO' && p.stock <= 0) return toast.error(`"${p.nombre}" está agotado`);
    setCart((c) => {
      const i = c.findIndex((x) => x.producto_id === p.id);
      if (i >= 0) {
        const item = c[i];
        if (p.tipo === 'PRODUCTO' && item.cantidad + 1 > p.stock) {
          toast.error(`Solo hay ${p.stock} unidades de "${p.nombre}"`);
          return c;
        }
        return c.map((x, j) => (j === i ? { ...x, cantidad: x.cantidad + 1 } : x));
      }
      return [...c, { key: Math.random(), producto_id: p.id, codigo: p.codigo, descripcion: p.nombre, precio: p.precio, cantidad: 1, descuento: 0, aplica_iva: !!p.aplica_iva, stock: p.tipo === 'PRODUCTO' ? p.stock : null, imei: '' }];
    });
  };
  const actualizar = (key, campo, valor) => setCart((c) => c.map((x) => (x.key === key ? { ...x, [campo]: valor } : x)));
  const quitar = (key) => setCart((c) => c.filter((x) => x.key !== key));

  /** Lector de código de barras: escanea y presiona Enter. */
  const onBuscarEnter = async (e) => {
    if (e.key !== 'Enter' || !q.trim()) return;
    try {
      const p = await api.get(`/productos/codigo/${encodeURIComponent(q.trim())}`);
      agregar(p);
      setQ('');
    } catch {
      if (productos.data?.length === 1) {
        agregar(productos.data[0]);
        setQ('');
      } else toast.info('Código no encontrado. Seleccione el producto de la lista.');
    }
  };

  // ---------- Totales (mismo cálculo que el servidor) ----------
  const t = useMemo(() => {
    let subIva = 0, sub0 = 0, desc = 0;
    for (const i of cart) {
      const total = r2(Number(i.cantidad || 0) * Number(i.precio || 0) - Number(i.descuento || 0));
      desc += Number(i.descuento || 0);
      if (i.aplica_iva) subIva += r2(total / (1 + ivaPct));
      else sub0 += total;
    }
    subIva = r2(subIva);
    sub0 = r2(sub0);
    const iva = r2(subIva * ivaPct);
    return { subIva, sub0, desc: r2(desc), iva, total: r2(subIva + sub0 + iva) };
  }, [cart, ivaPct]);

  const cambio = formaPago === 'EFECTIVO' && Number(recibido) > 0 ? r2(Number(recibido) - t.total) : null;
  const esConsumidorFinal = !cliente || cliente.tipo_identificacion === '07';
  const necesitaCaja = cobrado && formaPago !== 'CREDITO';

  const cobrar = async () => {
    if (!cart.length) return toast.error('Agregue productos a la venta');
    if (tipo === 'FACTURA' && esConsumidorFinal && t.total > 50) return toast.error('Facturas mayores a $50 requieren los datos del cliente (normativa SRI)');
    setLoading(true);
    try {
      const venta = await api.post('/ventas', {
        tipo_documento: tipo,
        cliente_id: cliente?.id,
        forma_pago: formaPago,
        cobrado: tipo === 'NOTA_ENTREGA' ? cobrado : true,
        observacion,
        items: cart.map((i) => ({ producto_id: i.producto_id, codigo: i.codigo, descripcion: i.descripcion, cantidad: Number(i.cantidad), precio: Number(i.precio), descuento: Number(i.descuento || 0), aplica_iva: i.aplica_iva, imei: i.imei || null })),
      });
      toast.success(`${venta.numero} registrada por ${money(venta.total)}`);
      setDocumento(venta);
      setCart([]);
      setCliente(null);
      setRecibido('');
      setObservacion('');
      productos.reload();
      caja.reload();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {caja.data === null && necesitaCaja && (
        <div className="alert warn mb"><Wallet size={18} /> <span>La caja está cerrada. <Link to="/caja"><b>Abra la caja</b></Link> para poder cobrar.</span></div>
      )}
      <div className="pos">
        {/* -------- Productos -------- */}
        <Card bodyClass="card-body">
          <div className="row mb" style={{ flexWrap: 'nowrap' }}>
            <SearchInput inputRef={searchRef} value={q} onChange={setQ} onKeyDown={onBuscarEnter} autoFocus placeholder="Escanee el código de barras o busque por nombre, código o modelo..." />
            <button className="btn btn-outline" title="Agregar ítem libre (servicio, producto sin registrar)" onClick={() => setLibre(true)}><PlusIcon size={16} /> Ítem libre</button>
          </div>
          <div className="small muted mb row"><ScanBarcode size={14} /> Con lector de códigos: escanee y el producto se agrega solo.</div>
          {!productos.data?.length ? <Empty icon={Package} text="No se encontraron productos" /> : (
            <div className="pos-products">
              {productos.data.map((p) => (
                <button key={p.id} className="pos-product" onClick={() => agregar(p)} disabled={p.tipo === 'PRODUCTO' && p.stock <= 0} style={p.tipo === 'PRODUCTO' && p.stock <= 0 ? { opacity: 0.5 } : null}>
                  <span className="small muted mono">{p.codigo}</span>
                  <span className="name">{p.nombre}</span>
                  <div className="row between">
                    <span className="price">{money(p.precio)}</span>
                    {p.tipo === 'SERVICIO' ? <Badge tone="tone-purple">Servicio</Badge> : <Badge tone={p.stock <= 0 ? 'tone-red' : p.stock <= p.stock_min ? 'tone-orange' : 'tone-green'}>{p.stock} u.</Badge>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* -------- Carrito / cobro -------- */}
        <div className="card sticky">
          <div className="card-header"><h3><ShoppingCart size={18} /> Venta actual</h3><span className="right muted small">{cart.length} ítems</span></div>
          <div className="card-body stack" style={{ gap: 14 }}>
            <div className="seg" style={{ width: '100%' }}>
              {TIPOS.map((x) => (
                <button key={x.key} style={{ flex: 1 }} className={tipo === x.key ? 'active' : ''} onClick={() => setTipo(x.key)}><x.icon size={14} /> {x.label}</button>
              ))}
            </div>

            <Field label="Cliente" hint={esConsumidorFinal ? 'Sin cliente = Consumidor final' : ''}>
              <ClienteSelector value={cliente} onChange={setCliente} />
            </Field>

            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {cart.length === 0 ? <Empty icon={ShoppingCart} text="Agregue productos" /> : cart.map((i) => (
                <div key={i.key} className="cart-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="small bold">{i.descripcion}</div>
                    <div className="row small" style={{ gap: 6, marginTop: 6 }}>
                      <div className="qty">
                        <button onClick={() => actualizar(i.key, 'cantidad', Math.max(1, Number(i.cantidad) - 1))}><Minus size={12} /></button>
                        <input value={i.cantidad} onChange={(e) => actualizar(i.key, 'cantidad', e.target.value.replace(/[^\d]/g, '') || 1)} />
                        <button onClick={() => (i.stock !== null && Number(i.cantidad) + 1 > i.stock ? toast.error(`Stock disponible: ${i.stock}`) : actualizar(i.key, 'cantidad', Number(i.cantidad) + 1))}><Plus size={12} /></button>
                      </div>
                      × $<input className="input" style={{ width: 70, padding: '4px 6px' }} type="number" step="0.01" value={i.precio} onChange={(e) => actualizar(i.key, 'precio', e.target.value)} title="Precio unitario" />
                      desc $<input className="input" style={{ width: 60, padding: '4px 6px' }} type="number" step="0.01" min="0" value={i.descuento} onChange={(e) => actualizar(i.key, 'descuento', e.target.value)} title="Descuento" />
                    </div>
                    <input className="input" style={{ padding: '4px 8px', marginTop: 6, fontSize: 12 }} placeholder="IMEI / serie (opcional)" value={i.imei} onChange={(e) => actualizar(i.key, 'imei', e.target.value)} />
                  </div>
                  <div className="right">
                    <div className="bold">{money(Number(i.cantidad) * Number(i.precio) - Number(i.descuento || 0))}</div>
                    <button className="btn btn-ghost btn-icon" onClick={() => quitar(i.key)}><Trash2 size={15} color="var(--danger)" /></button>
                  </div>
                </div>
              ))}
            </div>

            <div className="totals">
              <span className="muted">Subtotal {cfg.iva_porcentaje || 15}%</span><span>{money(t.subIva)}</span>
              {t.sub0 > 0 && (<><span className="muted">Subtotal 0%</span><span>{money(t.sub0)}</span></>)}
              {t.desc > 0 && (<><span className="muted">Descuentos</span><span>-{money(t.desc)}</span></>)}
              <span className="muted">IVA {cfg.iva_porcentaje || 15}%</span><span>{money(t.iva)}</span>
              <span className="bold" style={{ alignSelf: 'center' }}>TOTAL</span><span className="grand">{money(t.total)}</span>
            </div>

            <div className="grid grid-2">
              <Field label="Forma de pago">
                <select className="select" value={formaPago} onChange={(e) => setFormaPago(e.target.value)}>
                  {Object.entries(FORMAS_PAGO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              {formaPago === 'EFECTIVO' && (
                <Field label="Recibido ($)" ok={cambio !== null && cambio >= 0 ? `Cambio: ${money(cambio)}` : null} error={cambio !== null && cambio < 0 ? `Faltan ${money(-cambio)}` : null}>
                  <input className="input" type="number" step="0.01" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                </Field>
              )}
            </div>
            {tipo === 'NOTA_ENTREGA' && (
              <label className="checkbox"><input type="checkbox" checked={cobrado} onChange={(e) => setCobrado(e.target.checked)} /> Cobrar ahora (registrar en caja)</label>
            )}
            <input className="input" placeholder="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
            {tipo === 'FACTURA' && esConsumidorFinal && t.total > 50 && <div className="alert warn small">Facturas a consumidor final no pueden superar $50. Seleccione un cliente.</div>}
            <Button className="btn-success btn-lg btn-block" icon={CreditCard} loading={loading} disabled={!cart.length} onClick={cobrar}>
              Cobrar {money(t.total)}
            </Button>
          </div>
        </div>
      </div>

      <ItemLibre open={libre} onClose={() => setLibre(false)} onAdd={(it) => setCart((c) => [...c, { key: Math.random(), producto_id: null, codigo: 'SERV', stock: null, descuento: 0, imei: '', ...it }])} />
      {documento && <DocumentoView venta={documento} onClose={() => { setDocumento(null); searchRef.current?.focus(); }} onChange={(v) => v && setDocumento(v)} />}
    </>
  );
}

function ItemLibre({ open, onClose, onAdd }) {
  const [f, setF] = useState({ descripcion: '', precio: '', cantidad: 1, aplica_iva: true });
  const add = () => {
    if (!f.descripcion.trim() || !(Number(f.precio) > 0)) return;
    onAdd({ ...f, cantidad: Number(f.cantidad) || 1, precio: Number(f.precio) });
    setF({ descripcion: '', precio: '', cantidad: 1, aplica_iva: true });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Agregar ítem libre" icon={PlusIcon}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={add}>Agregar</button></>}>
      <div className="grid grid-3">
        <Field label="Descripción" className="span-all"><input className="input" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Ej. Instalación de mica" autoFocus /></Field>
        <Field label="Precio unitario ($)"><input className="input" type="number" step="0.01" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} /></Field>
        <Field label="Cantidad"><input className="input" type="number" min="1" value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} /></Field>
        <label className="checkbox" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={f.aplica_iva} onChange={(e) => setF({ ...f, aplica_iva: e.target.checked })} /> Grava IVA</label>
      </div>
      <p className="small muted">Los ítems libres no descuentan inventario.</p>
    </Modal>
  );
}
