import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api/http';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [cargando, setCargando] = useState(!!getToken());

  useEffect(() => {
    if (getToken()) {
      api.get('/auth/me').then(setUser).catch(() => setToken(null)).finally(() => setCargando(false));
    }
    const onLogout = () => setUser(null);
    window.addEventListener('galaxias:logout', onLogout);
    return () => window.removeEventListener('galaxias:logout', onLogout);
  }, []);

  const login = async (usuario, password) => {
    const { token, user } = await api.post('/auth/login', { usuario, password });
    setToken(token);
    setUser(user);
  };
  const logout = () => {
    setToken(null);
    setUser(null);
  };
  const can = (...roles) => !!user && (roles.length === 0 || roles.includes(user.rol));

  return <AuthContext.Provider value={{ user, cargando, login, logout, can }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
