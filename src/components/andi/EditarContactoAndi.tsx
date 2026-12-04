"use client";

import { useState } from "react";
import { api } from "@/lib/captura-datos/cliente";
import { mensajeError } from "@/components/captura-datos/mensajeError";
import type { ClienteAndiFila } from "@/lib/andi/modelo";

type Respuesta = { estado: "ok" | "sin-cambios" | "confirmar"; avisos?: string[] };

const CLASE_INPUT = "w-full rounded-lg border border-silver bg-surface-2 px-3 py-2 text-sm outline-none ring-primary/30 focus:ring-2";

export function EditarContactoAndi({
  cliente, onCancelar, onGuardado,
}: { cliente: ClienteAndiFila; onCancelar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(cliente.nombre ?? "");
  const [email, setEmail] = useState(cliente.email ?? "");
  const [telefono, setTelefono] = useState(cliente.telefono ?? "");
  const [emailConfirmacion, setEmailConfirmacion] = useState("");
  const [motivo, setMotivo] = useState("");
  const cambiaCorreo = email.trim().toLowerCase() !== (cliente.email ?? "").trim().toLowerCase();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);

  async function guardar(confirmarAvisos: boolean) {
    setGuardando(true);
    setError(null);
    try {
      const r = await api<Respuesta>(`/api/andi/clientes/${encodeURIComponent(cliente.id)}`, {
        method: "PATCH",
        json: { nombre, email, telefono, confirmarAvisos, ...(cambiaCorreo ? { emailConfirmacion, motivo } : {}) },
      });
      if (r.estado === "confirmar") {
        setAvisos(r.avisos ?? []);
        return;
      }
      onGuardado();
    } catch (err) {
      setError(mensajeError(err, "No se pudo guardar el cambio en ANDI."));
    } finally {
      setGuardando(false);
    }
  }

  const campo = (etiqueta: string, valor: string, cambiar: (v: string) => void, extra?: { type?: string; placeholder?: string }) => (
    <label className="block text-xs font-medium text-muted">
      {etiqueta}
      <input value={valor} onChange={(e) => { cambiar(e.target.value); setAvisos([]); }} disabled={guardando}
        type={extra?.type} placeholder={extra?.placeholder} className={`${CLASE_INPUT} mt-1 text-foreground`} />
    </label>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); void guardar(avisos.length > 0); }} className="space-y-3">
      {campo("Nombre", nombre, setNombre)}
      {campo("Correo (también el de inicio de sesión)", email, setEmail, { type: "email" })}
      {cambiaCorreo && (
        <div className="space-y-3 rounded-lg border border-silver p-3">
          <p className="text-xs text-muted">
            La persona entrará a ANDI con el correo nuevo. Conserva su membresía, accesos, compras y pagos (van por cuenta, no por correo).
          </p>
          {campo("Escribe otra vez el correo nuevo", emailConfirmacion, setEmailConfirmacion, { type: "email" })}
          {campo("Motivo del cambio (queda en el historial)", motivo, setMotivo, { placeholder: "Ej. lo pidió por WhatsApp, perdió acceso a su correo" })}
        </div>
      )}
      {campo("Teléfono", telefono, setTelefono, { placeholder: "+5215512345678" })}
      {avisos.length > 0 && (
        <div role="alert" className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-3 text-xs text-foreground">
          <ul className="list-disc space-y-1 pl-4">{avisos.map((a, i) => <li key={`${i}-${a}`}>{a}</li>)}</ul>
          <p className="mt-2 font-medium">Pulsa «Confirmar y guardar» si quieres cambiarlo de todos modos.</p>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancelar} disabled={guardando}
          className="ease-spring rounded-lg border border-silver px-3 py-1.5 text-xs font-medium text-muted transition hover:text-foreground disabled:opacity-50">
          Cancelar
        </button>
        <button type="submit" disabled={guardando}
          className="ease-spring rounded-lg brand-plate px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50">
          {guardando ? "Guardando…" : avisos.length > 0 ? "Confirmar y guardar" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
