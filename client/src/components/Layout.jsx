import { Suspense, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Smartphone, Menu, LogOut, KeyRound, Sun, Moon } from 'lucide-react';
import { MODULES } from '../modules/registry';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationsContext';
import { api } from '../api/http';
import { ROLES, fechaHora } from '../utils/format';
import { Loader, Modal, Field, Button } from './ui';
import NotificationsPanel from './NotificationsPanel';

export function ThemeToggle() {
  const { tema, alternar } = useTheme();
  return (
    <button className="icon-btn theme-toggle" onClick={alternar} title={tema === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} aria-label="Cambiar tema">
      <Sun size={18} className="sun" />
      <Moon size={18} className="moon" />
    </button>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const notif = useNotifications();
  const [open, setOpen] = useState(false);
  const [pwd, setPwd] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const navRef = useRef(null);
  const [indicador, setIndicador] = useState(null);
  const visibles = MODULES.filter((m) => m.roles.includes(user.rol));
  const actual = MODULES.find((m) => (m.path === '/' ? location.pathname === '/' : location.pathname.startsWith(m.path)));
  const moduloKey = location.pathname.split('/')[1] || 'inicio';

  useEffect(() => setOpen(false), [location.pathname]);

  // Mueve la pastilla del menú hasta la opción activa
  useLayoutEffect(() => {
    const medir = () => {
      const el = navRef.current?.querySelector('.nav-link.active');
      setIndicador(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [moduloKey]);

  const secciones = [...new Set(visibles.map((m) => m.section))];

  return (
    <div className="app">
      <div key={moduloKey} className="route-progress" />

      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="logo">
            <Smartphone size={21} />
          </div>
          <div>
            <b>GALAXIAS T.J.I</b>
            <small>Servicio Técnico de Celulares</small>
          </div>
        </div>
        <nav ref={navRef}>
          {indicador && <div className="nav-indicator" style={{ top: indicador.top, height: indicador.height }} />}
          {secciones.map((s) => (
            <div key={s}>
              <div className="nav-section">{s}</div>
              {visibles
                .filter((m) => m.section === s)
                .map((m) => {
                  const c = notif.contadores?.[m.path] || 0;
                  const urgente = notif.items.some((i) => i.nivel === 'danger' && i.link.startsWith(m.path));
                  return (
                    <NavLink key={m.path} to={m.path} end={m.path === '/'} className="nav-link">
                      <m.icon size={18} />
                      {m.label}
                      {c > 0 && <span className={`badge-count ${urgente ? '' : 'warn'}`}>{c}</span>}
                    </NavLink>
                  );
                })}
            </div>
          ))}
        </nav>
        {user.rol !== 'TECNICO' && notif.caja && (
          <button
            className="sidebar-help cursor-pointer text-left text-inherit transition hover:bg-white/[.06]"
            onClick={() => navigate('/caja')}
            title="Ir a Caja"
          >
            <span className={`status-dot ${notif.caja.abierta ? 'on' : 'off'}`} />
            <div className="min-w-0">
              <b>Caja {notif.caja.abierta ? 'abierta' : 'cerrada'}</b>
              <span className="text-[11.5px] text-[var(--sidebar-muted)]">
                {notif.caja.abierta ? `Desde ${fechaHora(notif.caja.desde)}` : 'Toca aquí para abrirla'}
              </span>
            </div>
          </button>
        )}
      </aside>
      <div className={`backdrop ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon menu-toggle" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Menu size={22} />
          </button>
          <div key={moduloKey} className="min-w-0" style={{ animation: 'rise .4s cubic-bezier(.22,1,.36,1)' }}>
            <div className="crumb">{actual?.section || 'Galaxias'}</div>
            <h1 className="truncate">{actual?.label || 'Galaxias T.J.I'}</h1>
          </div>
          <div className="spacer" />
          <ThemeToggle />
          <NotificationsPanel />
          <div className="topbar-sep" />
          <div className="user">
            <div className="avatar">{user.nombre[0]}</div>
            <div className="user-info">
              <b>{user.nombre}</b>
              <small>{ROLES[user.rol]}</small>
            </div>
            <button className="btn btn-ghost btn-icon" title="Cambiar contraseña" onClick={() => setPwd(true)}>
              <KeyRound size={18} />
            </button>
            <button
              className="btn btn-ghost btn-icon hover:!text-[var(--danger)]"
              title="Cerrar sesión"
              onClick={() => {
                logout();
                navigate('/');
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="content">
          <Suspense fallback={<Loader />}>
            <div key={moduloKey} className="page-anim">
              <Outlet />
            </div>
          </Suspense>
        </main>
        <footer className="footer">
          <span>© {new Date().getFullYear()} Galaxias T.J.I - Sistema de Gestión de Servicio Técnico</span>
          <span>Versión 1.1.0</span>
        </footer>
      </div>
      <CambiarPassword open={pwd} onClose={() => setPwd(false)} />
    </div>
  );
}

function CambiarPassword({ open, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ actual: '', nueva: '', repetir: '' });
  const [loading, setLoading] = useState(false);
  const guardar = async () => {
    if (f.nueva !== f.repetir) return toast.error('Las contraseñas nuevas no coinciden');
    setLoading(true);
    try {
      await api.post('/auth/cambiar-password', f);
      toast.success('Contraseña actualizada');
      setF({ actual: '', nueva: '', repetir: '' });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Cambiar mi contraseña" icon={KeyRound}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><Button loading={loading} onClick={guardar}>Guardar</Button></>}>
      <div className="stack">
        <Field label="Contraseña actual"><input type="password" className="input" value={f.actual} onChange={(e) => setF({ ...f, actual: e.target.value })} /></Field>
        <Field label="Nueva contraseña" hint="Mínimo 6 caracteres"><input type="password" className="input" value={f.nueva} onChange={(e) => setF({ ...f, nueva: e.target.value })} /></Field>
        <Field label="Repetir nueva contraseña"><input type="password" className="input" value={f.repetir} onChange={(e) => setF({ ...f, repetir: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
