"use client";

import { useEffect, useState } from "react";
import { Calendar, CalendarClock, CreditCard, Mail, Phone, ShieldCheck, Tag, X } from "lucide-react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { DatoFila, Tarjeta } from "@/components/ClientePanel";
import {
  estadoClub, etiquetaProveedor, formatearFechaIso, formatearMonto, totalesPorMoneda,
  type DetalleClienteAndi,
} from "@/lib/andi/modelo";
import { crearCacheAndi } from "@/lib/andi/cache";
import { InsigniaClub } from "./InsigniaClub";
import { ComprasAxis } from "./ComprasAxis";

const cacheDetalle = crearCacheAndi<DetalleClienteAndi>();

export function ClienteAndiPanel({ clienteId, onClose }: { clienteId: string; onClose: () => void }) {
  const [detalle, setDetalle] = useState<DetalleClienteAndi | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    const guardado = cacheDetalle.obtener(clienteId);
    setDetalle(guardado?.valor ?? null);
    setError(null);
    if (guardado?.fresco) return;
    api<DetalleClienteAndi>(`/api/andi/clientes/${encodeURIComponent(clienteId)}`)
      .then((r) => { cacheDetalle.guardar(clienteId, r); if (!cancelado) setDetalle(r); })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo consultar ANDI.")); });
    return () => { cancelado = true; };
  }, [clienteId]);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button aria-label="Cerrar panel" onClick={onClose} className="animate-fade-in-fast absolute inset-0 bg-foreground/30 backdrop-blur-[2px]" />
      <div className="animate-slide-in-right relative isolate flex h-full w-full flex-col overflow-hidden bg-surface shadow-2xl sm:w-[520px]">
        {/* Marca de agua: el logo oficial de ANDI al fondo del panel, detrás de las tarjetas. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG local, next/image no aporta */}
        <img
          src="/programas/andi.svg"
          alt=""
          aria-hidden
          width={320}
          height={320}
          className="pointer-events-none absolute -bottom-16 -right-16 -z-10 size-80 select-none rounded-[22%] opacity-[0.12]"
        />
        {error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-danger">{error}</p>
            <button onClick={onClose} className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground">
              Cerrar
            </button>
          </div>
        ) : !detalle ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted">Cargando…</div>
        ) : (
          <Contenido detalle={detalle} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function Contenido({ detalle, onClose }: { detalle: DetalleClienteAndi; onClose: () => void }) {
  const { cliente: c, pagos, accesos } = detalle;
  const estado = estadoClub(c.membresiaEstado, c.membresiaVence ? new Date(c.membresiaVence) : null, new Date());
  const totales = totalesPorMoneda(pagos);
  const nombre = c.nombre ?? c.email ?? "Sin nombre";

  return (
    <>
      <div className="relative flex-none overflow-hidden bg-[#050b1f] text-white">
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/50" aria-hidden="true" />
        <div className="relative px-6 pb-5 pt-[calc(1.5rem+env(safe-area-inset-top))]">
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 flex-none items-center justify-center rounded-full border border-white/20 bg-black/30 text-lg font-semibold shadow-sm backdrop-blur-sm">
              {nombre.charAt(0).toUpperCase()}
            </div>
            <button onClick={onClose} aria-label="Cerrar" className="ease-spring rounded-full p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          <h2 className="mt-4 text-lg font-semibold">{nombre}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <InsigniaClub estado={estado} />
            {c.esPrueba && <span className="rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-medium">CUENTA DE PRUEBA</span>}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        <Tarjeta titulo="Contacto">
          <div className="space-y-2 text-sm">
            <DatoFila icon={Mail} label="Correo" valor={c.email} />
            <DatoFila icon={Phone} label="Teléfono" valor={c.telefono} />
            <DatoFila icon={Calendar} label="Alta en ANDI" valor={formatearFechaIso(c.creadoEn)} />
          </div>
        </Tarjeta>

        <Tarjeta titulo="Club Sinergético">
          <div className="space-y-2 text-sm">
            <DatoFila icon={ShieldCheck} label="Estado" valor={estado.etiqueta} />
            <DatoFila icon={Tag} label="Plan" valor={c.producto} />
            <DatoFila icon={CalendarClock} label="Fin de acceso" valor={formatearFechaIso(c.membresiaVence)} />
            <DatoFila icon={CalendarClock} label="Próxima renovación" valor={formatearFechaIso(c.renuevaEl)} />
            <DatoFila icon={CreditCard} label="Contratado por" valor={etiquetaProveedor(c.membresiaFuente)} />
          </div>
        </Tarjeta>

        <ComprasAxis email={c.email} />

        <Tarjeta titulo="Accesos">
          {accesos.length === 0 ? (
            <p className="text-sm text-muted">Sin accesos registrados.</p>
          ) : (
            <ul className="divide-y divide-silver/60 text-sm">
              {accesos.map((a, i) => (
                <li key={`${a.programa}-${a.desde}-${i}`} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{a.programa}{a.esPrueba ? " (prueba)" : ""}</span>
                    <span className="text-xs text-muted">{a.estado}</span>
                  </div>
                  <p className="text-xs text-muted">
                    {formatearFechaIso(a.desde)} → {formatearFechaIso(a.hasta)} · {etiquetaProveedor(a.origen)}
                  </p>
                  {a.motivo && <p className="text-xs text-muted">Motivo: {a.motivo}</p>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <Tarjeta titulo="Pagos">
          {totales.length > 0 && (
            <p className="mb-3 text-xs text-muted">
              {totales.map((t) => `${formatearMonto(t.cobrado, t.moneda)} cobrado · ${formatearMonto(t.reembolsado, t.moneda)} reembolsado`).join(" | ")}
            </p>
          )}
          {pagos.length === 0 ? (
            <p className="text-sm text-muted">Sin pagos registrados en ANDI.</p>
          ) : (
            <ul className="divide-y divide-silver/60 text-sm">
              {pagos.map((p) => (
                <li key={`${p.origen}-${p.id}`} className={`py-2 ${p.esPrueba ? "opacity-60" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{p.concepto}{p.esPrueba ? " (prueba)" : ""}</span>
                    <span className="whitespace-nowrap text-foreground">{formatearMonto(p.montoCentavos, p.moneda)}</span>
                  </div>
                  <p className="text-xs text-muted">
                    {formatearFechaIso(p.fecha)} · {etiquetaProveedor(p.proveedor)} · {p.estado}
                    {p.mesesSinIntereses ? ` · ${p.mesesSinIntereses} meses` : ""}
                    {p.reembolsadoCentavos > 0 ? ` · reembolsado ${formatearMonto(p.reembolsadoCentavos, p.moneda)}` : ""}
                  </p>
                  {p.idPago && <p className="truncate font-mono text-[11px] text-muted" title={p.idPago}>{p.idPago}</p>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
