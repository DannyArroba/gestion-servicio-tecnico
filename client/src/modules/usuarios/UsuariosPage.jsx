import { useState } from 'react';
import { UserCog, UserPlus, Pencil } from 'lucide-react';
import { api } from '../../api/http';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, Loader, Badge, Modal, Field, Button, useFetch } from '../../components/ui';
import { fecha, ROLES } from '../../utils/format';

const PERMISOS = {
  ADMIN: 'Acceso total: reportes, configuración, usuarios, anulaciones',
  VENDEDOR: 'Ventas, caja, recargas, clientes e inventario',
  TECNICO: 'Servicio técnico, clientes y consulta de inventario',
};

export default function UsuariosPage() {
  const toast = useToast();
  const { data, loading, reload } = useFetch(() => api.get('/usuarios'), []);
  const [edit, setEdit] = useState(null);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);

  const abrir = (u) => {
    setEdit(u || {});
    setF(u ? { ...u, password: '', activo: !!u.activo } : { nombre: '', usuario: '', password: '', rol: 'VENDEDOR', activo: true });
  };
  const guardar = async () => {
    setBusy(true);
    try {
      if (edit.id) await api.put(`/usuarios/${edit.id}`, f);
      else await api.post('/usuarios', f);
      toast.success('Usuario guardado');
      setEdit(null);
      reload();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader icon={UserCog} title="Usuarios" subtitle="Personas que usan el sistema y sus permisos">
        <button className="btn btn-primary" onClick={() => abrir(null)}><UserPlus size={16} /> Nuevo usuario</button>
      </PageHeader>
      <Card bodyClass="table-wrap">
        {loading ? <Loader /> : (
          <table className="table">
            <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Creado</th><th /></tr></thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.nombre}</b></td>
                  <td className="mono">{u.usuario}</td>
                  <td><Badge tone={u.rol === 'ADMIN' ? 'tone-blue' : u.rol === 'TECNICO' ? 'tone-purple' : 'tone-green'}>{ROLES[u.rol]}</Badge></td>
                  <td><Badge tone={u.activo ? 'tone-green' : 'tone-red'} dot>{u.activo ? 'Activo' : 'Inactivo'}</Badge></td>
                  <td className="small muted">{fecha(u.creado)}</td>
                  <td className="actions-cell"><button className="btn btn-ghost btn-icon" onClick={() => abrir(u)}><Pencil size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar usuario' : 'Nuevo usuario'} icon={UserCog}
        footer={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancelar</button><Button loading={busy} onClick={guardar}>Guardar</Button></>}>
        <div className="grid grid-2">
          <Field label="Nombre completo" className="span-all"><input className="input" value={f.nombre || ''} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Field>
          <Field label="Usuario (para ingresar)"><input className="input" value={f.usuario || ''} onChange={(e) => setF({ ...f, usuario: e.target.value })} /></Field>
          <Field label={edit?.id ? 'Nueva contraseña' : 'Contraseña'} hint={edit?.id ? 'Dejar vacío para no cambiar' : 'Mínimo 6 caracteres'}><input className="input" type="password" value={f.password || ''} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <Field label="Rol" hint={PERMISOS[f.rol]} className="span-all">
            <select className="select" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}>
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          {edit?.id && <label className="checkbox"><input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Usuario activo</label>}
        </div>
      </Modal>
    </>
  );
}
