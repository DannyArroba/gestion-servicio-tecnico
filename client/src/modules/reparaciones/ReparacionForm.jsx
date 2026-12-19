import { useEffect, useRef, useState } from 'react';
import { User, Smartphone, UploadCloud, Save, X, ClipboardList } from 'lucide-react';
import { api } from '../../api/http';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { Modal, Field, Button, useFetch } from '../../components/ui';
import { FORMAS_PAGO, money } from '../../utils/format';
import ClienteSelector from '../clientes/ClienteSelector';

const MARCAS = ['Samsung', 'Apple', 'Xiaomi', 'Motorola', 'Huawei', 'Honor', 'Oppo', 'Realme', 'Tecno', 'Infinix', 'ZTE', 'Nokia', 'Otra'];
const ESTADO_FISICO = ['Bueno', 'Rayones leves', 'Pantalla rota', 'Tapa rota', 'Golpeado', 'Mojado', 'No enciende'];
const VACIO = {
  tipo_equipo: 'CELULAR', marca: '', modelo: '', imei: '', color: '', clave_patron: '', estado_fisico: '', bateria: '', accesorios: '', sim_memoria: '',
  falla: '', diagnostico: '', observaciones: '', costo_estimado: '', abono: '', forma_pago: 'EFECTIVO', garantia_dias: 30, tecnico_id: '', fecha_estimada: '',
};

