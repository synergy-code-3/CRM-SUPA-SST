"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Search, X } from "lucide-react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { MultiSelect, SelectUnico } from "@/components/FiltrosUi";
import { crearCacheAndi } from "@/lib/andi/cache";
import { etiquetaPermiso, etiquetaRol, type ListaUsuariosAndi } from "@/lib/andi/usuarios-modelo";
import { formatearFechaIso } from "@/lib/andi/modelo";
import { UsuarioAndiPanel } from "./UsuarioAndiPanel";

const LIMITE = 100;
const ESPERA_BUSQUEDA_MS = 350;
const CLAVE_FILTROS_VISIBLES = "crm-filtros-andi-usuarios-visibles";

// Una entrada por combinación de filtros+página, vigente unos minutos (ver cache.ts).
const cacheLista = crearCacheAndi<ListaUsuariosAndi>();
const cachePermisos = crearCacheAndi<string[]>();

const FILTROS_VACIOS = { rol: "todos", permisos: [] as string[] };
const OPCIONES_ROL = [
  { valor: "todos", label: "Todos" },
  { valor: "ADMIN", label: etiquetaRol("ADMIN") },
  { valor: "INSTRUCTOR", label: etiquetaRol("INSTRUCTOR") },
  { valor: "STUDENT", label: etiquetaRol("STUDENT") },
];

export function ListaUsuariosAndiVista() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-muted">Cargando…</p>}>
      <ListaInterna />
    </Suspense>
  );
}

