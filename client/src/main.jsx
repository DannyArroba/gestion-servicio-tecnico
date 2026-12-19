import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles/global.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';
import Layout from './components/Layout';
import LoginPage from './modules/auth/LoginPage';
import { MODULES } from './modules/registry';
import { Loader } from './components/ui';

function App() {
  const { user, cargando } = useAuth();
  if (cargando) return <Loader text="Iniciando..." />;
  if (!user) return <LoginPage />;
  return (
    <NotificationsProvider key={user.id}>
      <Routes>
        <Route element={<Layout />}>
          {MODULES.filter((m) => m.roles.includes(user.rol)).map((m) => (
            <Route key={m.path} path={m.path === '/' ? undefined : `${m.path}/*`} index={m.path === '/'} element={<m.component />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </NotificationsProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>
);
