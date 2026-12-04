"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Calendar, CalendarClock, ShieldCheck, Tag } from "lucide-react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { DatoFila, Tarjeta } from "@/components/ClientePanel";
import { estadoClub, etiquetaProveedor, formatearFechaIso, type CuentaAndi } from "@/lib/andi/modelo";
import { avisosCoherencia, type CompraAxis } from "@/lib/axis-pagos-modelo";
import { etiquetaRol } from "@/lib/andi/usuarios-modelo";
import { crearCacheAndi } from "@/lib/andi/cache";
import { InsigniaClub } from "./InsigniaClub";

const cacheCuenta = crearCacheAndi<CuentaAndi | null>();

export function limpiarCacheCuenta(): void {
  cacheCuenta.limpiar();
}

// compras: lo que Axis dice que pagó (undefined = todavía no carga) para cruzarlo con los accesos.
export function CuentaAndiTarjeta({ email, compras }: { email: string; compras?: CompraAxis[] }) {
  const [cuenta, setCuenta] = useState<CuentaAndi | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    const clave = email.trim().toLowerCase();
    const guardado = cacheCuenta.obtener(clave);
    setCuenta(guardado ? guardado.valor : undefined);
    setError(null);
    if (guardado?.fresco) return;
    api<{ cuenta: CuentaAndi | null }>(`/api/andi/cuenta?email=${encodeURIComponent(clave)}`)
      .then((r) => { cacheCuenta.guardar(clave, r.cuenta); if (!cancelado) setCuenta(r.cuenta); })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo consultar ANDI.")); });
    return () => { cancelado = true; };
  }, [email]);

  const avisos = compras && cuenta !== undefined ? avisosCoherencia(compras, cuenta ? cuenta.accesos : null, new Date()) : [];

  return (
    <Tarjeta titulo="Cuenta en ANDI">
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : cuenta === undefined ? (
        <p className="text-sm text-muted">Consultando ANDI…</p>
      ) : cuenta === null ? (
        <p className="text-sm text-danger">No tiene cuenta en ANDI con este correo.</p>
      ) : (
        <Contenido cuenta={cuenta} />
      )}
      {avisos.length > 0 && (
        <div className="mt-3 space-y-1 rounded-xl border border-danger/40 bg-danger/5 px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-danger">Revisar</p>
          {avisos.map((a) => <p key={a} className="text-xs text-foreground">{a}</p>)}
        </div>
      )}
    </Tarjeta>
  );
}

function Contenido({ cuenta }: { cuenta: CuentaAndi }) {
  const { cliente: c } = cuenta;
  const avisoCorreo = cuenta.porCorreoAnterior ? `Este era un correo anterior de la cuenta; ahora usa ${c.email ?? "otro correo"}.` : null;
  const estado = estadoClub(c.membresiaEstado, c.membresiaVence ? new Date(c.membresiaVence) : null, new Date());
  return (
    <div className="space-y-3 text-sm">
      {avisoCorreo && <p className="rounded-lg border border-silver bg-surface-2 p-2 text-xs text-foreground">{avisoCorreo}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <InsigniaClub estado={estado} />
        {cuenta.esPrueba && <span className="rounded-full border border-silver px-2 py-0.5 text-[10px] font-medium text-muted">CUENTA DE PRUEBA</span>}
      </div>
      <div className="space-y-2">
        <DatoFila icon={Calendar} label="Cuenta creada" valor={formatearFechaIso(c.creadoEn)} />
        <DatoFila icon={ShieldCheck} label="Rol" valor={cuenta.rol === "STUDENT" ? "Estudiante" : etiquetaRol(cuenta.rol)} />
        <DatoFila icon={Tag} label="Plan" valor={c.producto} />
        <DatoFila icon={CalendarClock} label="Fin de acceso" valor={formatearFechaIso(c.membresiaVence)} />
        {cuenta.membresiaFuente && <DatoFila icon={Tag} label="Cómo se dio el acceso" valor={etiquetaProveedor(cuenta.membresiaFuente)} />}
      </div>
      {cuenta.accesos.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Accesos en ANDI</p>
          <ul className="divide-y divide-silver/60">
            {cuenta.accesos.map((a, i) => (
              <li key={`${a.programa}-${a.desde}-${i}`} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{a.programa}{a.esPrueba ? " (prueba)" : ""}</span>
                  <span className="text-xs text-muted">{a.estado}</span>
                </div>
                <p className="text-xs text-muted">{formatearFechaIso(a.desde)} → {formatearFechaIso(a.hasta)} · {etiquetaProveedor(a.origen)}</p>
                {a.motivo && <p className="text-xs text-muted">Motivo: {a.motivo}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Link href={`/andi?cliente=${encodeURIComponent(c.id)}`} className="inline-block text-xs font-medium text-foreground underline underline-offset-2">
        Ver ficha completa en ANDI
      </Link>
    </div>
  );
}
