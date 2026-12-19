// Franja del dashboard con lo que hay que atender hoy: inventario, taller y caja.
import { Link } from 'react-router-dom';
import { Package, Wrench, Wallet, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useNotifications } from '../../context/NotificationsContext';
import { useAuth } from '../../context/AuthContext';

const GRUPOS = [
  { id: 'inventario', label: 'Inventario', icon: Package, link: '/inventario?stock=bajo', ok: 'Stock en orden' },
  { id: 'taller', label: 'Taller', icon: Wrench, link: '/reparaciones', ok: 'Sin pendientes en el taller' },
  { id: 'caja', label: 'Caja', icon: Wallet, link: '/caja', ok: 'Caja al día' },
];

const ACENTO = {
  danger: 'from-red-500/70',
  warning: 'from-amber-500/70',
  success: 'from-emerald-500/70',
  info: 'from-blue-500/70',
};
const TONO = { danger: 'tone-red', warning: 'tone-orange', success: 'tone-green', info: 'tone-blue' };
const PESO = { danger: 0, warning: 1, success: 2, info: 3 };

export default function AlertasResumen() {
  const { items } = useNotifications();
  const { user } = useAuth();
  const grupos = GRUPOS.filter((g) => g.id !== 'caja' || user.rol !== 'TECNICO');

  return (
    <div className={`mb-5 grid gap-4 ${grupos.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      {grupos.map((g, idx) => {
        const lista = items.filter((i) => i.categoria === g.id);
        const peor = lista.reduce((a, i) => (a && PESO[a] <= PESO[i.nivel] ? a : i.nivel), null);
        const Icon = g.icon;
        return (
          <Link
            key={g.id}
            to={lista[0]?.link || g.link}
            className="card group relative flex items-center gap-3.5 overflow-hidden p-4 !text-fg transition hover:-translate-y-0.5 hover:border-line-strong"
            style={{ animation: `rise .55s cubic-bezier(.22,1,.36,1) ${idx * 60}ms both` }}
          >
            {/* Acento lateral según la gravedad */}
            <span className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${peor ? ACENTO[peor] : 'from-emerald-500/50'} to-transparent`} />
            <div className={`grid size-11 shrink-0 place-items-center rounded-xl ${peor ? TONO[peor] : 'tone-green'}`}>
              {lista.length ? <Icon size={20} /> : <CheckCircle2 size={20} />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">{g.label}</span>
                {lista.length > 0 && (
                  <span className={`rounded-full px-2 text-[11px] font-bold leading-[18px] ${TONO[peor]}`}>
                    {lista.length} {lista.length === 1 ? 'alerta' : 'alertas'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate text-[13px] font-medium">
                {lista.length ? lista[0].titulo : g.ok}
              </div>
              <div className="truncate text-xs text-muted">
                {lista.length ? lista[0].mensaje : 'Nada que atender por ahora'}
              </div>
            </div>
            <ChevronRight size={18} className="shrink-0 text-muted transition group-hover:translate-x-1 group-hover:text-brand" />
          </Link>
        );
      })}
    </div>
  );
}
