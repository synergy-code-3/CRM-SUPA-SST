"use client";

import { useState } from "react";
import type { PagosAxis } from "@/lib/axis-pagos";
import { Search } from "lucide-react";
import { ComprasAxis } from "@/components/andi/ComprasAxis";
import { CuentaAndiTarjeta } from "@/components/andi/CuentaAndi";

export default function AndiVerificarPagoPage() {
  const [texto, setTexto] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [pagos, setPagos] = useState<PagosAxis | null | undefined>(undefined);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">Verificar pago</h1>
        <p className="text-sm text-muted">Consulta en Axis si una persona pagó y si ya tiene cuenta en ANDI, antes de darle acceso.</p>
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); setPagos(undefined); setEmail(texto.trim() || null); }}
        className="flex gap-2"
      >
        <input
          type="email"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="correo@ejemplo.com"
          className="min-w-0 flex-1 rounded-xl border border-silver bg-surface px-3 py-2 text-sm outline-none focus:border-foreground/40"
        />
        <button type="submit" className="ease-spring flex items-center gap-1.5 rounded-xl bg-foreground px-3 py-2 text-sm font-medium text-background transition hover:opacity-90">
          <Search className="h-4 w-4" strokeWidth={1.75} /> Buscar
        </button>
      </form>
      {email && (
        <>
          <ComprasAxis email={email} onPagos={setPagos} />
          <CuentaAndiTarjeta email={email} compras={pagos === undefined ? undefined : (pagos?.compras ?? [])} />
        </>
      )}
    </div>
  );
}
