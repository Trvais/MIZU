import { FormEvent, useEffect, useState } from 'react';
import { http, useConfiguracion, useMutacion } from '../../api/hooks';
import type { Configuracion as Config } from '../../api/tipos';
import { useAuth } from '../../auth/AuthContext';
import { Cargando, Encabezado } from '../../components/Comunes';

export function Configuracion() {
  const { puede } = useAuth();
  const { data, isLoading } = useConfiguracion();
  const [v, setV] = useState<Config | null>(null);
  useEffect(() => {
    if (data) setV(data);
  }, [data]);
  const guardar = useMutacion((c: Config) => http.put('/configuracion', c), { exito: 'Configuración guardada' });
  if (isLoading || !v) return <Cargando />;

  const editable = puede('configuracion:editar');
  const set = <K extends keyof Config>(k: K, valor: Config[K]) => setV({ ...v, [k]: valor });
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate(v);
  };
  const texto = (k: keyof Config, etiqueta: string, col = 6) => (
    <div className={`col-md-${col}`}>
      <label className="form-label small">{etiqueta}</label>
      <input className="form-control form-control-sm" value={String(v[k] ?? '')} disabled={!editable} onChange={(e) => set(k, e.target.value as never)} />
    </div>
  );

  return (
    <>
      <Encabezado titulo="Configuración" icono="fa-sliders" subtitulo="Datos de la empresa e impuestos" />
      <form onSubmit={enviar} className="row g-3">
        <div className="col-lg-7">
          <div className="card shadow-sm">
            <div className="card-header bg-body fw-semibold"><i className="fa-solid fa-building me-2" />Empresa</div>
            <div className="card-body row g-3">
              {texto('nombreEmpresa', 'Nombre / razón social', 8)}
              {texto('nit', 'NIT', 4)}
              {texto('direccion', 'Dirección', 8)}
              {texto('ciudad', 'Ciudad', 4)}
              {texto('telefono', 'Teléfono')}
              {texto('email', 'Correo')}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card shadow-sm">
            <div className="card-header bg-body fw-semibold"><i className="fa-solid fa-percent me-2" />IVA</div>
            <div className="card-body">
              <div className="form-check form-switch mb-3">
                <input id="iva" className="form-check-input" type="checkbox" checked={v.ivaHabilitado} disabled={!editable} onChange={(e) => set('ivaHabilitado', e.target.checked)} />
                <label htmlFor="iva" className="form-check-label">Cobrar IVA en las ventas</label>
              </div>
              <label className="form-label small">Tarifa por defecto (%)</label>
              <input type="number" min={0} max={100} step="0.01" className="form-control form-control-sm" value={v.ivaPorDefecto} disabled={!editable || !v.ivaHabilitado} onChange={(e) => set('ivaPorDefecto', Number(e.target.value))} />
              <div className="form-text">
                Se aplica a los productos sin tarifa propia. Cada producto terminado puede tener tarifa exenta (0 %), 5 % o 19 % desde su ficha.
                Los cambios solo afectan ventas nuevas; las registradas conservan el IVA con que se facturaron.
              </div>
            </div>
          </div>
        </div>
        {editable && (
          <div className="col-12 text-end">
            <button className="btn btn-primary" disabled={guardar.isPending}><i className="fa-solid fa-floppy-disk me-1" />Guardar</button>
          </div>
        )}
      </form>
    </>
  );
}
