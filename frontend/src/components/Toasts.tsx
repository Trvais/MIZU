import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

type Tipo = 'success' | 'danger' | 'info' | 'warning';
interface Aviso {
  id: number;
  tipo: Tipo;
  mensaje: string;
}

interface ToastValor {
  exito: (m: string) => void;
  error: (m: string) => void;
  info: (m: string) => void;
}

const ToastContext = createContext<ToastValor | null>(null);
const ICONOS: Record<Tipo, string> = {
  success: 'fa-circle-check',
  danger: 'fa-circle-exclamation',
  info: 'fa-circle-info',
  warning: 'fa-triangle-exclamation',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  const quitar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), []);
  const agregar = useCallback(
    (tipo: Tipo, mensaje: string) => {
      const id = Date.now() + Math.random();
      setAvisos((a) => [...a.slice(-4), { id, tipo, mensaje }]);
      setTimeout(() => quitar(id), tipo === 'danger' ? 8000 : 4000);
    },
    [quitar],
  );

  const valor = useMemo(
    () => ({
      exito: (m: string) => agregar('success', m),
      error: (m: string) => agregar('danger', m),
      info: (m: string) => agregar('info', m),
    }),
    [agregar],
  );

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <div className="toast-container position-fixed top-0 end-0 p-3" style={{ zIndex: 2000 }}>
        {avisos.map((a) => (
          <div key={a.id} className={`toast show align-items-center text-bg-${a.tipo} border-0 shadow`} role="alert">
            <div className="d-flex">
              <div className="toast-body">
                <i className={`fa-solid ${ICONOS[a.tipo]} me-2`} />
                {a.mensaje}
              </div>
              <button type="button" className="btn-close btn-close-white me-2 m-auto" aria-label="Cerrar" onClick={() => quitar(a.id)} />
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider');
  return ctx;
}
