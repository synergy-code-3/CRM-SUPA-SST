import type { ClienteAndiFila } from "@/lib/andi/modelo";

const ESTILOS = { USA: "bg-primary-dim text-foreground", MXN: "bg-silver text-muted" } as const;

export function EtiquetaMercado({ mercado }: { mercado: ClienteAndiFila["mercado"] }) {
  if (!mercado) return <span className="text-muted">—</span>;
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${ESTILOS[mercado]}`}>{mercado}</span>;
}
