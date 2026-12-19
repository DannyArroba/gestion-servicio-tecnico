// Componentes de interfaz reutilizables en todos los módulos.
import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Inbox, Search } from 'lucide-react';

export function PageHeader({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="page-header">
      {Icon && (
        <div className="icon">
          <Icon size={26} />
        </div>
      )}
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export function Card({ title, icon: Icon, right, children, footer, className = '', bodyClass = 'card-body' }) {
  return (
    <div className={`card ${className}`}>
      {(title || right) && (
        <div className="card-header">
          {title && (
            <h3>
              {Icon && <Icon size={18} />} {title}
            </h3>
          )}
          {right && <div className="right">{right}</div>}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
      {footer && <div className="card-footer">{footer}</div>}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = 'tone-blue' }) {
  return (
    <div className="card stat">
      <div className={`stat-icon ${tone}`}>
        <Icon size={22} />
      </div>
      <div style={{ minWidth: 0 }}>
        <small>{label}</small>
        <strong>{value}</strong>
        {sub && <span className="sub">{sub}</span>}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, icon: Icon, size = '', children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true">
        <div className="modal-header">
          {Icon && <Icon size={20} color="var(--primary)" />}
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-icon close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/** Contenido que solo aparece al imprimir (ticket, factura, orden). */
export function PrintArea({ children }) {
  return createPortal(<div className="print-portal">{children}</div>, document.body);
}

export function Field({ label, hint, error, ok, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {error ? <span className="err">{error}</span> : ok ? <span className="ok">{ok}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Badge({ tone = 'tone-gray', children, dot }) {
  return (
    <span className={`badge ${tone}`}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

export function Loader({ text = 'Cargando...' }) {
  return (
    <div className="loader">
      <Loader2 className="spin" size={26} />
      <span className="small">{text}</span>
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, text = 'No hay registros', children }) {
  return (
    <div className="empty">
      <Icon size={40} />
      <div>{text}</div>
      {children}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Buscar...', autoFocus, onKeyDown, inputRef }) {
  return (
    <div className="input-icon" style={{ flex: 1, minWidth: 200 }}>
      <Search size={16} />
      <input ref={inputRef} className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} onKeyDown={onKeyDown} />
    </div>
  );
}

export function Button({ loading, children, icon: Icon, className = 'btn-primary', ...props }) {
  return (
    <button className={`btn ${className}`} disabled={loading || props.disabled} {...props}>
      {loading ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
}

/** Hook para cargar datos de la API con estado de carga y recarga. */
export function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => {
    setLoading(true);
    return fn()
      .then((d) => {
        setData(d);
        setError(null);
        return d;
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { data, loading, error, reload: load, setData };
}

/** Retrasa un valor (útil para búsquedas mientras se escribe). */
export function useDebounce(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
