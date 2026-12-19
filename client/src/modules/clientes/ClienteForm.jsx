import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api } from '../../api/http';
import { useToast } from '../../context/ToastContext';
import { Modal, Field, Button } from '../../components/ui';
import { TIPOS_ID } from '../../utils/format';

const VACIO = { tipo_identificacion: '05', identificacion: '', nombre: '', telefono: '', email: '', direccion: '', acepta_correos: true, notas: '' };

/** Formulario modal para crear o editar un cliente. */
export default function ClienteForm({ open, onClose, cliente, onSaved, identificacionInicial = '' }) {
  const toast = useToast();
  const [f, setF] = useState(VACIO);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (cliente) setF({ ...VACIO, ...cliente, acepta_correos: !!cliente.acepta_correos });
    else {
      const id = identificacionInicial.trim();
      setF({ ...VACIO, identificacion: id, tipo_identificacion: id.length === 13 ? '04' : '05' });
    }
  }, [open, cliente, identificacionInicial]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const guardar = async () => {
    setLoading(true);
    try {
      const saved = cliente ? await api.put(`/clientes/${cliente.id}`, f) : await api.post('/clientes', f);
      toast.success(cliente ? 'Cliente actualizado' : 'Cliente registrado');
      onSaved?.(saved);
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={cliente ? 'Editar cliente' : 'Nuevo cliente'} icon={UserPlus} size="lg"
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={loading} onClick={guardar}>Guardar cliente</Button></>}>
      <div className="grid grid-3">
        <Field label="Tipo de identificación">
          <select className="select" value={f.tipo_identificacion} onChange={set('tipo_identificacion')}>
            {Object.entries(TIPOS_ID).filter(([k]) => k !== '07').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Identificación *" hint={f.tipo_identificacion === '05' ? '10 dígitos' : f.tipo_identificacion === '04' ? '13 dígitos, termina en 001' : ''}>
          <input className="input" value={f.identificacion} onChange={set('identificacion')} placeholder="Ej. 1712345678" />
        </Field>
        <Field label="Teléfono / WhatsApp">
          <input className="input" value={f.telefono || ''} onChange={set('telefono')} placeholder="Ej. 0991234567" />
        </Field>
        <Field label="Nombre completo / Razón social *" className="span-2">
          <input className="input" value={f.nombre} onChange={set('nombre')} placeholder="Ej. Juan Pérez" />
        </Field>
        <Field label="Correo electrónico" hint="Para enviar facturas y novedades">
          <input className="input" type="email" value={f.email || ''} onChange={set('email')} placeholder="cliente@correo.com" />
        </Field>
        <Field label="Dirección" className="span-2">
          <input className="input" value={f.direccion || ''} onChange={set('direccion')} />
        </Field>
        <Field label="Notas">
          <input className="input" value={f.notas || ''} onChange={set('notas')} />
        </Field>
        <label className="checkbox span-all">
          <input type="checkbox" checked={f.acepta_correos} onChange={set('acepta_correos')} /> Acepta recibir promociones y noticias por correo
        </label>
      </div>
    </Modal>
  );
}
