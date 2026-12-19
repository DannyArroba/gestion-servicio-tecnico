import { useEffect, useState } from 'react';
import { Settings, Building2, Receipt, Mail, Printer, Database, Save, Send, Download } from 'lucide-react';
import { api } from '../../api/http';
import { invalidarConfig } from '../../api/config';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, Field, Button, Loader } from '../../components/ui';

const TABS = [
  { key: 'empresa', label: 'Empresa', icon: Building2 },
  { key: 'sri', label: 'Facturación SRI', icon: Receipt },
  { key: 'correo', label: 'Correo', icon: Mail },
  { key: 'tickets', label: 'Tickets', icon: Printer },
  { key: 'respaldo', label: 'Respaldo', icon: Database },
];

export default function ConfiguracionPage() {
  const toast = useToast();
  const [tab, setTab] = useState('empresa');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [emailPrueba, setEmailPrueba] = useState('');

  useEffect(() => {
    api.get('/config').then(setF).catch(toast.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!f) return <Loader />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '0') : e.target.value });
  const guardar = async () => {
    setBusy(true);
    try {
      setF(await api.put('/config', f));
      invalidarConfig();
      toast.success('Configuración guardada');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const probar = async () => {
    try {
      const r = await api.post('/config/probar-correo', { email: emailPrueba || undefined });
      toast.success(`Correo de prueba enviado a ${r.to}`);
    } catch (e) {
      toast.error(e);
    }
  };

  const input = (k, label, { hint, mono, ...props } = {}) => (
    <Field label={label} hint={hint}>
      <input className={`input ${mono ? 'mono' : ''}`} value={f[k] ?? ''} onChange={set(k)} {...props} />
    </Field>
  );

  return (
    <>
      <PageHeader icon={Settings} title="Configuración" subtitle="Datos del negocio, facturación electrónica, correo y respaldos">
        {tab !== 'respaldo' && <Button icon={Save} loading={busy} onClick={guardar}>Guardar cambios</Button>}
      </PageHeader>
      <div className="seg mb">{TABS.map((t) => <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}><t.icon size={14} /> {t.label}</button>)}</div>

      {tab === 'empresa' && (
        <Card title="Datos del negocio" icon={Building2}>
          <div className="grid grid-2">
            {input('nombre_comercial', 'Nombre comercial')}
            {input('razon_social', 'Razón social (como en el RUC)')}
            {input('ruc', 'RUC', { maxLength: 13, hint: '13 dígitos', mono: true })}
            {input('telefono', 'Teléfono / WhatsApp')}
            {input('dir_matriz', 'Dirección matriz')}
            {input('dir_establecimiento', 'Dirección del establecimiento')}
            {input('email', 'Correo del negocio')}
            <Field label="Régimen">
              <select className="select" value={f.regimen} onChange={set('regimen')}>
                <option>RIMPE - Negocio Popular</option>
                <option>RIMPE - Emprendedor</option>
                <option>Régimen General</option>
              </select>
            </Field>
          </div>
        </Card>
      )}

      {tab === 'sri' && (
        <Card title="Facturación electrónica (SRI)" icon={Receipt}>
          <div className="alert info small mb">
            El sistema genera la clave de acceso (49 dígitos) y el XML de cada factura según la ficha técnica del SRI (v1.1.0).
            Para enviarlas al SRI se necesita su firma electrónica (.p12). Revise <b>docs/FACTURACION_ELECTRONICA.md</b>.
          </div>
          <div className="grid grid-3">
            <Field label="Ambiente">
              <select className="select" value={f.ambiente} onChange={set('ambiente')}>
                <option value="1">1 - Pruebas</option>
                <option value="2">2 - Producción</option>
              </select>
            </Field>
            {input('estab', 'Establecimiento', { maxLength: 3, mono: true, hint: 'Ej. 001' })}
            {input('pto_emi', 'Punto de emisión', { maxLength: 3, mono: true, hint: 'Ej. 001' })}
            <Field label="Obligado a llevar contabilidad">
              <select className="select" value={f.obligado_contabilidad} onChange={set('obligado_contabilidad')}><option>NO</option><option>SI</option></select>
            </Field>
            {input('contribuyente_especial', 'N° contribuyente especial', { hint: 'Vacío si no aplica' })}
            <Field label="IVA (%)">
              <select className="select" value={f.iva_porcentaje} onChange={set('iva_porcentaje')}><option value="15">15%</option><option value="12">12%</option><option value="5">5%</option><option value="0">0%</option></select>
            </Field>
            {input('sec_factura', 'Último secuencial de factura', { mono: true, hint: 'La próxima será este + 1' })}
            {input('sec_nota_venta', 'Último secuencial nota de venta', { mono: true })}
            {input('sec_nota_entrega', 'Último secuencial nota de entrega', { mono: true })}
          </div>
        </Card>
      )}

      {tab === 'correo' && (
        <Card title="Correo saliente (SMTP)" icon={Mail}>
          <div className="alert info small mb">
            Para Gmail: active la verificación en 2 pasos y cree una <b>contraseña de aplicación</b> en su cuenta de Google. Servidor: smtp.gmail.com, puerto 587.
          </div>
          <div className="grid grid-3">
            {input('smtp_host', 'Servidor SMTP', { placeholder: 'smtp.gmail.com' })}
            {input('smtp_port', 'Puerto', { placeholder: '587' })}
            <label className="checkbox" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={f.smtp_secure === '1'} onChange={set('smtp_secure')} /> Conexión SSL (puerto 465)</label>
            {input('smtp_user', 'Usuario / correo', { placeholder: 'galaxiastji@gmail.com' })}
            <Field label="Contraseña de aplicación"><input className="input" type="password" value={f.smtp_pass ?? ''} onChange={set('smtp_pass')} /></Field>
            {input('smtp_from', 'Remitente (opcional)', { placeholder: '"Galaxias T.J.I" <correo@gmail.com>' })}
          </div>
          <div className="divider" />
          <div className="row">
            <input className="input" style={{ maxWidth: 320 }} placeholder="Correo para la prueba (opcional)" value={emailPrueba} onChange={(e) => setEmailPrueba(e.target.value)} />
            <button className="btn btn-soft" onClick={probar}><Send size={16} /> Enviar correo de prueba</button>
            <span className="small muted">Guarde los cambios antes de probar.</span>
          </div>
        </Card>
      )}

      {tab === 'tickets' && (
        <Card title="Textos de tickets y órdenes" icon={Printer}>
          <div className="stack">
            <Field label="Mensaje al pie del ticket de venta"><textarea className="textarea" value={f.mensaje_ticket} onChange={set('mensaje_ticket')} /></Field>
            <Field label="Condiciones de la orden de servicio técnico"><textarea className="textarea" value={f.condiciones_reparacion} onChange={set('condiciones_reparacion')} /></Field>
          </div>
        </Card>
      )}

      {tab === 'respaldo' && (
        <Card title="Respaldo de la base de datos" icon={Database}>
          <p>Descargue una copia completa de todos los datos (productos, ventas, clientes, reparaciones, caja). Guárdela en una memoria USB o en la nube.</p>
          <p className="small muted">Recomendación: haga un respaldo al final de cada día o al menos una vez por semana.</p>
          <button className="btn btn-primary" onClick={() => api.download('/config/respaldo', `galaxias-tji-respaldo-${new Date().toISOString().slice(0, 10)}.db`).catch(toast.error)}>
            <Download size={16} /> Descargar respaldo
          </button>
        </Card>
      )}
    </>
  );
}
