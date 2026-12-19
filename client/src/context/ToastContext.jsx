import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { playSound } from '../utils/sound';

const ToastContext = createContext(null);
const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info, warning: AlertTriangle };
const TITULOS = { success: 'Listo', error: 'Algo salió mal', info: 'Aviso', warning: 'Atención' };
const DURACION = { success: 3500, info: 4500, warning: 6000, error: 6500 };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const cerrar = useCallback((id) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 300);
  }, []);

  const push = useCallback(
    (type, msg, opts = {}) => {
      const id = Math.random();
      const ms = opts.duration || DURACION[type];
      setToasts((t) => [...t.slice(-4), { id, type, msg, title: opts.title, ms }]);
      if (opts.sound !== false) playSound(opts.sound || type);
      setTimeout(() => cerrar(id), ms);
    },
    [cerrar]
  );

  const toast = useMemo(
    () => ({
      success: (m, o) => push('success', m, o),
      error: (m, o) => push('error', m instanceof Error ? m.message : m, o),
      info: (m, o) => push('info', m, o),
      warning: (m, o) => push('warning', m, o),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.type];
          return (
            <div key={t.id} className={`toast ${t.type} ${t.leaving ? 'leaving' : ''}`} role="status">
              <div className="t-icon"><Icon size={16} /></div>
              <div className="min-w-0 flex-1">
                <div className="t-title">{t.title || TITULOS[t.type]}</div>
                <div className="t-msg">{t.msg}</div>
              </div>
              <button className="bg-transparent border-0 p-0.5 text-muted hover:text-fg transition-colors cursor-pointer" onClick={() => cerrar(t.id)} aria-label="Cerrar">
                <X size={15} />
              </button>
              <span className="t-bar" style={{ animationDuration: `${t.ms}ms` }} />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
