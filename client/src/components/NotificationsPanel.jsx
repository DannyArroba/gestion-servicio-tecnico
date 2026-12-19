// Campana de la barra superior con el panel de alertas del local.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, BellRing, PackageX, PackageMinus, Wrench, Clock, CheckCircle2, Truck, Wallet, Volume2, VolumeX, CheckCheck, PartyPopper,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext';
import { playSound, sonidoActivo, setSonidoActivo } from '../utils/sound';

const TABS = [
  { id: 'todas', label: 'Todas' },
  { id: 'inventario', label: 'Inventario' },
  { id: 'taller', label: 'Taller' },
  { id: 'caja', label: 'Caja' },
];

const ICONO = (i) =>
  i.id.startsWith('agotado') ? PackageX
  : i.id.startsWith('stock') ? PackageMinus
  : i.id.startsWith('listo') ? CheckCircle2
  : i.id.startsWith('sin-retirar') ? Clock
  : i.id.startsWith('atrasada') ? Clock
  : i.id.startsWith('repuesto') ? Truck
  : i.categoria === 'caja' ? Wallet
  : Wrench;

const TONO = { danger: 'tone-red', warning: 'tone-orange', success: 'tone-green', info: 'tone-blue' };

function hace(fecha) {
  if (!fecha) return '';
  const min = Math.round((Date.now() - new Date(String(fecha).replace(' ', 'T')).getTime()) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export default function NotificationsPanel() {
  const n = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('todas');
  const [sonido, setSonido] = useState(sonidoActivo);
  const [ringing, setRinging] = useState(false);
  const ref = useRef(null);

  // La campana se mueve cuando llega algo nuevo
  useEffect(() => {
    if (!n.nuevas) return;
    setRinging(true);
    const t = setTimeout(() => setRinging(false), 1100);
    return () => clearTimeout(t);
  }, [n.nuevas]);

  // Cerrar al hacer clic fuera o con Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const lista = n.items.filter((i) => tab === 'todas' || i.categoria === tab);
  const cuenta = (c) => n.items.filter((i) => (c === 'todas' || i.categoria === c) && n.esNoLeida(i.id)).length;

  const abrir = (i) => {
    n.marcarLeida(i.id);
    setOpen(false);
    navigate(i.link);
  };

  const toggleSonido = () => {
    setSonidoActivo(!sonido);
    setSonido(!sonido);
    if (!sonido) playSound('notify', { force: true });
  };

  return (
    <div className="relative" ref={ref}>
      <button
        className={`icon-btn ${ringing ? 'ringing' : ''} ${open ? '!text-brand !border-brand' : ''}`}
        onClick={() => { setOpen((o) => !o); playSound('tick'); }}
        title="Notificaciones"
        aria-label="Notificaciones"
      >
        {n.noLeidas ? <BellRing size={18} /> : <Bell size={18} />}
        {n.noLeidas > 0 && <span className="count">{n.noLeidas > 99 ? '99+' : n.noLeidas}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notificaciones">
          {/* Cabecera */}
          <div className="flex items-center gap-3 px-4 pt-4 pb-3">
            <div>
              <div className="text-[15px] font-bold">Notificaciones</div>
              <div className="text-xs text-muted">
                {n.noLeidas ? `${n.noLeidas} sin leer` : 'Todo al día'}
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={toggleSonido}
                className="grid size-8 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted transition hover:bg-surface-3 hover:text-fg"
                title={sonido ? 'Silenciar sonidos' : 'Activar sonidos'}
              >
                {sonido ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              {n.noLeidas > 0 && (
                <button
                  onClick={n.marcarTodas}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-2 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft"
                >
                  <CheckCheck size={14} /> Marcar leídas
                </button>
              )}
            </div>
          </div>

          {/* Pestañas */}
          <div className="flex gap-1 px-3 pb-2">
            {TABS.map((t) => {
              const c = cuenta(t.id);
              const activa = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-[12.5px] font-semibold transition
                    ${activa ? 'bg-brand-soft text-brand' : 'bg-transparent text-muted hover:bg-surface-3 hover:text-fg'}`}
                >
                  {t.label}
                  {c > 0 && (
                    <span className={`rounded-full px-1.5 text-[10.5px] leading-[17px] ${activa ? 'bg-brand text-white' : 'bg-surface-3 text-muted'}`}>{c}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" />

          {/* Lista */}
          <div className="max-h-[min(440px,60vh)] overflow-y-auto py-1">
            {lista.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <div className="tone-green grid size-12 place-items-center rounded-2xl"><PartyPopper size={22} /></div>
                <div className="font-semibold">Sin pendientes</div>
                <div className="text-xs text-muted">No hay alertas en esta sección. Buen trabajo.</div>
              </div>
            ) : (
              lista.map((i, idx) => {
                const Icon = ICONO(i);
                return (
                  <div
                    key={i.id}
                    className={`notif-item ${n.esNoLeida(i.id) ? 'unread' : ''}`}
                    style={{ animation: `rise .35s cubic-bezier(.22,1,.36,1) ${Math.min(idx, 8) * 30}ms both` }}
                    onClick={() => abrir(i)}
                  >
                    <div className={`notif-icon ${TONO[i.nivel]}`}><Icon size={17} /></div>
                    <div className="min-w-0 flex-1 pr-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[13px] font-semibold">{i.titulo}</span>
                        <span className="ml-auto shrink-0 text-[11px] text-muted">{hace(i.fecha)}</span>
                      </div>
                      <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{i.mensaje}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="h-px bg-line" />
          <div className="flex items-center justify-between bg-surface-2 px-4 py-2.5 text-[11.5px] text-muted">
            <span>Se actualiza automáticamente</span>
            <button onClick={n.recargar} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-brand hover:underline">Actualizar ahora</button>
          </div>
        </div>
      )}
    </div>
  );
}