function ListaInterna() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [busqueda, setBusqueda] = useState("");
  const [q, setQ] = useState("");
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [filtrosVisibles, setFiltrosVisibles] = useState(true);
  const [permisosDisponibles, setPermisosDisponibles] = useState<string[]>([]);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<ListaUsuariosAndi | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccionado, setSeleccionado] = useState<string | null>(searchParams.get("usuario"));
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    setFiltrosVisibles(sessionStorage.getItem(CLAVE_FILTROS_VISIBLES) !== "0");
    const guardados = cachePermisos.obtener("permisos");
    if (guardados) setPermisosDisponibles(guardados.valor);
    if (guardados?.fresco) return;
    api<{ permisos: string[] }>("/api/andi/usuarios/permisos")
      .then((r) => { setPermisosDisponibles(r.permisos); cachePermisos.guardar("permisos", r.permisos); })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => setPagina(1), [q, filtros]);

  useEffect(() => {
    let cancelado = false;
    const params = new URLSearchParams({ q, rol: filtros.rol, pagina: String(pagina), tamano: String(LIMITE) });
    if (filtros.permisos.length) params.set("permisos", filtros.permisos.join(","));
    const clave = params.toString();
    const guardado = cacheLista.obtener(clave);
    if (guardado) {
      setDatos(guardado.valor);
      setError(null);
      setCargando(false);
      if (guardado.fresco) return;
    } else {
      setCargando(true);
    }
    api<ListaUsuariosAndi>("/api/andi/usuarios?" + clave)
      .then((r) => { cacheLista.guardar(clave, r); if (!cancelado) { setDatos(r); setError(null); } })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo consultar ANDI.")); })
      .finally(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [q, filtros, pagina, recarga]);

  const alternarFiltros = useCallback(() => {
    setFiltrosVisibles((v) => {
      sessionStorage.setItem(CLAVE_FILTROS_VISIBLES, v ? "0" : "1");
      return !v;
    });
  }, []);

  const actualizar = () => {
    cacheLista.limpiar();
    cachePermisos.limpiar();
    setRecarga((n) => n + 1);
  };

  // Las opciones se muestran con su nombre en español y se guardan con el código.
  const etiquetas = permisosDisponibles.map(etiquetaPermiso);
  const codigoDe = (etiqueta: string) => permisosDisponibles.find((p) => etiquetaPermiso(p) === etiqueta) ?? etiqueta;
  const hayFiltros = filtros.rol !== "todos" || filtros.permisos.length > 0;
  const usuarios = datos?.usuarios ?? [];
  const total = datos?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));
  const inicio = total === 0 ? 0 : (pagina - 1) * LIMITE + 1;
  const fin = Math.min(pagina * LIMITE, total);

  return (
    <div className="md:flex md:h-[calc(100vh-4rem)] md:flex-col">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Usuarios</h1>
        <p className="text-sm text-muted">{total.toLocaleString("es-MX")} personas con rol o permisos especiales en ANDI · solo lectura</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" strokeWidth={1.75} />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, correo o teléfono…"
            className="w-full rounded-xl border border-silver bg-surface py-2.5 pl-10 pr-4 text-sm text-foreground outline-none ring-primary/30 focus:ring-2"
          />
        </div>
        <button
          onClick={alternarFiltros}
          className="ease-spring flex flex-none items-center gap-1.5 rounded-xl border border-silver bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-2"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${filtrosVisibles ? "" : "-rotate-90"}`} strokeWidth={2} />
          {filtrosVisibles ? "Ocultar filtros" : "Mostrar filtros"}
        </button>
        <button
          onClick={actualizar}
          disabled={cargando}
          title="Volver a consultar a ANDI"
          className="ease-spring flex flex-none items-center gap-1.5 rounded-xl border border-silver bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-2 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} strokeWidth={2} />
          Actualizar
        </button>
      </div>

      {filtrosVisibles && (
        <div className="shell mb-5 rounded-[1.5rem] p-2 diffused">
          <div className="core flex flex-wrap items-center gap-2 rounded-[calc(1.5rem-0.5rem)] p-3.5">
            <SelectUnico prefijo="Rol" todasLabel="Rol: todos" opciones={OPCIONES_ROL} valor={filtros.rol} onChange={(v) => setFiltros((f) => ({ ...f, rol: v }))} />
            <MultiSelect
              label="permisos"
              todasLabel="Todos los permisos"
              opciones={etiquetas}
              seleccion={filtros.permisos.map(etiquetaPermiso)}
              onChange={(v) => setFiltros((f) => ({ ...f, permisos: v.map(codigoDe) }))}
            />
            {hayFiltros && (
              <button
                onClick={() => setFiltros(FILTROS_VACIOS)}
                className="ease-spring ml-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-muted transition hover:bg-danger/10 hover:text-danger"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
                Limpiar
              </button>
            )}
          </div>
        </div>
      )}

      {error && <p className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">{error}</p>}

      <div className="shell flex min-h-[24rem] flex-col rounded-[1.75rem] p-2 diffused md:min-h-0 md:flex-1">
        <div className="core flex flex-1 flex-col overflow-hidden rounded-[calc(1.75rem-0.5rem)]">
          {cargando && !datos ? (
            <p className="p-8 text-center text-sm text-muted">Cargando usuarios…</p>
          ) : usuarios.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted">No se encontraron usuarios.</p>
          ) : (
            <>
              <div className={`flex-1 overflow-auto transition-opacity ${cargando ? "opacity-60" : ""}`}>
                <ul className="divide-y divide-silver/60 md:hidden">
                  {usuarios.map((u) => (
                    <li key={u.id}>
                      <button
                        onClick={() => setSeleccionado(u.id)}
                        aria-label={`Ver a ${u.nombre ?? u.email ?? "usuario"}`}
                        className="ease-spring flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-surface-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{u.nombre ?? "Sin nombre"}</p>
                          <p className="truncate text-xs text-muted">{u.email ?? "—"}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-primary-dim px-2 py-0.5 text-xs text-primary-deep">{etiquetaRol(u.rol)}</span>
                      </button>
                    </li>
                  ))}
                </ul>

                <table className="hidden w-full min-w-[1000px] table-fixed text-sm md:table">
                  <colgroup>
                    <col className="w-[18%]" />
                    <col className="w-[22%]" />
                    <col className="w-[12%]" />
                    <col className="w-[16%]" />
                    <col className="w-[22%]" />
                    <col className="w-[10%]" />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-surface">
                    <tr className="border-b border-silver text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      <th className="whitespace-nowrap px-5 py-3">Nombre</th>
                      <th className="whitespace-nowrap px-5 py-3">Correo</th>
                      <th className="whitespace-nowrap px-5 py-3">Teléfono</th>
                      <th className="whitespace-nowrap px-5 py-3">Rol</th>
                      <th className="whitespace-nowrap px-5 py-3">Permisos especiales</th>
                      <th className="whitespace-nowrap px-5 py-3">Alta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usuarios.map((u) => (
                      <tr
                        key={u.id}
                        onClick={() => setSeleccionado(u.id)}
                        onKeyDown={(e) => e.key === "Enter" && setSeleccionado(u.id)}
                        tabIndex={0}
                        role="button"
                        aria-label={`Ver a ${u.nombre ?? u.email ?? "usuario"}`}
                        className="ease-spring cursor-pointer border-b border-silver/60 outline-none transition last:border-0 hover:bg-surface-2 focus-visible:bg-primary-dim"
                      >
                        <td className="truncate px-5 py-2.5 font-medium text-foreground" title={u.nombre ?? undefined}>{u.nombre ?? "Sin nombre"}</td>
                        <td className="truncate px-5 py-2.5 text-muted" title={u.email ?? undefined}>{u.email ?? "—"}</td>
                        <td className="truncate px-5 py-2.5 text-muted">{u.telefono || "—"}</td>
                        <td className="truncate px-5 py-2.5 text-foreground">{etiquetaRol(u.rol)}</td>
                        <td className="truncate px-5 py-2.5 text-muted" title={u.permisos.map(etiquetaPermiso).join(", ")}>
                          {u.permisos.length === 0 ? "—" : u.permisos.length <= 2 ? u.permisos.map(etiquetaPermiso).join(", ") : `${u.permisos.length} permisos`}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted">{formatearFechaIso(u.creadoEn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-none items-center justify-between border-t border-silver/60 px-5 py-3">
                <p className="text-xs text-muted">
                  Mostrando {inicio.toLocaleString("es-MX")}–{fin.toLocaleString("es-MX")} de {total.toLocaleString("es-MX")}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPagina((p) => Math.max(1, p - 1))}
                    disabled={pagina <= 1}
                    className="ease-spring flex items-center justify-center rounded-lg border border-silver p-1.5 text-muted transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <span className="text-xs font-medium text-foreground">Página {pagina} de {totalPaginas.toLocaleString("es-MX")}</span>
                  <button
                    onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                    disabled={pagina >= totalPaginas}
                    className="ease-spring flex items-center justify-center rounded-lg border border-silver p-1.5 text-muted transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Página siguiente"
                  >
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {seleccionado && (
        <UsuarioAndiPanel
          usuarioId={seleccionado}
          onClose={() => {
            setSeleccionado(null);
            if (searchParams.get("usuario")) router.replace("/andi/usuarios");
          }}
        />
      )}
    </div>
  );
}
