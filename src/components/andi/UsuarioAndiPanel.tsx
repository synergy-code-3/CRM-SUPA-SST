"use client";

import { useEffect, useState } from "react";
import { Calendar, Mail, Phone, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { DatoFila, Tarjeta } from "@/components/ClientePanel";
import { ComprasAxis } from "./ComprasAxis";
import { crearCacheAndi } from "@/lib/andi/cache";
import { formatearFechaIso } from "@/lib/andi/modelo";
import { etiquetaPermiso, etiquetaRol, type DetalleUsuarioAndi } from "@/lib/andi/usuarios-modelo";

const cacheDetalle = crearCacheAndi<DetalleUsuarioAndi>();

export function UsuarioAndiPanel({ usuarioId, onClose }: { usuarioId: string; onClose: () => void }) {
  const [detalle, setDetalle] = useState<DetalleUsuarioAndi | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    const guardado = cacheDetalle.obtener(usuarioId);
    setDetalle(guardado?.valor ?? null);
    setError(null);
    if (guardado?.fresco) return;
    api<DetalleUsuarioAndi>(`/api/andi/usuarios/${encodeURIComponent(usuarioId)}`)
      .then((r) => { cacheDetalle.guardar(usuarioId, r); if (!cancelado) setDetalle(r); })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo consultar ANDI.")); });
    return () => { cancelado = true; };
  }, [usuarioId]);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button aria-label="Cerrar panel" onClick={onClose} className="animate-fade-in-fast absolute inset-0 bg-foreground/30 backdrop-blur-[2px]" />
      <div className="animate-slide-in-right relative flex h-full w-full flex-col bg-surface shadow-2xl sm:w-[520px]">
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

function Contenido({ detalle, onClose }: { detalle: DetalleUsuarioAndi; onClose: () => void }) {
  const { usuario: u, permisosOtorgados } = detalle;
  const nombre = u.nombre ?? u.email ?? "Sin nombre";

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
          <span className="mt-2 inline-block rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[11px] font-medium">{etiquetaRol(u.rol)}</span>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        <Tarjeta titulo="Contacto">
          <div className="space-y-2 text-sm">
            <DatoFila icon={Mail} label="Correo" valor={u.email} />
            <DatoFila icon={Phone} label="Teléfono" valor={u.telefono} />
            <DatoFila icon={Calendar} label="Alta en ANDI" valor={formatearFechaIso(u.creadoEn)} />
          </div>
        </Tarjeta>

        <ComprasAxis email={u.email} />

        <Tarjeta titulo="Rol">
          <div className="space-y-2 text-sm">
            <DatoFila icon={ShieldCheck} label="Rol en ANDI" valor={etiquetaRol(u.rol)} />
          </div>
          {u.rol === "ADMIN" && <p className="mt-2 text-xs text-muted">Un administrador tiene todos los permisos sin necesidad de asignarlos.</p>}
        </Tarjeta>

        <Tarjeta titulo="Permisos especiales">
          {permisosOtorgados.length === 0 ? (
            <p className="text-sm text-muted">Sin permisos especiales asignados.</p>
          ) : (
            <ul className="divide-y divide-silver/60 text-sm">
              {permisosOtorgados.map((p) => (
                <li key={p.permiso} className="py-2">
                  <p className="font-medium text-foreground">{etiquetaPermiso(p.permiso)}</p>
                  <p className="text-xs text-muted">
                    Desde {formatearFechaIso(p.desde)}{p.otorgadoPor ? ` · otorgado por ${p.otorgadoPor}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
