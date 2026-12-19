// Manejo centralizado de errores: convierte errores técnicos en mensajes claros.
const MENSAJES_UNICOS = {
  'productos.codigo': 'Ya existe un producto con ese código',
  'productos.codigo_barras': 'Ya existe un producto con ese código de barras',
  'clientes.identificacion': 'Ya existe un cliente con esa identificación',
  'usuarios.usuario': 'Ese nombre de usuario ya está en uso',
  'categorias.nombre': 'Esa categoría ya existe',
  'marcas.nombre': 'Esa marca ya existe',
};

export function notFound(req, res) {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || /UNIQUE constraint failed/.test(err.message)) {
    const campo = err.message.split('UNIQUE constraint failed: ')[1]?.split(',')[0]?.trim();
    return res.status(409).json({ error: MENSAJES_UNICOS[campo] || 'El registro ya existe (dato duplicado)' });
  }
  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(409).json({ error: 'No se puede completar: el registro está relacionado con otros datos' });
  }
  if (err.code === 'SQLITE_CONSTRAINT_CHECK') {
    return res.status(400).json({ error: 'Algún valor enviado no es válido' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'La imagen supera 5 MB' : err.message });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos mal formados' });
  const status = err.status || 500;
  if (status >= 500) console.error('❌', err);
  res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : err.message });
}
