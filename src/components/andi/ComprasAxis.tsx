"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { Tarjeta } from "@/components/ClientePanel";
import type { PagosAxis } from "@/lib/axis-pagos";
import {
  accesoSegunAxis, categoriaCompra, correosDeContacto, esMembresiaClub, etiquetaEstadoAxis, etiquetaPlataformaAxis, fechaPrimeraCompraAndi, montoDeCompra, totalesPorMoneda, veredictoPago,
  type CategoriaCompra, type CompraAxis, type MembresiaAxis, type NivelAcceso, type NivelPago,
} from "@/lib/axis-pagos-modelo";
import { crearCacheAndi } from "@/lib/andi/cache";

const cacheAxis = crearCacheAndi<PagosAxis | null>();

const COLOR_NIVEL: Record<NivelPago, string> = {
  confirmado: "text-foreground",
  manual: "text-foreground",
  parcial: "text-danger",
  apartado: "text-danger",
  devuelto: "text-danger",
  otros: "text-danger",
  sin_pago: "text-danger",
};

const TEXTO_ACCESO: Record<NivelAcceso, string> = {
  vigente: "Hoja del Club en Axis: vigente hasta",
  vencido: "Hoja del Club en Axis: vencida desde",
  revocado: "Hoja del Club en Axis: membresía revocada",
  sin_membresia: "Sin membresía en las hojas del Club de Axis",
};

const ETIQUETA_CATEGORIA: Record<CategoriaCompra, string> = { andi: "ANDI / Club", apartado: "Apartado", parcial: "Pago parcial", otro: "Otro producto" };
type FiltroHistorial = "todas" | CategoriaCompra;
const FILTROS: FiltroHistorial[] = ["todas", "andi", "parcial", "apartado", "otro"];

const formatearMonto = (c: CompraAxis): string => {
  const { cents, tipo } = montoDeCompra(c);
  return cents === null ? "—" : `${formatearCentavos(cents, c.moneda)} (${tipo})`;
};

const formatearCentavos = (cents: number | null, moneda: string | null): string =>
  cents == null
    ? "—"
    : `${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${moneda ? ` ${moneda.toUpperCase()}` : ""}`;

type RespuestaAxis = { pagos: PagosAxis | null; otrosCorreos: string[] };
const cacheOtros = crearCacheAndi<string[]>();

// Tras cambiar un correo, lo guardado con el correo viejo o el nuevo ya no vale.
export function limpiarCacheAxis(): void {
  cacheAxis.limpiar();
  cacheOtros.limpiar();
}

export function ComprasAxis({ email, onPagos }: { email: string | null; onPagos?: (pagos: PagosAxis | null) => void }) {
  const [pagos, setPagos] = useState<PagosAxis | null | undefined>(undefined);
  const [otrosCorreos, setOtrosCorreos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelado = false;
    const clave = email.trim().toLowerCase();
    const guardado = cacheAxis.obtener(clave);
    setPagos(guardado ? guardado.valor : undefined);
    setOtrosCorreos(cacheOtros.obtener(clave)?.valor ?? []);
    setError(null);
    if (guardado?.fresco) return;
    api<RespuestaAxis>(`/api/andi/axis?email=${encodeURIComponent(clave)}`)
      .then((r) => {
        cacheAxis.guardar(clave, r.pagos);
        cacheOtros.guardar(clave, r.otrosCorreos ?? []);
        if (!cancelado) { setPagos(r.pagos); setOtrosCorreos(r.otrosCorreos ?? []); }
      })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo consultar Axis.")); });
    return () => { cancelado = true; };
  }, [email]);

  useEffect(() => {
    if (pagos !== undefined) onPagos?.(pagos);
  }, [pagos, onPagos]);

  return (
    <Tarjeta titulo="Pagos en Axis (origen real)">
      {!email ? (
        <p className="text-sm text-muted">Sin correo para consultar en Axis.</p>
      ) : error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : pagos === undefined ? (
        <p className="text-sm text-muted">Consultando Axis…</p>
      ) : pagos === null ? (
        <p className="text-sm text-danger">Axis no tiene registro de este correo: no hay pagos que lo respalden.</p>
      ) : (
        <>
          {otrosCorreos.length > 0 && (
            <p className="mb-2 text-xs text-muted">Incluye lo registrado con los otros correos de esta cuenta de ANDI: {otrosCorreos.join(", ")}</p>
          )}
          <ListaCompras pagos={pagos} />
        </>
      )}
    </Tarjeta>
  );
}

const fechaCorta = (iso: string): string => new Date(iso).toLocaleDateString("es-MX");
// Fechas YYYY-MM-DD de Axis: se interpretan a mediodía para que la zona horaria no corra el día.
const fechaDia = (dia: string): string => new Date(`${dia}T12:00:00`).toLocaleDateString("es-MX");
const hoyLocal = (): string => new Date().toLocaleDateString("en-CA");

