// Alertas del local (inventario, taller, caja). Se consultan al servidor cada cierto tiempo;
// cuando aparece una alerta nueva suena una campanita y se muestra un aviso.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api/http';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { playSound } from '../utils/sound';

const INTERVALO = 45_000;
const NotificationsContext = createContext(null);

const leerSet = (k) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(k) || '[]'));
  } catch {
    return new Set();
  }
};

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [data, setData] = useState({ items: [], contadores: {}, caja: null });
  const [leidas, setLeidas] = useState(() => leerSet(`galaxias_leidas_${user.id}`));
  const [nuevas, setNuevas] = useState(0); // para animar la campana
  const vistas = useRef(null); // ids ya conocidos en esta sesión

  const guardarLeidas = useCallback(
    (set) => {
      localStorage.setItem(`galaxias_leidas_${user.id}`, JSON.stringify([...set]));
      setLeidas(new Set(set));
    },
    [user.id]
  );

  const enCurso = useRef(false);
  const cargar = useCallback(async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    let d;
    try {
      d = await api.get('/notificaciones');
    } catch {
      return; // sin conexión: se reintenta en el próximo ciclo
    } finally {
      enCurso.current = false;
    }
    setData(d);
    const ids = d.items.map((i) => i.id);

    // Olvida las leídas que ya se resolvieron (así, si vuelve a pasar, se avisa otra vez)
    setLeidas((prev) => {
      const limpio = new Set([...prev].filter((id) => ids.includes(id)));
      if (limpio.size !== prev.size) localStorage.setItem(`galaxias_leidas_${user.id}`, JSON.stringify([...limpio]));
      return limpio.size !== prev.size ? limpio : prev;
    });

    if (vistas.current === null) {
      // Primera carga: solo un aviso si hay algo urgente sin leer
      vistas.current = new Set(ids);
      const leidasAhora = leerSet(`galaxias_leidas_${user.id}`);
      const urgentes = d.items.filter((i) => i.nivel === 'danger' && !leidasAhora.has(i.id));
      if (urgentes.length) {
        setNuevas((n) => n + 1);
        toast.warning(urgentes.length === 1 ? urgentes[0].mensaje : `Tienes ${urgentes.length} alertas urgentes por revisar.`, {
          title: urgentes.length === 1 ? urgentes[0].titulo : 'Alertas del local',
          sound: 'notify',
        });
      }
      return;
    }

    const recien = d.items.filter((i) => !vistas.current.has(i.id));
    ids.forEach((id) => vistas.current.add(id));
    if (recien.length) {
      setNuevas((n) => n + 1);
      const tipo = recien.some((i) => i.nivel === 'danger') ? 'error' : recien[0].nivel === 'success' ? 'success' : 'warning';
      toast[tipo](recien.length === 1 ? recien[0].mensaje : `${recien.length} alertas nuevas en el local.`, {
        title: recien.length === 1 ? recien[0].titulo : 'Nuevas alertas',
        sound: 'notify',
      });
    }
  }, [toast, user.id]);

  // Consulta periódica + al volver a la ventana
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, INTERVALO);
    const onFocus = () => document.visibilityState === 'visible' && cargar();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [cargar]);

  // Al cambiar de módulo (después de vender, reparar, etc.) se refresca enseguida
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    const t = setTimeout(cargar, 600);
    return () => clearTimeout(t);
  }, [location.pathname, cargar]);

  const value = useMemo(() => {
    const noLeidas = data.items.filter((i) => !leidas.has(i.id));
    return {
      ...data,
      noLeidas: noLeidas.length,
      esNoLeida: (id) => !leidas.has(id),
      nuevas,
      recargar: cargar,
      marcarLeida: (id) => guardarLeidas(new Set([...leidas, id])),
      marcarTodas: () => {
        guardarLeidas(new Set(data.items.map((i) => i.id)));
        playSound('tick');
      },
    };
  }, [data, leidas, nuevas, cargar, guardarLeidas]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
