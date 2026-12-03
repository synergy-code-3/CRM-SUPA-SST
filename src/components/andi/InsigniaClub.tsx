import type { ClaveEstadoClub } from "@/lib/andi/modelo";

const ESTILOS: Record<ClaveEstadoClub, string> = {
  activo: "bg-success/15 text-success",
  vencido: "bg-danger/10 text-danger",
  sin: "bg-silver text-muted",
  otro: "bg-warning/10 text-warning",
};

export function InsigniaClub({ estado }: { estado: { clave: ClaveEstadoClub; etiqueta: string } }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${ESTILOS[estado.clave]}`}>{estado.etiqueta}</span>;
}