function ListaCompras({ pagos }: { pagos: PagosAxis }) {
  const { compras, contacto, membresias } = pagos;
  const acceso = accesoSegunAxis(membresias, hoyLocal());
  const veredicto = veredictoPago(compras);
  const primera = fechaPrimeraCompraAndi(compras);
  const correos = correosDeContacto(contacto.email, contacto.emailsConocidos);
  const totales = totalesPorMoneda(compras);
  const deAndi = compras.filter((c) => categoriaCompra(c.producto) !== "otro");
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className={`font-medium ${COLOR_NIVEL[veredicto.nivel]}`}>{veredicto.texto}</p>
        {contacto.senalesUsa.length > 0 && (
          <span
            title={contacto.senalesUsa.join(" · ")}
            className="rounded-full border border-silver px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-foreground"
          >
            USA
          </span>
        )}
      </div>
      {contacto.senalesUsa.length > 0 && <p className="text-xs text-muted">Mercado USA: {contacto.senalesUsa.join(" · ")}</p>}
      <p className={`font-medium ${acceso.nivel === "vigente" || veredicto.nivel === "confirmado" ? "text-foreground" : "text-danger"}`}>
        {TEXTO_ACCESO[acceso.nivel]}{acceso.finAcceso ? ` ${fechaDia(acceso.finAcceso)}` : ""}
      </p>
      {totales.length > 0 && (
        <p className="text-xs text-muted">Cobrado en Axis (aprox., sin registros manuales): {totales.map((t) => formatearCentavos(t.cents, t.moneda)).join(" · ")}</p>
      )}
      {primera && <p className="text-xs text-muted">Primera compra de ANDI / Club: {fechaCorta(primera)}</p>}
      <p className="text-xs text-muted">Correos en Axis: {correos.join(", ")}</p>
      {deAndi.length > 0 && <ul className="divide-y divide-silver/60">{deAndi.map((c, i) => <FilaCompra key={`${c.fecha}-${i}`} compra={c} />)}</ul>}
      {(compras.length > 0 || membresias.length > 0) && <HistorialCompleto compras={compras} membresias={membresias} />}
    </div>
  );
}

function FilaCompra({ compra: c, detalle = false }: { compra: CompraAxis; detalle?: boolean }) {
  return (
    <li className="py-2">
      <p className="font-medium text-foreground">{c.producto ?? "Sin nombre de producto"}</p>
      <p className="text-xs text-muted">
        Compra: {fechaCorta(c.fecha)} · {etiquetaPlataformaAxis(c.plataforma)} · {etiquetaEstadoAxis(c.estado)} · {formatearMonto(c)}
      </p>
      {detalle && (
        <p className="text-xs text-muted">
          {ETIQUETA_CATEGORIA[categoriaCompra(c.producto)]}
          {c.descuentoCents ? ` · descuento ${formatearCentavos(c.descuentoCents, c.moneda)}${c.codigoDescuento ? ` (${c.codigoDescuento})` : ""}` : ""}
          {c.referencia ? ` · ref. ${c.referencia}` : ""}
        </p>
      )}
    </li>
  );
}

function HistorialCompleto({ compras, membresias }: { compras: CompraAxis[]; membresias: MembresiaAxis[] }) {
  const [filtro, setFiltro] = useState<FiltroHistorial>("todas");
  const visibles = filtro === "todas" ? compras : compras.filter((c) => categoriaCompra(c.producto) === filtro);
  return (
    <details className="rounded-xl border border-silver/60 px-3 py-2">
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.12em] text-muted">
        Historial completo ({compras.length} compras · {membresias.length} membresías)
      </summary>
      {membresias.length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Membresías en Axis</p>
          <ul className="divide-y divide-silver/60">
            {membresias.map((m, i) => <FilaMembresia key={`${m.fuente}-${m.tabla}-${i}`} membresia={m} />)}
          </ul>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {FILTROS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltro(f)}
            className={`ease-spring rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${filtro === f ? "border-foreground bg-foreground text-background" : "border-silver text-muted hover:text-foreground"}`}
          >
            {f === "todas" ? "Todas" : ETIQUETA_CATEGORIA[f]}
          </button>
        ))}
      </div>
      <ul className="mt-1 divide-y divide-silver/60">
        {visibles.map((c, i) => <FilaCompra key={`${c.fecha}-${i}`} compra={c} detalle />)}
      </ul>
      {visibles.length === 0 && <p className="py-2 text-xs text-muted">Sin compras en esta categoría.</p>}
    </details>
  );
}

function FilaMembresia({ membresia: m }: { membresia: MembresiaAxis }) {
  return (
    <li className="py-2">
      <p className="font-medium text-foreground">
        {m.cohorte ?? m.tabla}{m.tipo ? ` · ${m.tipo}` : ""}
        {!esMembresiaClub(m) && <span className="ml-1.5 text-xs font-normal text-muted">(otro programa, no cuenta como Club)</span>}
      </p>
      <p className="text-xs text-muted">
        {m.estado}{m.inicio ? ` · inicio ${fechaDia(m.inicio)}` : ""}{m.vencimiento ? ` · vence ${fechaDia(m.vencimiento)}` : ""}{m.finAcceso ? ` · fin de acceso ${fechaDia(m.finAcceso)}` : ""} · {m.fuente}/{m.tabla}
      </p>
    </li>
  );
}