/** Recepción de equipo (nueva orden) o edición de una orden existente. */
export default function ReparacionForm({ open, onClose, reparacion, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState(VACIO);
  const [cliente, setCliente] = useState(null);
  const [foto, setFoto] = useState(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef();
  const tecnicos = useFetch(() => api.get('/usuarios/tecnicos'), []);

  useEffect(() => {
    if (!open) return;
    if (reparacion) {
      setF({ ...VACIO, ...Object.fromEntries(Object.entries(reparacion).map(([k, v]) => [k, v ?? ''])) });
      setCliente({ id: reparacion.cliente_id, nombre: reparacion.cliente, identificacion: reparacion.identificacion, telefono: reparacion.cliente_telefono });
    } else {
      setF({ ...VACIO, tecnico_id: user.rol === 'TECNICO' ? user.id : '' });
      setCliente(null);
    }
    setFoto(null);
  }, [open, reparacion, user]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const guardar = async () => {
    if (!cliente) return toast.error('Seleccione o registre el cliente');
    setLoading(true);
    try {
      let rep = reparacion
        ? await api.put(`/reparaciones/${reparacion.id}`, { ...f, cliente_id: cliente.id })
        : await api.post('/reparaciones', { ...f, cliente_id: cliente.id });
      if (foto) {
        const fd = new FormData();
        fd.append('foto', foto);
        rep = await api.upload(`/reparaciones/${rep.id}/foto`, fd);
      }
      toast.success(reparacion ? 'Orden actualizada' : `Orden ${rep.codigo} registrada`);
      onSaved?.(rep);
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="xl" icon={ClipboardList}
      title={reparacion ? `Editar orden ${reparacion.codigo}` : 'Registro de Cliente y Equipo'}
      footer={<><button className="btn btn-outline" onClick={onClose}><X size={16} /> Cancelar</button><Button icon={Save} loading={loading} onClick={guardar}>Guardar registro</Button></>}>
      <div className="grid grid-3">
        <div className="span-2 stack" style={{ gap: 16 }}>
          <div className="form-section"><User size={18} /> Datos del cliente</div>
          {reparacion ? <div className="small"><b>{cliente?.nombre}</b> · {cliente?.identificacion}</div> : <ClienteSelector value={cliente} onChange={setCliente} permitirConsumidorFinal={false} />}

          <div className="form-section"><Smartphone size={18} /> Datos del equipo</div>
          <div className="grid grid-3">
            <Field label="Tipo de equipo">
              <select className="select" value={f.tipo_equipo} onChange={set('tipo_equipo')}>
                {['CELULAR', 'TABLET', 'SMARTWATCH', 'LAPTOP', 'CONSOLA', 'OTRO'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
            <Field label="Marca *">
              <input className="input" list="marcas-eq" value={f.marca} onChange={set('marca')} placeholder="Selecciona o escribe" />
              <datalist id="marcas-eq">{MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="Modelo *"><input className="input" value={f.modelo} onChange={set('modelo')} placeholder="Ej. Galaxy A54" /></Field>
            <Field label="Serie / IMEI"><input className="input mono" value={f.imei} onChange={set('imei')} placeholder="Ej. 356789104523657" /></Field>
            <Field label="Color"><input className="input" value={f.color} onChange={set('color')} placeholder="Ej. Negro" /></Field>
            <Field label="Clave / Patrón" hint="Para pruebas del técnico"><input className="input" value={f.clave_patron} onChange={set('clave_patron')} placeholder="Ej. 1234 o patrón L" /></Field>
            <Field label="Estado físico">
              <input className="input" list="estado-fis" value={f.estado_fisico} onChange={set('estado_fisico')} placeholder="Selecciona o escribe" />
              <datalist id="estado-fis">{ESTADO_FISICO.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="Batería">
              <select className="select" value={f.bateria} onChange={set('bateria')}>
                <option value="">—</option><option>Con batería</option><option>Sin batería</option><option>Batería inflada</option>
              </select>
            </Field>
            <Field label="SIM / Memoria"><input className="input" value={f.sim_memoria} onChange={set('sim_memoria')} placeholder="Ej. Chip Claro, SD 32GB" /></Field>
            <Field label="Accesorios incluidos" className="span-2"><input className="input" value={f.accesorios} onChange={set('accesorios')} placeholder="Ej. Cargador, caja, audífonos, forro" /></Field>
            <Field label="Técnico responsable">
              <select className="select" value={f.tecnico_id || ''} onChange={set('tecnico_id')}>
                <option value="">— Sin asignar —</option>
                {tecnicos.data?.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
            </Field>
          </div>
        </div>

        <div className="stack" style={{ gap: 16 }}>
          <Field label="Foto del equipo">
            <div className="dropzone" onClick={() => fileRef.current.click()}>
              {foto ? <img src={URL.createObjectURL(foto)} alt="Equipo" /> : reparacion?.foto ? <img src={reparacion.foto} alt="Equipo" /> : (
                <><UploadCloud size={36} /><div className="bold">Arrastra o haz clic para seleccionar</div><div className="small muted">JPG, PNG o WEBP (máx. 5MB)</div></>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={(e) => setFoto(e.target.files[0] || null)} />
          </Field>
          <Field label="Detalle / falla reportada *" hint={`${f.falla.length}/300`}>
            <textarea className="textarea" maxLength={300} rows={4} value={f.falla} onChange={set('falla')} placeholder="Describe la falla o el detalle que reporta el cliente..." />
          </Field>
          {reparacion && <Field label="Diagnóstico técnico"><textarea className="textarea" rows={3} value={f.diagnostico} onChange={set('diagnostico')} /></Field>}
        </div>

        <div className="span-all grid grid-4" style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          <Field label="Costo estimado ($)"><input className="input" type="number" step="0.01" min="0" value={f.costo_estimado} onChange={set('costo_estimado')} /></Field>
          {reparacion ? (
            <Field label="Costo final ($)" hint="Se fija al entregar"><input className="input" type="number" step="0.01" min="0" value={f.costo_final} onChange={set('costo_final')} /></Field>
          ) : (
            <>
              <Field label="Abono inicial ($)" hint={Number(f.costo_estimado) > 0 ? `Saldo: ${money(Number(f.costo_estimado) - Number(f.abono || 0))}` : ''}>
                <input className="input" type="number" step="0.01" min="0" value={f.abono} onChange={set('abono')} />
              </Field>
              {Number(f.abono) > 0 && (
                <Field label="Forma de pago del abono">
                  <select className="select" value={f.forma_pago} onChange={set('forma_pago')}>
                    {Object.entries(FORMAS_PAGO).filter(([k]) => k !== 'CREDITO').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
              )}
            </>
          )}
          <Field label="Entrega estimada"><input className="input" type="date" value={f.fecha_estimada || ''} onChange={set('fecha_estimada')} /></Field>
          <Field label="Garantía (días)"><input className="input" type="number" min="0" value={f.garantia_dias} onChange={set('garantia_dias')} /></Field>
          <Field label="Observaciones internas" className="span-all"><input className="input" value={f.observaciones} onChange={set('observaciones')} /></Field>
        </div>
      </div>
    </Modal>
  );
}
