// Formatos y constantes compartidas por la interfaz.
export const money = (n) => `$${Number(n || 0).toFixed(2)}`;

export const fecha = (s) => {
  if (!s) return '—';
  const d = new Date(s.replace(' ', 'T'));
  return d.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const fechaHora = (s) => {
  if (!s) return '—';
  const d = new Date(s.replace(' ', 'T'));
  return d.toLocaleString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const pad = (n) => String(n).padStart(2, '0');
export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const inicioMesISO = () => hoyISO().slice(0, 8) + '01';

export const TIPO_DOC = {
  FACTURA: { label: 'Factura', tone: 'tone-blue' },
  NOTA_VENTA: { label: 'Nota de venta', tone: 'tone-purple' },
  NOTA_ENTREGA: { label: 'Nota de entrega', tone: 'tone-orange' },
};

export const FORMAS_PAGO = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  DEUNA: 'DeUna / Billetera',
  TARJETA_DEBITO: 'Tarjeta débito',
  TARJETA_CREDITO: 'Tarjeta crédito',
  CREDITO: 'Crédito (por cobrar)',
};

export const ESTADOS_REPARACION = {
  RECIBIDO: { label: 'Recibido', tone: 'tone-gray' },
  DIAGNOSTICO: { label: 'En diagnóstico', tone: 'tone-purple' },
  EN_REPARACION: { label: 'En reparación', tone: 'tone-blue' },
  ESPERA_REPUESTO: { label: 'Espera repuesto', tone: 'tone-orange' },
  LISTO: { label: 'Listo para entregar', tone: 'tone-green' },
  ENTREGADO: { label: 'Entregado', tone: 'tone-gray' },
  CANCELADO: { label: 'Cancelado', tone: 'tone-red' },
};

export const TIPOS_ID = {
  '05': 'Cédula',
  '04': 'RUC',
  '06': 'Pasaporte',
  '07': 'Consumidor final',
};

export const OPERADORAS = {
  CLARO: { label: 'Claro', color: '#dc2626' },
  MOVISTAR: { label: 'Movistar', color: '#0284c7' },
  CNT: { label: 'CNT', color: '#1d4ed8' },
  TUENTI: { label: 'Tuenti', color: '#7c3aed' },
  MAXIPLUS: { label: 'Maxiplus', color: '#ea580c' },
  OTRA: { label: 'Otra', color: '#475569' },
};

export const ROLES = { ADMIN: 'Administrador', VENDEDOR: 'Vendedor', TECNICO: 'Técnico' };
