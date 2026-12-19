import { useEffect, useState } from 'react';
import { PackagePlus, Plus, ScanBarcode } from 'lucide-react';
import { api } from '../../api/http';
import { useToast } from '../../context/ToastContext';
import { Modal, Field, Button, useDebounce } from '../../components/ui';
import { money } from '../../utils/format';

const VACIO = {
  codigo: '', codigo_barras: '', nombre: '', descripcion: '', categoria_id: '', marca_id: '', modelo_compatible: '', tipo: 'PRODUCTO',
  costo: '', precio: '', precio_mayor: '', aplica_iva: true, stock: '', stock_min: 1, ubicacion: '',
};

/** Verifica en vivo que el código no esté registrado en otro producto. */
function useCodigoLibre(valor, excluir) {
  const [estado, setEstado] = useState(null);
  const dv = useDebounce(valor.trim(), 350);
  useEffect(() => {
    if (!dv) return setEstado(null);
    api.get(`/productos/verificar-codigo?codigo=${encodeURIComponent(dv)}&excluir=${excluir || 0}`).then(setEstado).catch(() => setEstado(null));
  }, [dv, excluir]);
  return estado;
}

export default function ProductoForm({ open, onClose, producto, onSaved, categorias, marcas, onCatalogo }) {
  const toast = useToast();
  const [f, setF] = useState(VACIO);
  const [loading, setLoading] = useState(false);
  const codigoEstado = useCodigoLibre(f.codigo, producto?.id);
  const barrasEstado = useCodigoLibre(f.codigo_barras || '', producto?.id);

  useEffect(() => {
    if (open) setF(producto ? { ...VACIO, ...producto, codigo_barras: producto.codigo_barras || '', aplica_iva: !!producto.aplica_iva } : VACIO);
  }, [open, producto]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const margen = Number(f.costo) > 0 && Number(f.precio) > 0 ? ((Number(f.precio) - Number(f.costo)) / Number(f.costo)) * 100 : null;
  const bloqueado = codigoEstado?.disponible === false || barrasEstado?.disponible === false;

  const guardar = async () => {
    setLoading(true);
    try {
      const saved = producto ? await api.put(`/productos/${producto.id}`, f) : await api.post('/productos', f);
      toast.success(producto ? 'Producto actualizado' : `Producto registrado con código ${saved.codigo}`);
      onSaved?.(saved);
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };

  const msgCodigo = (est) => (est?.disponible === false ? `Ya registrado en: ${est.producto.nombre} (${est.producto.codigo})` : null);

  return (
    <Modal open={open} onClose={onClose} title={producto ? `Editar ${producto.codigo}` : 'Nuevo producto'} icon={PackagePlus} size="lg"
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={loading} disabled={bloqueado} onClick={guardar}>Guardar producto</Button></>}>
      <div className="grid grid-3">
        <Field label="Tipo">
          <div className="seg">
            <button className={f.tipo === 'PRODUCTO' ? 'active' : ''} onClick={() => setF({ ...f, tipo: 'PRODUCTO' })}>Producto</button>
            <button className={f.tipo === 'SERVICIO' ? 'active' : ''} onClick={() => setF({ ...f, tipo: 'SERVICIO' })}>Servicio</button>
          </div>
        </Field>
        <Field label="Código interno" hint={!producto ? 'Vacío = se genera automático (PRO000001)' : ''} error={msgCodigo(codigoEstado)} ok={f.codigo && codigoEstado?.disponible ? 'Código disponible' : null}>
          <input className={`input mono ${codigoEstado?.disponible === false ? 'invalid' : ''}`} value={f.codigo} onChange={set('codigo')} placeholder="Automático" />
        </Field>
        <Field label="Código de barras" error={msgCodigo(barrasEstado)} ok={f.codigo_barras && barrasEstado?.disponible ? 'Disponible' : null}>
          <div className="input-icon"><ScanBarcode size={16} /><input className={`input mono ${barrasEstado?.disponible === false ? 'invalid' : ''}`} value={f.codigo_barras} onChange={set('codigo_barras')} placeholder="Escanee o escriba" /></div>
        </Field>

        <Field label="Nombre / descripción comercial *" className="span-2">
          <input className="input" value={f.nombre} onChange={set('nombre')} placeholder="Ej. Mica vidrio templado 9D Samsung A22" />
        </Field>
        <Field label="Modelo compatible">
          <input className="input" value={f.modelo_compatible || ''} onChange={set('modelo_compatible')} placeholder="Ej. A22 5G" />
        </Field>

        <Field label="Categoría">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <select className="select" value={f.categoria_id || ''} onChange={set('categoria_id')}>
              <option value="">— Seleccione —</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <button className="btn btn-outline btn-icon" title="Nueva categoría" onClick={() => onCatalogo('categorias')}><Plus size={16} /></button>
          </div>
        </Field>
        <Field label="Marca">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <select className="select" value={f.marca_id || ''} onChange={set('marca_id')}>
              <option value="">— Seleccione —</option>
              {marcas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <button className="btn btn-outline btn-icon" title="Nueva marca" onClick={() => onCatalogo('marcas')}><Plus size={16} /></button>
          </div>
        </Field>
        <Field label="Ubicación en local">
          <input className="input" value={f.ubicacion || ''} onChange={set('ubicacion')} placeholder="Ej. Vitrina 2" />
        </Field>

        <Field label="Costo de compra ($)">
          <input className="input" type="number" step="0.01" min="0" value={f.costo} onChange={set('costo')} />
        </Field>
        <Field label="Precio de venta PVP ($) *" hint={f.aplica_iva ? 'Incluye IVA' : 'Sin IVA (tarifa 0%)'}>
          <input className="input" type="number" step="0.01" min="0" value={f.precio} onChange={set('precio')} />
        </Field>
        <Field label="Precio por mayor ($)" hint={margen !== null ? `Margen: ${margen.toFixed(0)}% · Ganancia ${money(f.precio - f.costo)}` : ''}>
          <input className="input" type="number" step="0.01" min="0" value={f.precio_mayor} onChange={set('precio_mayor')} />
        </Field>

        {f.tipo === 'PRODUCTO' && (
          <>
            {!producto && (
              <Field label="Stock inicial">
                <input className="input" type="number" min="0" value={f.stock} onChange={set('stock')} />
              </Field>
            )}
            <Field label="Stock mínimo" hint="Avisa cuando quede poco">
              <input className="input" type="number" min="0" value={f.stock_min} onChange={set('stock_min')} />
            </Field>
          </>
        )}
        <label className="checkbox" style={{ alignSelf: 'end', paddingBottom: 10 }}>
          <input type="checkbox" checked={f.aplica_iva} onChange={set('aplica_iva')} /> Grava IVA
        </label>
        <Field label="Descripción / notas" className="span-all">
          <textarea className="textarea" rows={2} value={f.descripcion || ''} onChange={set('descripcion')} />
        </Field>
        {producto && <div className="alert info small span-all">Para cambiar el stock use “Movimiento de inventario” (queda registrado en el kardex).</div>}
      </div>
    </Modal>
  );
}
