"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarX, ChevronDown, RefreshCw, ChevronLeft, ChevronRight, Search, X, Calendar } from "lucide-react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { CampoFecha, MultiSelect, SelectUnico } from "@/components/FiltrosUi";
import { estadoClub, etiquetaProveedor, formatearFechaIso, type ListaClientesAndi } from "@/lib/andi/modelo";
import { crearCacheAndi } from "@/lib/andi/cache";
import { ClienteAndiPanel } from "./ClienteAndiPanel";
import { EtiquetaMercado } from "./EtiquetaMercado";
import { InsigniaClub } from "./InsigniaClub";

const LIMITE = 100;

// Una entrada por combinación exacta de filtros+página: al volver a la sección
// se pinta lo ya visto sin consultar a ANDI mientras siga vigente (ver cache.ts).
const cacheLista = crearCacheAndi<ListaClientesAndi>();
const cachePlanes = crearCacheAndi<string[]>();
const ESPERA_BUSQUEDA_MS = 350;
const CLAVE_FILTROS_VISIBLES = "crm-filtros-andi-visibles";

const FILTROS_VACIOS = {
  club: "todos",
  fuente: "todos",
  compras: "todos",
  planes: [] as string[],
  desde: "",
  hasta: "",
  venceAntes: "",
};

const OPCIONES_CLUB = [
  { valor: "todos", label: "Todos" },
  { valor: "activo", label: "Activo" },
  { valor: "vencido", label: "Vencido" },
  { valor: "sin", label: "Sin Club" },
  { valor: "otro", label: "Pago pendiente / cancelado / pausado" },
];
const OPCIONES_FUENTE = [
  { valor: "todos", label: "Todas" },
  ...(["ADMIN", "CHECKOUT", "APPLE", "GOOGLE"] as const).map((v) => ({ valor: v, label: etiquetaProveedor(v) })),
];
const OPCIONES_COMPRAS = [
  { valor: "todos", label: "Todos" },
  { valor: "con", label: "Con compras" },
  { valor: "sin", label: "Sin compras" },
];

