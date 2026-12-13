import { Navigate, Route, Routes } from 'react-router-dom';
import { RutaProtegida } from './auth/RutaProtegida';
import { useAuth } from './auth/AuthContext';
import { MainLayout } from './layouts/MainLayout';
import { rutaInicial } from './layouts/menu';
import { Login } from './pages/auth/Login';
import { CambiarPassword, OlvidePassword, RestablecerPassword } from './pages/auth/Recuperar';
import { Dashboard } from './pages/Dashboard';
import { Productos } from './pages/catalogo/Productos';
import { Catalogos } from './pages/catalogo/Catalogos';
import { Clientes, HistorialTercero, Proveedores } from './pages/terceros/Terceros';
import { DetalleEntrada, Entradas, NuevaEntrada } from './pages/inventario/Entradas';
import { DetalleSalida, NuevaSalida, Salidas } from './pages/inventario/Salidas';
import { KardexProducto, Stock } from './pages/inventario/Stock';
import { DetalleOrden, NuevaOrden, Produccion } from './pages/produccion/Produccion';
import { EditarReceta, Recetas } from './pages/produccion/Recetas';
import { Usuarios } from './pages/admin/Usuarios';
import { Roles } from './pages/admin/Roles';
import { Auditoria } from './pages/admin/Auditoria';
import { Configuracion } from './pages/admin/Configuracion';
import { NoEncontrado, SinAcceso } from './pages/Errores';

/** Inicio: dashboard si tiene permiso; si no, el primer módulo disponible */
function Inicio() {
  const { puede, puedeAlguno } = useAuth();
  if (puede('dashboard:ver')) return <Dashboard />;
  const ruta = rutaInicial(puedeAlguno);
  return ruta === '/' ? <SinAcceso /> : <Navigate to={ruta} replace />;
}

const p = (permiso: string | string[], elemento: JSX.Element) => <RutaProtegida permiso={permiso}>{elemento}</RutaProtegida>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/olvide-password" element={<OlvidePassword />} />
      <Route path="/restablecer-password" element={<RestablecerPassword />} />
      <Route path="/cambiar-password" element={<RutaProtegida><CambiarPassword /></RutaProtegida>} />

      <Route element={<RutaProtegida><MainLayout /></RutaProtegida>}>
        <Route index element={<Inicio />} />
        <Route path="sin-acceso" element={<SinAcceso />} />

        <Route path="stock" element={p('stock:ver', <Stock />)} />
        <Route path="stock/kardex/:id" element={p('stock:ver', <KardexProducto />)} />

        <Route path="entradas" element={p('entradas:ver', <Entradas />)} />
        <Route path="entradas/nueva" element={p('entradas:crear', <NuevaEntrada />)} />
        <Route path="entradas/:id" element={p('entradas:ver', <DetalleEntrada />)} />

        <Route path="ventas" element={p('ventas:ver', <Salidas key="ventas" modo="ventas" />)} />
        <Route path="ventas/nueva" element={p('ventas:crear', <NuevaSalida key="ventas" modo="ventas" />)} />
        <Route path="ventas/:id" element={p('ventas:ver', <DetalleSalida modo="ventas" />)} />
        <Route path="ajustes" element={p('ajustes:ver', <Salidas key="ajustes" modo="ajustes" />)} />
        <Route path="ajustes/nueva" element={p('ajustes:crear', <NuevaSalida key="ajustes" modo="ajustes" />)} />
        <Route path="ajustes/:id" element={p('ajustes:ver', <DetalleSalida modo="ajustes" />)} />

        <Route path="produccion" element={p('produccion:ver', <Produccion />)} />
        <Route path="produccion/nueva" element={p('produccion:crear', <NuevaOrden />)} />
        <Route path="produccion/:id" element={p('produccion:ver', <DetalleOrden />)} />
        <Route path="recetas" element={p('recetas:ver', <Recetas />)} />
        <Route path="recetas/:productoId" element={p('recetas:ver', <EditarReceta />)} />

        <Route path="productos" element={p('productos:ver', <Productos />)} />
        <Route path="catalogos" element={p('catalogos:ver', <Catalogos />)} />
        <Route path="clientes" element={p('clientes:ver', <Clientes />)} />
        <Route path="clientes/:id" element={p('clientes:ver', <HistorialTercero tipo="clientes" />)} />
        <Route path="proveedores" element={p('proveedores:ver', <Proveedores />)} />
        <Route path="proveedores/:id" element={p('proveedores:ver', <HistorialTercero tipo="proveedores" />)} />

        <Route path="usuarios" element={p('usuarios:ver', <Usuarios />)} />
        <Route path="roles" element={p('roles:ver', <Roles />)} />
        <Route path="auditoria" element={p('auditoria:ver', <Auditoria />)} />
        <Route path="configuracion" element={p('configuracion:ver', <Configuracion />)} />
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
