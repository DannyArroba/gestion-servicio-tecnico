import { useEffect, useState } from 'react';
import { api } from './http';

// Configuración del negocio en memoria (para encabezados de tickets e impresiones)
let cache = null;
export const invalidarConfig = () => (cache = null);

export function useConfig() {
  const [cfg, setCfg] = useState(cache);
  useEffect(() => {
    if (!cache) api.get('/config').then((c) => { cache = c; setCfg(c); }).catch(() => {});
  }, []);
  return cfg || {};
}