export function ListaClientesAndiVista() {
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
  const [planes, setPlanes] = useState<string[]>([]);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<ListaClientesAndi | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccionado, setSeleccionado] = useState<string | null>(searchParams.get("cliente"));
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    setFiltrosVisibles(sessionStorage.getItem(CLAVE_FILTROS_VISIBLES) !== "0");
    const guardados = cachePlanes.obtener("planes");
    if (guardados) setPlanes(guardados.valor);
    if (guardados?.fresco) return;
    api<{ planes: string[] }>("/api/andi/filtros-opciones")
      .then((r) => { setPlanes(r.planes); cachePlanes.guardar("planes", r.planes); })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => setPagina(1), [q, filtros]);

  useEffect(() => {
    let cancelado = false;
    const params = new URLSearchParams({ q, club: filtros.club, fuente: filtros.fuente, compras: filtros.compras, pagina: String(pagina), tamano: String(LIMITE) });
    if (filtros.planes.length) params.set("planes", filtros.planes.join(","));
    if (filtros.desde) params.set("desde", filtros.desde);
    if (filtros.hasta) params.set("hasta", filtros.hasta);
    if (filtros.venceAntes) params.set("venceAntes", filtros.venceAntes);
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
    api<ListaClientesAndi>("/api/andi/clientes?" + params)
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
    cachePlanes.limpiar();
    setRecarga((n) => n + 1);
  };

  const cambiar = (parcial: Partial<typeof FILTROS_VACIOS>) => setFiltros((f) => ({ ...f, ...parcial }));
  const hayFiltros = JSON.stringify(filtros) !== JSON.stringify(FILTROS_VACIOS);
  const clientes = datos?.clientes ?? [];
  const total = datos?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));
  const inicio = total === 0 ? 0 : (pagina - 1) * LIMITE + 1;
  const fin = Math.min(pagina * LIMITE, total);

  return (
    <div className="md:flex md:h-[calc(100vh-4rem)] md:flex-col">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Clientes ANDI</h1>
        <p className="text-sm text-muted">{total.toLocaleString("es-MX")} clientes de ANDI · solo lectura</p>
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
            <SelectUnico prefijo="Club" todasLabel="Club: todos" opciones={OPCIONES_CLUB} valor={filtros.club} onChange={(v) => cambiar({ club: v })} />
            <SelectUnico prefijo="Contratado por" todasLabel="Contratado por: todos" opciones={OPCIONES_FUENTE} valor={filtros.fuente} onChange={(v) => cambiar({ fuente: v })} />
            <SelectUnico prefijo="Compras" todasLabel="Compras: todas" opciones={OPCIONES_COMPRAS} valor={filtros.compras} onChange={(v) => cambiar({ compras: v })} />
            <MultiSelect label="planes" todasLabel="Todos los planes" opciones={planes} seleccion={filtros.planes} onChange={(v) => cambiar({ planes: v })} />
            <CampoFecha icon={Calendar} label="Alta desde" value={filtros.desde} onChange={(v) => cambiar({ desde: v })} />
            <CampoFecha icon={Calendar} label="Alta hasta" value={filtros.hasta} onChange={(v) => cambiar({ hasta: v })} />
            <CampoFecha icon={CalendarX} label="Vencen antes de" value={filtros.venceAntes} onChange={(v) => cambiar({ venceAntes: v })} />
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
            <p className="p-8 text-center text-sm text-muted">Cargando clientes…</p>
          ) : clientes.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted">No se encontraron clientes.</p>
          ) : (
            <>
              <div className={`flex-1 overflow-auto transition-opacity ${cargando ? "opacity-60" : ""}`}>
                <ul className="divide-y divide-silver/60 md:hidden">
                  {clientes.map((c) => (
                    <li key={c.id}>
                      <button
                        onClick={() => setSeleccionado(c.id)}
                        aria-label={`Ver perfil de ${c.nombre ?? c.email ?? "cliente"}`}
                        className="ease-spring flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-surface-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{c.nombre ?? "Sin nombre"}</p>
                          <p className="truncate text-xs text-muted">{c.email ?? "—"}</p>
                        </div>
                        <div className="flex flex-none items-center gap-2">
                          <EtiquetaMercado mercado={c.mercado} />
                          <InsigniaClub estado={estadoClub(c.membresiaEstado, c.membresiaVence ? new Date(c.membresiaVence) : null, new Date())} />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>

                <table className="hidden w-full min-w-[1000px] table-fixed text-sm md:table">
                  <colgroup>
                    <col className="w-[20%]" />
                    <col className="w-[24%]" />
                    <col className="w-[14%]" />
                    <col className="w-[14%]" />
                    <col className="w-[12%]" />
                    <col className="w-[10%]" />
                    <col className="w-[6%]" />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-surface">
                    <tr className="border-b border-silver text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      <th className="whitespace-nowrap px-5 py-3">Nombre</th>
                      <th className="whitespace-nowrap px-5 py-3">Correo</th>
                      <th className="whitespace-nowrap px-5 py-3">Teléfono</th>
                      <th className="whitespace-nowrap px-5 py-3">Mercado</th>
                      <th className="whitespace-nowrap px-5 py-3">Club</th>
                      <th className="whitespace-nowrap px-5 py-3">Vence</th>
                      <th className="whitespace-nowrap px-5 py-3">Compras</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientes.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSeleccionado(c.id)}
                        onKeyDown={(e) => e.key === "Enter" && setSeleccionado(c.id)}
                        tabIndex={0}
                        role="button"
                        aria-label={`Ver perfil de ${c.nombre ?? c.email ?? "cliente"}`}
                        className="ease-spring cursor-pointer border-b border-silver/60 outline-none transition last:border-0 hover:bg-surface-2 focus-visible:bg-primary-dim"
                      >
                        <td className="truncate px-5 py-2.5 font-medium text-foreground" title={c.nombre ?? undefined}>{c.nombre ?? "Sin nombre"}</td>
                        <td className="truncate px-5 py-2.5 text-muted" title={c.email ?? undefined}>{c.email ?? "—"}</td>
                        <td className="truncate px-5 py-2.5 text-muted">{c.telefono || "—"}</td>
                        <td className="px-5 py-2.5"><EtiquetaMercado mercado={c.mercado} /></td>
                        <td className="px-5 py-2.5">
                          <InsigniaClub estado={estadoClub(c.membresiaEstado, c.membresiaVence ? new Date(c.membresiaVence) : null, new Date())} />
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted">{formatearFechaIso(c.membresiaVence)}</td>
                        <td className="px-5 py-2.5 text-muted">{c.compras}</td>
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
        <ClienteAndiPanel
          clienteId={seleccionado}
          onActualizado={actualizar}
          onClose={() => {
            setSeleccionado(null);
            if (searchParams.get("cliente")) router.replace("/andi");
          }}
        />
      )}
    </div>
  );
}
