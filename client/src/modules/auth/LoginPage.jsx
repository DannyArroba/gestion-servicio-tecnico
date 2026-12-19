import { useState } from 'react';
import { Smartphone, Wrench, Package, Receipt, Wallet, LogIn, User, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Field } from '../../components/ui';
import { ThemeToggle } from '../../components/Layout';
import { playSound } from '../../utils/sound';

export default function LoginPage() {
  const { login } = useAuth();
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(usuario, password);
      playSound('success');
    } catch (err) {
      setError(err.message);
      playSound('error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login">
      <div className="theme-corner"><ThemeToggle /></div>
      <div className="login-hero">
        <div className="row">
          <div className="sidebar-brand" style={{ padding: 0, border: 0 }}>
            <div className="logo"><Smartphone size={22} /></div>
            <div><b>GALAXIAS T.J.I</b><small>Servicio Técnico de Celulares</small></div>
          </div>
        </div>
        <div>
          <h1>Todo tu local,<br />en un solo lugar.</h1>
          <ul style={{ marginTop: 28 }}>
            <li><Wrench size={18} color="#60a5fa" /> Órdenes de servicio técnico con seguimiento</li>
            <li><Package size={18} color="#60a5fa" /> Inventario de repuestos, forros y accesorios</li>
            <li><Receipt size={18} color="#60a5fa" /> Facturación electrónica, notas de venta y entrega</li>
            <li><Wallet size={18} color="#60a5fa" /> Caja, recargas y reportes de ventas</li>
          </ul>
        </div>
        <small style={{ color: '#64748b' }}>© {new Date().getFullYear()} Galaxias T.J.I</small>
      </div>
      <div className="login-form">
        <form className="card" onSubmit={submit}>
          <div className="card-body stack" style={{ gap: 16, padding: 28 }}>
            <div>
              <h2 style={{ fontSize: 22 }}>Iniciar sesión</h2>
              <p className="muted" style={{ margin: '4px 0 0' }}>Ingresa con tu usuario del sistema</p>
            </div>
            <Field label="Usuario">
              <div className="input-icon"><User size={16} /><input className="input" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoFocus autoComplete="username" /></div>
            </Field>
            <Field label="Contraseña">
              <div className="input-icon"><Lock size={16} /><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
            </Field>
            {error && <div className="alert error">{error}</div>}
            <Button type="submit" loading={loading} icon={LogIn} className="btn-primary btn-lg btn-block">Ingresar</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
