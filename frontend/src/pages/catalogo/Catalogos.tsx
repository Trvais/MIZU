import { useState } from 'react';
import { CrudPage } from '../../components/CrudPage';
import { Encabezado } from '../../components/Comunes';
import { fmtNumero } from '../../utils/formato';

interface Presentacion { id: number; nombre: string; capacidad: number; unidadCapacidad: string; descripcion: string | null; activo: boolean }
interface Unidad { id: number; codigo: string; nombre: string; activo: boolean }
interface Categoria { id: number; nombre: string; descripcion: string | null; activo: boolean }

const PESTANAS = [
  { clave: 'presentaciones', texto: 'Presentaciones', icono: 'fa-bottle-water' },
  { clave: 'unidades', texto: 'Unidades de medida', icono: 'fa-ruler' },
  { clave: 'categorias', texto: 'Categorías', icono: 'fa-tags' },
];

export function Catalogos() {
  const [pestana, setPestana] = useState('presentaciones');
  return (
    <>
      <Encabezado titulo="Presentaciones y catálogos" icono="fa-tags" subtitulo="Configure presentaciones (600 ml, 1.5 L, garrafón 20 L...), unidades y categorías" />
      <ul className="nav nav-tabs mb-3">
        {PESTANAS.map((p) => (
          <li className="nav-item" key={p.clave}>
            <button className={`nav-link ${pestana === p.clave ? 'active' : ''}`} onClick={() => setPestana(p.clave)}>
              <i className={`fa-solid ${p.icono} me-1`} />
              {p.texto}
            </button>
          </li>
        ))}
      </ul>

      {pestana === 'presentaciones' && (
        <CrudPage<Presentacion>
          embebido
          titulo="Presentaciones"
          icono="fa-bottle-water"
          endpoint="/catalogos/presentaciones"
          modulo="catalogos"
          nombreEntidad="Presentación"
          campos={[
            { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, col: 6, placeholder: 'Ej. Botella 600 ml' },
            { nombre: 'capacidad', etiqueta: 'Capacidad', tipo: 'number', requerido: true, min: 0, col: 3 },
            { nombre: 'unidadCapacidad', etiqueta: 'Unidad', tipo: 'select', requerido: true, col: 3, opciones: [{ valor: 'ml', texto: 'ml' }, { valor: 'L', texto: 'L' }] },
            { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea', col: 12 },
            { nombre: 'activo', etiqueta: 'Activa', tipo: 'checkbox' },
          ]}
          valoresIniciales={{ nombre: '', capacidad: '', unidadCapacidad: 'ml', descripcion: '', activo: true }}
          etiquetaRegistro={(r) => r.nombre}
          columnas={[
            { titulo: 'Nombre', render: (r) => r.nombre },
            { titulo: 'Capacidad', render: (r) => `${fmtNumero(r.capacidad)} ${r.unidadCapacidad}` },
            { titulo: 'Descripción', render: (r) => r.descripcion ?? '' },
            { titulo: 'Estado', render: (r) => (r.activo ? <span className="badge text-bg-success">Activa</span> : <span className="badge text-bg-secondary">Inactiva</span>) },
          ]}
        />
      )}

      {pestana === 'unidades' && (
        <CrudPage<Unidad>
          embebido
          titulo="Unidades"
          icono="fa-ruler"
          endpoint="/catalogos/unidades"
          modulo="catalogos"
          nombreEntidad="Unidad"
          campos={[
            { nombre: 'codigo', etiqueta: 'Código', requerido: true, col: 4, placeholder: 'Ej. UND' },
            { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, col: 8 },
            { nombre: 'activo', etiqueta: 'Activa', tipo: 'checkbox' },
          ]}
          valoresIniciales={{ codigo: '', nombre: '', activo: true }}
          etiquetaRegistro={(r) => r.nombre}
          columnas={[
            { titulo: 'Código', render: (r) => <code>{r.codigo}</code> },
            { titulo: 'Nombre', render: (r) => r.nombre },
            { titulo: 'Estado', render: (r) => (r.activo ? <span className="badge text-bg-success">Activa</span> : <span className="badge text-bg-secondary">Inactiva</span>) },
          ]}
        />
      )}

      {pestana === 'categorias' && (
        <CrudPage<Categoria>
          embebido
          titulo="Categorías"
          icono="fa-tags"
          endpoint="/catalogos/categorias"
          modulo="catalogos"
          nombreEntidad="Categoría"
          campos={[
            { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, col: 12 },
            { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea', col: 12 },
            { nombre: 'activo', etiqueta: 'Activa', tipo: 'checkbox' },
          ]}
          valoresIniciales={{ nombre: '', descripcion: '', activo: true }}
          etiquetaRegistro={(r) => r.nombre}
          columnas={[
            { titulo: 'Nombre', render: (r) => r.nombre },
            { titulo: 'Descripción', render: (r) => r.descripcion ?? '' },
            { titulo: 'Estado', render: (r) => (r.activo ? <span className="badge text-bg-success">Activa</span> : <span className="badge text-bg-secondary">Inactiva</span>) },
          ]}
        />
      )}
    </>
  );
}
