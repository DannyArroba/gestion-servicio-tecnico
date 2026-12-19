// =====================================================================
//  GALAXIAS T.J.I - Servidor API (Node.js + Express + SQLite)
// =====================================================================
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { SERVER_ROOT } from './db/connection.js';
import { initDatabase } from './db/init.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';

// Módulos (cada uno es independiente: rutas + lógica propia)
import authRoutes from './modules/auth/auth.routes.js';
import usuariosRoutes from './modules/usuarios/usuarios.routes.js';
import productosRoutes from './modules/productos/productos.routes.js';
import catalogosRoutes from './modules/catalogos/catalogos.routes.js';
import clientesRoutes from './modules/clientes/clientes.routes.js';
import ventasRoutes from './modules/ventas/ventas.routes.js';
import cajaRoutes from './modules/caja/caja.routes.js';
import reparacionesRoutes from './modules/reparaciones/reparaciones.routes.js';
import recargasRoutes from './modules/recargas/recargas.routes.js';
import reportesRoutes from './modules/reportes/reportes.routes.js';
import configRoutes from './modules/config/config.routes.js';
import notificacionesRoutes from './modules/notificaciones/notificaciones.routes.js';

initDatabase();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.join(SERVER_ROOT, 'uploads')));

app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'Galaxias T.J.I', hora: new Date().toISOString() }));
app.use('/api/auth', authRoutes);

// Todo lo siguiente requiere sesión iniciada
app.use('/api', requireAuth);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/productos', productosRoutes);
app.use('/api/catalogos', catalogosRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/ventas', ventasRoutes);
app.use('/api/caja', cajaRoutes);
app.use('/api/reparaciones', reparacionesRoutes);
app.use('/api/recargas', recargasRoutes);
app.use('/api/reportes', reportesRoutes);
app.use('/api/config', configRoutes);
app.use('/api/notificaciones', notificacionesRoutes);
app.use('/api', notFound);

// En producción el mismo servidor entrega la aplicación React compilada
const clientDist = path.resolve(SERVER_ROOT, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/(api|uploads)\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`\n🚀 Galaxias T.J.I API lista en http://localhost:${PORT}`);
  if (fs.existsSync(clientDist)) console.log(`🖥️  Aplicación disponible en http://localhost:${PORT}\n`);
});
