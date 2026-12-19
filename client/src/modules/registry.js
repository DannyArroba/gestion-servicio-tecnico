// =====================================================================
//  REGISTRO DE MÓDULOS
//  Cada módulo del sistema se declara aquí UNA sola vez. El menú lateral
//  y las rutas se generan automáticamente a partir de esta lista.
//  Para agregar un módulo nuevo: crea su carpeta en src/modules y añádelo aquí.
// =====================================================================
import { lazy } from 'react';
import {
  LayoutDashboard, ShoppingCart, FileText, Truck, Wrench, Package, Users, Smartphone, Wallet, BarChart3, Settings, UserCog,
} from 'lucide-react';

const TODOS = ['ADMIN', 'VENDEDOR', 'TECNICO'];

export const MODULES = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, section: 'Principal', roles: TODOS, component: lazy(() => import('./dashboard/DashboardPage')) },
  { path: '/ventas', label: 'Punto de Venta', icon: ShoppingCart, section: 'Ventas', roles: ['ADMIN', 'VENDEDOR'], component: lazy(() => import('./ventas/PuntoVentaPage')) },
  { path: '/documentos', label: 'Facturas y Notas', icon: FileText, section: 'Ventas', roles: ['ADMIN', 'VENDEDOR'], component: lazy(() => import('./documentos/DocumentosPage')) },
  { path: '/notas-entrega', label: 'Notas de Entrega', icon: Truck, section: 'Ventas', roles: ['ADMIN', 'VENDEDOR'], component: lazy(() => import('./documentos/NotasEntregaPage')) },
  { path: '/recargas', label: 'Recargas', icon: Smartphone, section: 'Ventas', roles: ['ADMIN', 'VENDEDOR'], component: lazy(() => import('./recargas/RecargasPage')) },
  { path: '/reparaciones', label: 'Servicio Técnico', icon: Wrench, section: 'Taller', roles: TODOS, component: lazy(() => import('./reparaciones/ReparacionesPage')) },
  { path: '/inventario', label: 'Inventario', icon: Package, section: 'Gestión', roles: TODOS, component: lazy(() => import('./inventario/InventarioPage')) },
  { path: '/clientes', label: 'Clientes', icon: Users, section: 'Gestión', roles: TODOS, component: lazy(() => import('./clientes/ClientesPage')) },
  { path: '/caja', label: 'Caja', icon: Wallet, section: 'Gestión', roles: ['ADMIN', 'VENDEDOR'], component: lazy(() => import('./caja/CajaPage')) },
  { path: '/reportes', label: 'Reportes', icon: BarChart3, section: 'Gestión', roles: ['ADMIN'], component: lazy(() => import('./reportes/ReportesPage')) },
  { path: '/usuarios', label: 'Usuarios', icon: UserCog, section: 'Sistema', roles: ['ADMIN'], component: lazy(() => import('./usuarios/UsuariosPage')) },
  { path: '/configuracion', label: 'Configuración', icon: Settings, section: 'Sistema', roles: ['ADMIN'], component: lazy(() => import('./configuracion/ConfiguracionPage')) },
];
