"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import { Tarjeta } from "@/components/ClientePanel";
import type { CambioAndi } from "@/lib/andi/historial";

const ETIQUETA_CAMPO: Record<string, string> = { nombre: "Nombre", email: "Correo", telefono: "Teléfono" };
const ETIQUETA_RESULTADO: Record<CambioAndi["resultado"], string> = {
  ok: "Aplicado",
  error: "No se aplicó",
  inconsistente: "Revisar: login y ficha quedaron distintos",
  pendiente: "Sin terminar: revisar",
};

const fechaHora = (iso: string): string =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });

const valor = (v: string | null | undefined): string => (v && v.trim() ? v : "—");

// Se pide al abrir la pestaña (se monta solo entonces), nunca con la ficha.
export function HistorialAndi({ clienteId }: { clienteId: string }) {
  const [cambios, setCambios] = useState<CambioAndi[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    api<{ cambios: CambioAndi[] }>(`/api/andi/clientes/${encodeURIComponent(clienteId)}/historial`)
      .then((r) => { if (!cancelado) setCambios(r.cambios); })
      .catch((err) => { if (!cancelado) setError(mensajeError(err, "No se pudo leer el historial de cambios.")); });
    return () => { cancelado = true; };
  }, [clienteId]);

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5">
      <Tarjeta titulo="Historial de cambios">
        {error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : cambios === null ? (
          <p className="text-sm text-muted">Cargando…</p>
        ) : cambios.length === 0 ? (
          <p className="text-sm text-muted">Sin cambios hechos desde el CRM.</p>
        ) : (
          <ul className="divide-y divide-silver/60 text-sm">
            {cambios.map((c) => (
              <li key={c.id} className="space-y-1 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{c.autor}</span>
                  <span className="text-xs text-muted">{fechaHora(c.en)}</span>
                </div>
                {c.campos.map((campo) => {
                  const k = campo as "nombre" | "email" | "telefono";
                  return (
                    <p key={campo} className="text-xs text-foreground">
                      {ETIQUETA_CAMPO[campo] ?? campo}: {valor(c.antes?.[k])} → {valor(c.despues?.[k])}
                    </p>
                  );
                })}
                {c.motivo && <p className="text-xs text-muted">Motivo: {c.motivo}</p>}
                <p className={`text-xs ${c.resultado === "ok" ? "text-muted" : "text-danger"}`}>{ETIQUETA_RESULTADO[c.resultado] ?? c.resultado}</p>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
