import { useEffect, useRef, useState } from 'react';
import { UserPlus, User, X, Search } from 'lucide-react';
import { api } from '../../api/http';
import { useDebounce } from '../../components/ui';
import ClienteForm from './ClienteForm';

/**
 * Buscador de clientes por cédula, RUC, nombre o teléfono, con opción de
 * registrar uno nuevo sin salir de la pantalla. Usado en ventas y reparaciones.
 */
export default function ClienteSelector({ value, onChange, permitirConsumidorFinal = true }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const dq = useDebounce(q, 250);
  const ref = useRef();

  useEffect(() => {
    if (!dq) return setRes([]);
    api.get(`/clientes?q=${encodeURIComponent(dq)}`).then((r) => setRes(r.filter((c) => permitirConsumidorFinal || c.tipo_identificacion !== '07').slice(0, 8)));
  }, [dq, permitirConsumidorFinal]);

  useEffect(() => {
    const cerrar = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, []);

  const elegir = (c) => {
    onChange(c);
    setQ('');
    setAbierto(false);
  };

  if (value) {
    return (
      <div className="row" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', flexWrap: 'nowrap' }}>
        <div className="avatar" style={{ width: 32, height: 32 }}><User size={16} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="bold small">{value.nombre}</div>
          <div className="muted small">{value.identificacion}{value.telefono ? ` · ${value.telefono}` : ''}{value.email ? ` · ${value.email}` : ''}</div>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => onChange(null)} title="Cambiar cliente"><X size={16} /></button>
      </div>
    );
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div className="input-icon" style={{ flex: 1 }}>
          <Search size={16} />
          <input
            className="input"
            value={q}
            placeholder="Cédula, RUC, nombre o teléfono..."
            onChange={(e) => { setQ(e.target.value); setAbierto(true); }}
            onFocus={() => setAbierto(true)}
            onKeyDown={(e) => e.key === 'Enter' && res[0] && elegir(res[0])}
          />
        </div>
        <button className="btn btn-soft" onClick={() => setNuevo(true)} title="Registrar cliente"><UserPlus size={16} /></button>
      </div>
      {abierto && q && (
        <div className="card" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: 'calc(100% + 4px)', maxHeight: 300, overflowY: 'auto' }}>
          {res.map((c) => (
            <button key={c.id} className="btn btn-ghost btn-block" style={{ justifyContent: 'flex-start', textAlign: 'left', borderRadius: 0 }} onClick={() => elegir(c)}>
              <div>
                <div className="small bold">{c.nombre}</div>
                <div className="small muted">{c.identificacion}{c.telefono ? ` · ${c.telefono}` : ''}</div>
              </div>
            </button>
          ))}
          {res.length === 0 && (
            <div className="card-body small muted">
              No se encontró. <a href="#" onClick={(e) => { e.preventDefault(); setNuevo(true); }}>Registrar nuevo cliente</a>
            </div>
          )}
        </div>
      )}
      <ClienteForm open={nuevo} onClose={() => setNuevo(false)} identificacionInicial={/^\d+$/.test(q) ? q : ''} onSaved={elegir} />
    </div>
  );
}
